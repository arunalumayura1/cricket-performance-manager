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
