# Apex Rent a Car — Management System

Full-stack **Rent a Car Management System** built with **Angular 21** (standalone components + Signals), **Bootstrap 5**, **Chart.js**, **Node.js / Express**, and **SQLite** (`better-sqlite3`).

## Project Structure

- `src/app/` — Angular 21 frontend (`core/`, `shared/`, `layout/`, `features/`)
- `backend/` — Node.js + Express REST API, SQLite migrations, seed script, uploads, backups
- `netlify.toml` — Netlify production build configuration for the Angular frontend

## Installation

1. **Install frontend dependencies:**
   ```bash
   npm install
   ```
2. **Install backend dependencies:**
   ```bash
   cd backend
   npm install
   ```
   > On npm 12+, if `better-sqlite3` install scripts are blocked: `npm install-scripts approve better-sqlite3 && npm rebuild better-sqlite3`.

3. **Environment configuration:**
   Copy `backend/.env.example` to `backend/.env` and update `JWT_SECRET` for production.

## Default Admin Account

Created automatically on first backend startup:
- **Email:** `admin@rentacar.pk`
- **Password:** `Admin@123`

## Development Commands

Run the backend and frontend in separate terminals:

```bash
# Terminal 1 — Backend API (http://localhost:3000)
npm run backend:dev

# Terminal 2 — Angular Frontend (http://localhost:4200, proxied to :3000)
npm start
```

## Production Build

```bash
npm run build:prod
```
Output is written to `dist/rentacar-ms/browser/`.

## Database Backup & Restore

- **CLI backup:** `cd backend && npm run backup`
- **In-app:** Go to **Settings → Backup & Restore** (Admin only) to download a live `.db` snapshot or restore from a `.db` file.
