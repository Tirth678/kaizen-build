# Koder by FlinT Systems

Describe an app and watch it build. Koder generates React, Node.js API, or terminal projects from a prompt, streams the build steps and files in the browser, then runs the result inside WebContainer.

- **App:** https://client-three-mu-71.vercel.app
- **API:** https://server-ei6p.vercel.app

## Features

- Prompt-to-project generation with follow-up edits on existing files.
- Streaming build steps, line-by-line file writes, and syntax-highlighted code viewer.
- Live in-browser execution with WebContainer and an embedded preview iframe.
- React, Node.js API, and terminal project templates.
- Session persistence in `localStorage` with safe restore.
- Responsive workspace with mobile Steps / Preview / Code / Files tabs.
- Animated thinking-orb loading states (shadcn-compatible component structure).
- Production-hardened API: CORS allowlist, security headers, compression, request limits, rate limiting, JSON validation, and structured errors.

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 18, TypeScript, Vite 7, Tailwind CSS 3, Lucide React |
| Runtime preview | `@webcontainer/api` (requires cross-origin isolation) |
| Backend | Express 5, TypeScript, OpenRouter Responses API |
| Deploy | Vercel (separate client and server projects) |

## Architecture

```text
Browser (React/Vite)
  ├─ POST /template ──────▶ Express API ──▶ OpenRouter model
  │                            │
  │                            └─ returns <koderArtifact> XML
  ├─ parses <koderAction> steps and streams files locally
  ├─ boots WebContainer lazily after generation completes
  └─ POST /edit ──────────▶ Express API ──▶ updates existing source files
```

The backend only returns generated project text; code is executed in the browser through WebContainer. Follow-up edits are restricted to existing source files and cannot modify `package.json` or lockfiles.

## Project Structure

```text
.
├── client/                  # Vite + React + TypeScript frontend
│   ├── components.json      # shadcn configuration
│   ├── src/
│   │   ├── components/      # UI and workspace components
│   │   │   └── ui/          # shadcn components (thinking-orbs)
│   │   ├── hooks/           # WebContainer hook
│   │   ├── lib/             # engine, session, WebContainer, utils
│   │   ├── steps.ts         # XML artifact parser
│   │   └── config.ts        # backend URL, model label, prompt limit
│   └── vercel.json          # SPA rewrites, COOP/COEP, security/cache headers
├── server/                  # Express API
│   ├── src/
│   │   ├── app.ts           # routes, CORS, rate limit, validation
│   │   ├── prompts.ts       # system prompt and examples
│   │   ├── markdown.ts      # allowed HTML element list
│   │   └── constants.ts
│   └── vercel.json          # function timeout config
└── README.md
```

## Prerequisites

