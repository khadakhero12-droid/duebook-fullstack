# Duebook: full-stack task manager (React, Express, SQLite, JWT)

## Setup (Node 22.13+, 24 LTS recommended)
    npm run setup
    cp backend/.env.example backend/.env      # Windows: copy backend\.env.example backend\.env
    node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
Paste that output after `JWT_SECRET=` in `backend/.env`, then:

    npm run build
    npm start                                 # http://localhost:4000

Development: `npm run dev --prefix backend` and `npm run dev --prefix frontend` in two terminals, then open the Vite URL.

## Environment variables
| Name | Required | Default | Purpose |
|---|---|---|---|
| JWT_SECRET | yes | none | Signs and verifies tokens (32+ characters) |
| JWT_EXPIRES_IN | no | 1h | Token lifetime |
| PORT | no | 4000 | API port (update vite.config.js if changed) |
| DB_FILE | no | tasks.db | SQLite file, relative to backend/ |

## Database initialization
No database server is needed. Tables `users` and `tasks` are created on first start (schema in `backend/src/app.js`).
Confirm from `backend/` after starting once:

    node -e "const {DatabaseSync}=require('node:sqlite');console.log(new DatabaseSync('tasks.db').prepare('select name from sqlite_master where type=?').all('table'))"

Expected: `users` and `tasks`. `npm test` checks auth, CRUD, validation and per-user isolation against an in-memory database.

## API
| Method | Path | Success |
|---|---|---|
| POST | /api/auth/signup, /api/auth/login | 201 / 200, returns token |
| GET | /api/tasks | 200 |
| POST | /api/tasks | 201 |
| PATCH | /api/tasks/:id | 200 |
| DELETE | /api/tasks/:id | 204 |

Task routes need `Authorization: Bearer <token>`. Errors return `{"error":"..."}`.

## Security notes and limits
- The token is held in memory only, so refreshing the page logs you out. Persistent login would need an HttpOnly refresh cookie.
- Passwords are bcrypt-hashed and auth routes are rate limited.
- Before public deployment, add HTTPS (reverse proxy), set Express `trust proxy` to match it, and back up the database. There is no password reset.
