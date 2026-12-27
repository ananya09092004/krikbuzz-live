
# Krikbuzz Live

A full-stack live cricket match centre built for the Acciojob Full Stack Developer – Build Round 2.

## Stack
- Frontend: React + Vite
- API: Node.js + Express
- Realtime: native WebSocket
- Persistence: SQLite (`better-sqlite3`)
- Auth: JWT + bcrypt
- AI: optional Gemini commentary / Q&A (works in deterministic fallback mode without an API key)

## Local setup

### 1. API
```bash
cd server
cp .env.example .env
npm install
npm run dev
```

### 2. Web
```bash
cd client
cp .env.example .env
npm install
npm run dev
```

Open http://localhost:5173.

## Demo accounts
On first startup, the server creates:
- Admin: `admin@krikbuzz.local` / `KrikbuzzAdmin123!`
- Fan: sign up through the UI.

The admin can start/restart the demo simulator from the admin controls. The demo match also starts automatically.

## Required routes
- `GET /api/health`
- `POST /api/auth/signup`
- `POST /api/auth/login`
- `GET /api/matches`
- `GET /api/matches/:id/balls?since=<seq>`
- Native WebSocket: `/ws?matchId=<id>&since=<seq>` (JSON messages with `type: ball`)
- `POST /api/matches/:id/predictions`
- `GET /api/matches/:id/leaderboard`
- `POST /api/matches/:id/chat`
- `POST /api/matches/:id/ask`
- `POST /api/matches/:id/simulate` (admin only)

## Environment
See `.env.example` in both folders. Never commit real secrets.

## Important deployment note
SQLite is persistent only when the host provides a persistent disk. For Render, attach a persistent disk and set `DB_PATH=/var/data/krikbuzz.sqlite`. The live URL must remain available through the challenge's required period.

## AI behaviour
- Ball commentary is generated asynchronously and cannot block the ball event.
- Ask the match uses stored ball data to calculate supported statistics. It refuses questions that cannot be answered from available match data.
- Chat moderation has a local baseline blocklist and optional Gemini moderation. This is a demo safeguard, not a complete safety system.

## Tests
```bash
cd server
npm test
```

## AI usage log
AI assistance was used to scaffold and review implementation. The developer must personally review, test, understand, and be able to explain every shipped line before submission.

## Feature Status

| Feature | Status |
|---|---|
| User signup and login | Working |
| Live scoreboard | Working |
| Ball-by-ball updates | Working |
| Live ball simulator | Implemented |
| Predictions | Working |
| Leaderboard | Working |
| Fan chat | Working |
| Ask the Match | Working |
| AI commentary and Q&A | Implemented with fallback support |
| Chat moderation | Implemented |

## Testing

Core application flows were manually tested on the deployed frontend. Backend health endpoint was verified successfully.

## AI Usage Log

AI tools were used for development assistance, debugging, and code review. The implementation was reviewed and tested by the developer.