- Node.js 20+ and npm
- [Bun](https://bun.sh) 1.2+ for running/installing the server (or use Node with your own TS runner)
- An [OpenRouter](https://openrouter.ai) API key
- A Chromium-based browser for the WebContainer preview

## Local Development

### 1. Server

```bash
cd server
bun install
cp .env.example .env
# Set OPENROUTER_API_KEY in server/.env
bun run src/index.ts
```

The API runs at `http://localhost:3000`. Verify with `curl http://localhost:3000/health`.

### 2. Client

```bash
cd client
npm install
cp .env.example .env.local
npm run dev
```

The app runs at `http://localhost:5173`. Leave `VITE_BACKEND_URL` empty locally: Vite proxies `/api/*` to `http://localhost:3000`.

### Useful Commands

```bash
# Client
cd client
npm run dev        # start dev server
npm run typecheck  # TypeScript check
npm run lint       # ESLint
npm run build      # production build
npm run preview    # preview production build

# Server
cd server
bun run src/index.ts
bunx tsc --noEmit
```

## Environment Variables

### Client (`client/.env.local` or Vercel env)

| Variable | Required | Description |
| --- | --- | --- |
| `VITE_BACKEND_URL` | Production | Full URL of the deployed API, e.g. `https://server-ei6p.vercel.app`. Empty locally uses `/api/` proxy. |
| `VITE_MODEL_NAME` | No | Label displayed in the UI. Defaults to `nvidia/nemotron-3.5-super-vl:free`. |

### Server (`server/.env` or Vercel env)

| Variable | Required | Description |
| --- | --- | --- |
| `OPENROUTER_API_KEY` | Yes | OpenRouter API key. Never expose this to the client. |
| `OPENROUTER_MODEL` | No | Model ID. Defaults to `nvidia/nemotron-3.5-super-vl:free`. |
| `OPENROUTER_REASONING_EFFORT` | No | Reasoning effort (`minimal`, `low`, `medium`, `high`). Lower values reduce time to first output. |
| `FRONTEND_URL` | Production | Comma-separated allowed CORS origins. Supports `*` wildcards, e.g. `https://client-three-mu-71.vercel.app,https://client-*-tirth678s-projects.vercel.app`. |
| `RATE_LIMIT_MAX` | No | Maximum requests per IP per 60-second window. Defaults to `20`. |
| `PORT` | No | Local server port. Defaults to `3000`. |

## API Reference

All API responses are JSON and use `Cache-Control: no-store`.

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/health` | Health check: `{ "status": "ok" }`. |
| `POST` | `/template` | Generate a new project. Body: `{ "prompt": string }` (max 4000 chars). Returns `{ prompt, uiPrompt, template, content }`. |
| `POST` | `/edit` | Edit existing files. Body: `{ "text": string, "template": "react" \| "node" \| "terminal", "files": [{ "path": string, "content": string }] }`. Returns `{ content }`. |
| `POST` | `/chat` | Text completion helper. Body: `{ "text": string, "uiPrompt"?: string }`. Returns `{ content }`. |

Status codes:

- `400` invalid input, prompt too long, or malformed JSON.
- `413` request body or project context too large.
- `429` rate limit exceeded with `Retry-After`.
- `500` unexpected server error.
- `502` model output incomplete.
- `503` missing `OPENROUTER_API_KEY`.

## Production Notes

### Security

- CORS allowlist is built from `FRONTEND_URL`; disallowed origins receive no `Access-Control-Allow-Origin` header.
- API sets `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, and `Cache-Control: no-store`; `x-powered-by` is disabled.
- JSON body limit is `2mb`; prompt length is capped at 4000 characters; edit context is capped at 300 KB; max 100 files per edit.
- `/edit` accepts only existing source paths and blocks manifest/lockfile changes.
- Rate limiting is per-instance in memory. For multi-instance or stricter global limits, back it with a shared store such as Redis/Upstash.

### Performance

- `compression` gzips JSON API responses.
- WebContainer code is loaded lazily only after the build finishes, keeping the initial bundle small.
- The frontend preloads only the Latin JetBrains Mono subsets.
- Hashed Vite assets are served with `Cache-Control: public, max-age=31536000, immutable`.
- Preview logs are capped at 20,000 characters to prevent unbounded memory growth.
- WebContainer boots only when the preview is actually needed.

### WebContainer Requirements

The client must be served with:

```text
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

Both the Vite dev/preview server and `client/vercel.json` set these headers. Removing them will break WebContainer boot.

### Build Size

A production client build is approximately 250 KB JS and 26 KB CSS before gzip, with WebContainer split into a separate lazy chunk.

## Deployment (Vercel)

Two Vercel projects are used from this monorepo:

- **Client project** (`client`): Root Directory `client`, framework Vite, output `dist`.
- **Server project** (`server-ei6p`): Root Directory `server`, Express preset, `src/app.ts` function with `maxDuration: 300`.

Set environment variables in each Vercel project:

- Server: `OPENROUTER_API_KEY`, `FRONTEND_URL`, optional `OPENROUTER_MODEL`, `RATE_LIMIT_MAX`.
- Client: `VITE_BACKEND_URL=https://server-ei6p.vercel.app`.

Deploy from the repository root when projects are linked:

```bash
vercel deploy --prod --project client --scope tirth678s-projects
vercel deploy --prod --project server-ei6p --scope tirth678s-projects
```

If `FRONTEND_URL` includes a wildcard for Vercel preview deployments, keep the production origin listed explicitly.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| “WebContainer requires cross-origin isolation” | Ensure COOP/COEP headers are present on the client deployment. |
| “Could not reach the Koder service” | Check `VITE_BACKEND_URL` on the client and that the API `/health` endpoint responds. |
| CORS error in browser | Add the exact frontend origin to `FRONTEND_URL` (comma-separated) and redeploy the server. |
| `OPENROUTER_API_KEY is not configured` | Add the key to the server environment and redeploy. |
| Preview stays on loading | Check the WebContainer logs panel; ensure the generated project has a valid `package.json` and start/dev script. |
| Follow-up edit rejected | Edits must target existing source files; `package.json` and lockfiles are protected. |

---

Built by FlinT Systems.
