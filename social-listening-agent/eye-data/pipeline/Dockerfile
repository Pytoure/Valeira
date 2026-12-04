# syntax=docker/dockerfile:1.7
FROM python:3.11-slim AS builder

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

# Optional: trust a corporate CA during the build only.
# Set via: --build-arg CORP_CA_FILE=corp-ca.crt (file must be in build context).
# The CA is NEVER copied into the runtime stage.
ARG CORP_CA_FILE=""
RUN --mount=type=bind,source=.,target=/context \
    if [ -n "$CORP_CA_FILE" ] && [ -f "/context/$CORP_CA_FILE" ]; then \
        apt-get update && apt-get install -y --no-install-recommends ca-certificates && \
        cp "/context/$CORP_CA_FILE" /usr/local/share/ca-certificates/corp-ca.crt && \
        update-ca-certificates && \
        rm -rf /var/lib/apt/lists/*; \
    fi

ENV SSL_CERT_FILE=/etc/ssl/certs/ca-certificates.crt \
    REQUESTS_CA_BUNDLE=/etc/ssl/certs/ca-certificates.crt \
    CURL_CA_BUNDLE=/etc/ssl/certs/ca-certificates.crt

# Compiler toolchain for C/C++ extensions that pip builds from source (e.g. annoy).
# Only in the builder stage — runtime image does NOT need it.
RUN apt-get update \
    && apt-get install -y --no-install-recommends build-essential \
    && rm -rf /var/lib/apt/lists/*

# Build the dependency venv
RUN python -m venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"

COPY pyproject.toml ./
COPY requirements.lock.txt ./
COPY pipeline/ ./pipeline/
COPY nat_config.yaml ./nat_config.yaml
COPY create_tables.py ./create_tables.py

# Install all pinned deps from the lockfile first (no dep resolver backtracking),
# then the editable project itself with --no-deps (everything it needs is already installed).
RUN pip install --upgrade pip \
    && pip install -r requirements.lock.txt \
    && pip install -e . --no-deps


# ────────── Runtime stage ──────────
FROM python:3.11-slim AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PATH="/opt/venv/bin:$PATH"

WORKDIR /app

# curl for healthcheck/debugging only — no CA is carried over
RUN apt-get update \
    && apt-get install -y --no-install-recommends curl \
    && rm -rf /var/lib/apt/lists/*

# Copy the built venv AND the source (app is editable-installed in venv, needs the tree at /app)
COPY --from=builder /opt/venv /opt/venv
COPY --from=builder /app /app

EXPOSE 8080

CMD ["nat", "serve", "--config_file", "/app/nat_config.yaml", "--host", "0.0.0.0", "--port", "8080"]
