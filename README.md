# VenueLoop

Monorepo: **web** (Vite + React + TypeScript + Tailwind + [shadcn/ui](https://ui.shadcn.com/)) and **API** (Express + TypeScript).

## Setup

```bash
npm install
```

## Dev

Terminal 1 — web (http://localhost:5173):

```bash
npm run dev:web
```

Terminal 2 — API (http://localhost:3001):

```bash
npm run dev:api
```

Health check: `GET http://localhost:3001/health`

Copy `.env.example` to **`.env`** in the repo root (or `apps/api`; `dotenv` resolves from the process cwd). Set:

- **`DATABASE_URL`** — Neon Postgres connection string (Dashboard → connect).
- **`BETTER_AUTH_SECRET`** — run `cd apps/api && npx @better-auth/cli secret` and paste the value.

Apply the Better Auth tables to Neon (after `DATABASE_URL` is set):

```bash
cd apps/api && npm run db:push
```

Better Auth routes: `http://localhost:3001/api/auth/*` (e.g. `GET /api/auth/ok`).

### Sign up (web)

With **both** dev servers running, open [http://localhost:5173/sign-up](http://localhost:5173/sign-up). The Vite dev server **proxies** `/api` to the API so auth cookies stay on the same origin (`localhost:5173`).

Optional: set `VITE_API_URL` in `.env` if the auth API base URL is not the Vite origin (e.g. production).

### shadcn components

From `apps/web`:

```bash
cd apps/web && npx shadcn@latest add <component>
```

## Build

```bash
npm run build
```

Product and technical docs live in [`docs/`](docs/).
