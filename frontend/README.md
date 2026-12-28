# TekTribe Trainer — Frontend

React 18 + Vite + TypeScript PWA for the TekTribe Trainer game.

## Setup

```bash
cd frontend
npm install
cp .env.example .env.local
npm run dev
```

## Environment Variables

| Variable | Description |
|----------|-------------|
| `VITE_OVERSEER_ID_ISSUER` | TekTribe Passkey issuer (default: https://id.overseer.ae) |
| `VITE_OVERSEER_ID_CLIENT_ID` | OAuth client ID (default: tektribe-trainer) |
| `VITE_API_URL` | Backend FastAPI URL (default: http://localhost:8000) |

## Scripts

- `npm run dev` — Start Vite dev server (port 5173)
- `npm run build` — TypeScript check + production build
- `npm run preview` — Preview production build
- `npm run lint` — ESLint check
- `npm run test` — Jest unit tests
