# Online Chess Backend

Real-time multiplayer chess backend using Socket.IO + REST APIs with JWT auth, matchmaking, server-side move validation, and optional Redis scaling.

## Features

- JWT-secured auth (`/api/auth/register`, `/api/auth/login`, `/api/auth/me`)
- Socket.IO real-time events for queueing, match start, moves, and resignation
- Server-side chess rule validation using `chess.js`
- Matchmaking queue with automatic pairing
- Game session state tracking (FEN/PGN/move list)
- Redis adapter + Pub/Sub for horizontal scaling (optional)

## Quick Start

```bash
npm install
cp .env.example .env
npm run dev
```

### Environment

- `PORT`: API and socket server port (default `4000`)
- `JWT_SECRET`: secret key used to sign tokens
- `JWT_EXPIRES_IN`: token TTL, e.g. `7d`
- `CORS_ORIGIN`: frontend origin, e.g. `http://localhost:3000`
- `USE_REDIS`: `true` or `false`
- `REDIS_URL`: e.g. `redis://localhost:6379`

## REST API

### Register

`POST /api/auth/register`

```json
{
  "username": "player1",
  "password": "secret123"
}
```

### Login

`POST /api/auth/login`

```json
{
  "username": "player1",
  "password": "secret123"
}
```

### Current User

`GET /api/auth/me`

Header:

`Authorization: Bearer <jwt-token>`

## Socket Events

Client -> Server:

- `queue:join`
- `queue:leave`
- `game:state`
- `move:make` with `{ "from": "e2", "to": "e4", "promotion": "q" }`
- `game:resign`

Server -> Client:

- `connected`
- `queue:waiting`
- `queue:left`
- `match:found`
- `game:state`
- `move:accepted`
- `move:rejected`
- `game:ended`
- `game:update` (when Redis sync is enabled)

## Production Notes

- Replace in-memory user/game storage with persistent DB (PostgreSQL recommended).
- Add refresh tokens, rate limiting, and stricter payload validation.
- Persist and replay active game sessions for crash recovery.

## Scalability

- Socket.IO uses the Redis adapter when `USE_REDIS=true`, enabling horizontal scaling across multiple Node instances.
- Game updates are published via Redis Pub/Sub so every instance stays in sync on game events.
- Server code is stateless per request; only in-memory game state remains to be moved to Redis/DB for full multi-instance resilience.
