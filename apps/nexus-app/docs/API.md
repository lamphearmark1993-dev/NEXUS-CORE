# API

All `/api/*` routes except `health` and `login` need `Authorization: Bearer <token>`.

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/health` | Status, whether AI and auth are configured |
| POST | `/api/login` | `{ key }` → `{ token }` |
| GET | `/api/projects` | Project registry |
| GET | `/api/tasks` | All tasks |
| POST | `/api/tasks` | `{ project_id, title, description?, priority?, due? }` |
| PATCH | `/api/tasks/:id` | Update `status` (backlog/todo/doing/done), `priority`, `title`, `description`, `due` |
| DELETE | `/api/tasks/:id` | Delete task |
| GET | `/api/chat` | Last 50 chat messages |
| POST | `/api/chat` | `{ message }` → `{ reply, changes }` (AI may add/update tasks) |
| GET | `/api/integrations` | Declared integration state from the shared registry: `status`, `adapter`, `evidence`, plus a summary. Nothing is reported connected without recorded evidence. |
| GET | `/api/audit?limit=` | Tamper-evident audit trail: `verified`, plus events with their hash-chain digests. Credential-shaped fields are redacted before hashing. |
| GET | `/api/models` | Configured models `[{id,label,provider,vision}]` (first = default) |
| GET | `/api/agent` | Agent status: configured, running session, VM power, agent health |
| GET | `/api/agent/screenshot?w=&q=` | Live JPEG of the PC screen |
| POST | `/api/agent/action` | Manual action (same body as the VM agent's `/action`; `space:"norm"` for 0–1 coordinates) |
| GET | `/api/agent/ui-tree` | Accessibility summary of the foreground window |
| POST | `/api/agent/run` | `{instruction, model?, session_id?, max_steps?}` → SSE stream: `session`, `user`, `observe`, `step`, `note`, `end` (`done`/`waiting`/`limit`/`stopped`/`error`). A `session_id`, or an instruction starting with "continue", resumes that session |
| POST | `/api/agent/stop` | Stop the running run |
| GET | `/api/agent/stream?id=` | Re-attach to a running session's stream |
| GET | `/api/agent/sessions` | Run history |
| GET/DELETE | `/api/agent/sessions/:id` | One run with all its steps / delete it |
| GET | `/api/agent/sessions/:id/shots/:n` | Stored screenshot of step n (replay) |
