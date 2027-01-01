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
