#!/usr/bin/env bash
# Manual deploy of the pipeline backend to AWS Lightsail Container Service.
# Run from this directory: ./deploy.sh
#
# Prereqs (one-time per machine):
#   - aws CLI v2, logged in (e.g. `aws sso login`); `aws sts get-caller-identity` must succeed
#   - docker daemon running
#   - `docker login ghcr.io -u <username>` (PAT with write:packages scope)
#   - QEMU registered for amd64 emulation (if you build on arm64):
#       docker run --privileged --rm tonistiigi/binfmt --install amd64
#   - .env.aws-demo present in this directory (gitignored — copy from .env.aws-demo.example)
#   - A Lightsail container service already created:
#       aws lightsail create-container-service \
#         --service-name <name> --power nano --scale 1 --region <region>

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

# Clean up the rendered deploy.json (contains secrets) on any exit.
trap 'rm -f "$SCRIPT_DIR/deploy.json"' EXIT

# ---- 1. Preflight: AWS credentials ----
echo "==> Checking AWS credentials..."
if ! aws sts get-caller-identity >/dev/null 2>&1; then
  echo "ERROR: AWS credentials not found. Log in first (e.g. 'aws sso login')." >&2
  exit 1
fi
echo "    OK: $(aws sts get-caller-identity --query 'Arn' --output text)"

# ---- 2. Preflight: env file ----
if [[ ! -f .env.aws-demo ]]; then
  echo "ERROR: .env.aws-demo not found. Copy .env.aws-demo.example and fill in values." >&2
  exit 1
fi

# Safely load .env.aws-demo — handles unquoted values with & ? $ spaces etc.
# (plain `source` would let the shell interpret those metacharacters).
# shellcheck disable=SC2046
ENV_EXPORTS=$(python3 - <<'PY'
import shlex, re
with open(".env.aws-demo") as f:
    for raw in f:
        line = raw.rstrip("\n")
        stripped = line.lstrip()
        if not stripped or stripped.startswith("#"):
            continue
        m = re.match(r'^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$', line)
        if not m:
            continue
        key, val = m.group(1), m.group(2)
        # Strip surrounding quotes if the value is fully wrapped in matching quotes.
        if len(val) >= 2 and val[0] == val[-1] and val[0] in ('"', "'"):
            val = val[1:-1]
        print(f"export {key}={shlex.quote(val)}")
PY
)
eval "$ENV_EXPORTS"
unset ENV_EXPORTS

: "${AWS_REGION:?AWS_REGION must be set in .env.aws-demo}"
: "${LIGHTSAIL_SERVICE_NAME:?LIGHTSAIL_SERVICE_NAME must be set in .env.aws-demo}"
: "${GHCR_IMAGE:?GHCR_IMAGE must be set in .env.aws-demo (e.g. ghcr.io/<owner>/<repo>)}"
: "${BRIGHTDATA_API_TOKEN:?BRIGHTDATA_API_TOKEN must be set}"
: "${LLM_API_KEY:?LLM_API_KEY must be set}"
: "${DATABASE_URL:?DATABASE_URL must be set}"

# ---- 3. Preflight: service exists ----
echo "==> Checking Lightsail service '$LIGHTSAIL_SERVICE_NAME' exists..."
if ! aws lightsail get-container-services \
  --region "$AWS_REGION" \
  --service-name "$LIGHTSAIL_SERVICE_NAME" >/dev/null 2>&1; then
  echo "ERROR: Lightsail service '$LIGHTSAIL_SERVICE_NAME' not found in $AWS_REGION." >&2
  echo "       Create it once with:" >&2
  echo "       aws lightsail create-container-service --service-name $LIGHTSAIL_SERVICE_NAME \\" >&2
  echo "         --power nano --scale 1 --region $AWS_REGION" >&2
  exit 1
fi

# ---- 4. Build amd64 image (Lightsail runs on x86_64) ----
LABEL="v-$(date +%s)"
REMOTE_IMAGE_TAG="$GHCR_IMAGE:$LABEL"

echo "==> Building $REMOTE_IMAGE_TAG (linux/amd64)..."
if ! DOCKER_BUILDKIT=1 docker build \
  --platform linux/amd64 \
  -t "$REMOTE_IMAGE_TAG" \
  .; then
  echo "ERROR: docker build failed." >&2
  echo "       If you see 'exec /usr/bin/qemu-...: no such file', run:" >&2
  echo "         docker run --privileged --rm tonistiigi/binfmt --install amd64" >&2
  exit 1
fi

# ---- 5. Push image to GHCR ----
echo "==> Pushing to $REMOTE_IMAGE_TAG..."
if ! docker push "$REMOTE_IMAGE_TAG"; then
  echo "ERROR: docker push to GHCR failed." >&2
  echo "       Ensure you've logged in: docker login ghcr.io -u <username>" >&2
  echo "       And your PAT has write:packages scope." >&2
  exit 1
fi
echo "    Pushed: $REMOTE_IMAGE_TAG"
IMAGE_REF="$REMOTE_IMAGE_TAG"

# ---- 6. Render deploy.json from template ----
echo "==> Rendering deploy.json..."
export IMAGE_REF  # make visible to the python subprocess
python3 <<'PY'
import json, os
with open("deploy.template.json") as f:
    spec = json.load(f)

spec["serviceName"] = os.environ["LIGHTSAIL_SERVICE_NAME"]
container = spec["containers"]["app"]
container["image"] = os.environ["IMAGE_REF"]

env = container["environment"]
for k in list(env):
    placeholder = env[k]
    if placeholder.startswith("__") and placeholder.endswith("__"):
        real_key = placeholder.strip("_")
        env[k] = os.environ.get(real_key, "")

with open("deploy.json", "w") as f:
    json.dump(spec, f, indent=2)

print("    Rendered deploy.json for service:", spec["serviceName"])
PY

# ---- 7. Create deployment ----
echo "==> Creating Lightsail deployment..."
aws lightsail create-container-service-deployment \
  --region "$AWS_REGION" \
  --service-name "$LIGHTSAIL_SERVICE_NAME" \
  --cli-input-json "file://deploy.json" >/dev/null
echo "    Deployment submitted."

# ---- 8. Poll until RUNNING ----
echo "==> Polling service state (up to 10 minutes)..."
STATE=""
for i in $(seq 1 60); do
  STATE=$(aws lightsail get-container-services \
    --region "$AWS_REGION" \
    --service-name "$LIGHTSAIL_SERVICE_NAME" \
    --query 'containerServices[0].state' \
    --output text)
  echo "    [${i}/60] state=$STATE"
  case "$STATE" in
    RUNNING) break ;;
    FAILED|DISABLED)
      echo "ERROR: Service reached terminal bad state: $STATE" >&2
      aws lightsail get-container-log \
        --region "$AWS_REGION" \
        --service-name "$LIGHTSAIL_SERVICE_NAME" \
        --container-name app \
        --query 'logEvents[-30:].[createdAt,message]' \
        --output table || true
      exit 1
      ;;
  esac
  sleep 10
done

if [[ "$STATE" != "RUNNING" ]]; then
  echo "ERROR: Service did not reach RUNNING state within 10 minutes." >&2
  exit 1
fi

# ---- 9. Print public URL ----
URL=$(aws lightsail get-container-services \
  --region "$AWS_REGION" \
  --service-name "$LIGHTSAIL_SERVICE_NAME" \
  --query 'containerServices[0].url' \
  --output text)
echo ""
echo "==> Deploy complete."
echo "    Public URL: $URL"
echo "    Smoke test:  curl ${URL}openapi.json"
