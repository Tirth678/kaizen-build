# Project memory

## Product intent & audience

- Interactive Code Streaming Platform: users enter a prompt and watch a simulated AI build — step-by-step process view (left), streaming code editor (center), file explorer with real-time code streaming (right).
- **Frontend only, explicitly requested.** No backend; all logic runs in-browser with in-memory state. The "AI building" is simulated by in-browser logic (planner → run engine that streams steps and file content over time).
- Audience: users who want a visual/demo experience of AI code generation; may later want a real backend for actual AI output.

## Brand personality & voice

- Polished, developer-tool aesthetic; feels like watching a live coding session.
- Voice in UI: concise build-log lines ("Analyzing your request", "Scaffolding files", etc.) — imperative, technical, friendly.

## Visual design & UX direction

- Dark-themed landing screen with a large prompt box; Enter or Build button starts the run.
- Three-panel workspace: steps feed (left), streaming code view (center), file explorer (right).
- Streaming code view: line numbers, character-chunk streaming, live progress %, blinking cursor, "follow" auto-scroll toggle.
- File explorer: files pulse green while being written, folders auto-expand, clickable files open in viewer; files-written counter on completion.
- Step states: spinner while running, checkmark when done, streamed log lines beneath.
- Prompt bar at top for follow-up change requests; "New build" resets state.
- Stack: Vite + React, Tailwind, lucide-react icons, `@/` path alias (per `.bolt/prompt`).

## Decisions, constraints & rationale

- No backend/API calls — everything simulated client-side; planner generates plausible, prompt-derived file names (e.g. "task manager with priority tags" → `TaskManagerView.tsx`, matching page, types file).
- Watch for template-literal backticks inside generated code snippets — they broke builds before; use string concatenation for embedded quotes/backticks in simulated file content.
- Keep TypeScript strictness clean (avoid implicit-any in explorer components).
- Global styling/stack rules exist in `.bolt/prompt` — do not duplicate here.

## Open questions & assumptions

- If real AI-generated code is wanted later, a backend step will be required — currently out of scope by user instruction.
- Assume simulated builds are deterministic enough per prompt for demo purposes; no persistence between sessions.