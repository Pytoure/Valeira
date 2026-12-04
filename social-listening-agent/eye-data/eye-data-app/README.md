# Eye Data

Eye Data is a social-intelligence terminal for product, growth, and comms teams.

Given a prompt like "What do people think of Bright Data recently?", it:
- generates 10 focused social queries,
- scrapes and filters evidence from Reddit/X/LinkedIn + web,
- summarizes sentiment drivers,
- builds evidence-linked artifacts (tape, graph, clusters),
- persists each run so past sessions are replayable.

## Stack
- Next.js 16 (App Router, UI + Neon-backed read APIs)
- NAT-managed backend (`nat serve`) for interactive runs and model calls
- Bright Data (SERP + Web Unlocker markdown extraction)
- Neon Postgres (sessions + event log + snapshots)
- LangGraph pipeline wrapped by NAT in `pipeline/`

## Architecture
- Interactive runs go browser-direct over NAT WebSockets
- `POST /api/chat` builds session context in Next.js and sends the model request to NAT's OpenAI-compatible chat endpoint
- `GET /api/sessions*` still read Neon directly from Next.js
- The NAT-backed pipeline writes sessions, events, and results into the same Neon database the app reads from

## Environment
Copy `.env.local.example` to `.env.local` and fill values:

```bash
cp .env.local.example .env.local
```

Required variables:
- `NAT_BASE_URL` (for example `http://127.0.0.1:8001`)
- `NEXT_PUBLIC_PIPELINE_TRANSPORT=nat_websocket`
- `NEXT_PUBLIC_NAT_BASE_URL`
- `BRIGHTDATA_API_TOKEN`
- `BRIGHTDATA_WEB_UNLOCKER_ZONE`
- `BRIGHTDATA_SERP_ZONE`
- `DATABASE_URL` (Neon/Postgres)

## Run
```bash
cd pipeline && nat serve --config_file nat_config.yaml --port 8001
cd eye-data-app && npm install
cd eye-data-app && npm run dev
```

Open:
- `/` landing
- `/terminal` live run workspace
- `/dashboard` historical sessions + trace replay
- `/how-it-works` architecture page

## Database model
Tables auto-created on first DB use:
- `sessions`
  - `session_id` (uuid, unique)
  - `topic`, `status`, `step`, `progress`
  - `meta` (jsonb: mode/provider/model/plan/selectedUrls/artifacts/perf)
  - timestamps
- `session_events`
  - `session_id` (fk)
  - `type`
  - `payload` (jsonb)
  - `created_at`

## Key APIs
- Browser NAT WebSocket transport for live runs
- `POST /api/chat` proxy follow-up questions to NAT
- `GET /api/sessions` list past sessions
- `GET /api/sessions/events?sessionId=...` replay trace
- `POST /api/sessions/snapshot` persist extra snapshots
- `GET /api/health?probe=1` probe NAT backend + local DB access
