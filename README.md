# Cricket Performance Manager

A standalone cricket player, match and performance management platform.

## Stack
- Frontend: Vanilla HTML, CSS and JavaScript
- API: Node.js + Express
- Database: Neon PostgreSQL
- PostgreSQL driver: `pg`

## Repository layout
- `frontend/` — static browser application
- `backend/` — REST API (deploy separately from the static frontend)
- `database/` — SQL schema and migrations
- `scripts/` — backup and maintenance scripts

## Local setup

### 1. Requirements
- Node.js 20 or newer
- A Neon PostgreSQL project

### 2. Configure the API
```bash
cd backend
npm install
cp .env.example .env
```
Edit `backend/.env` and set `DATABASE_URL` to your Neon connection string. Keep `.env` private; never commit it.

### 3. Create the database tables
Run `database/schema.sql` in the Neon SQL Editor.

### 4. Start the API
```bash
cd backend
npm run dev
```
The API defaults to `http://localhost:4000`.

### 5. Open the frontend
For local development, serve the `frontend/` directory with a static file server (for example, VS Code Live Server). Set the API base URL in `frontend/assets/js/config.js` if needed.

## Important security note
The browser must never connect directly to Neon. Database credentials belong only in the backend environment variables.

## Initial milestone
This starter establishes the project structure, API health/database checks, and the first database schema. Player, match, scoring, analytics and team-selection features will be added in subsequent milestones.


## Cricket Score Bug automatic integration

The backend can poll the Cricket Score Bug live feed and import match snapshots
into the Player Management database. It runs from the long-lived Express backend
process (not from the static browser frontend).

1. Apply `database/migrations/002_cricket_score_bug_integration.sql` to the
   existing Neon database. For a fresh database, use the updated
   `database/schema.sql`.
2. Set `SCORE_BUG_API_BASE_URL`, `SCORE_BUG_API_USERNAME=Admin`, and
   `SCORE_BUG_API_PASSWORD` in the backend host's private environment settings.
   Do not put the password in frontend JavaScript, source control, URLs, or logs.
3. Keep `SCORE_BUG_AUTO_SYNC=true`. The worker checks `/api/live` every 5 seconds
   by default; `SCORE_BUG_POLL_INTERVAL_MS` can be increased if needed.
4. Deploy/restart the backend service. Check `GET /api/live-sync/status`.
   `POST /api/live-sync/sync` triggers a manual import, and
   `GET /api/live-sync/source` checks the upstream feed without importing it.

The integration upserts source teams, player profiles, match metadata, match
squads, and per-match player batting/bowling/fielding figures. It uses the
source match/player/team IDs as stable external identities so repeated polling
updates the same records rather than duplicating them. Existing manually entered
performance rows are not overwritten by the automatic importer.

The worker requires a continuously running Node.js process. If the backend is
deployed on a serverless-only host, use a persistent worker service or a
scheduled job instead of relying on `setInterval`.
