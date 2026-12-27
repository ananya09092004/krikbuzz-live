
# Architecture

```text
React mobile-first client
  | REST (Bearer JWT)                 | Socket.IO
  v                                   v
Express API --------------------> Native WebSocket hub
  |                                   ^
  |                                   |
  v                                   |
SQLite (users, matches, balls,        |
 predictions, chat)                  |
  ^                                   |
  |                                   |
Ball simulator -> persist ball -> emit `ball`
       |
       +--> async AI commentary update

Ask the match -> SQL-derived match facts -> constrained answer
Chat -> rate limit -> moderation -> persist -> broadcast
```

## Data model
- users(id, email, password_hash, name, role)
- matches(id, title, status, created_at)
- balls(id, match_id, seq, innings, over_number, ball_in_over, batter, bowler, runs, extras, wickets, legal, commentary, created_at)
- predictions(id, match_id, user_id, innings, over_number, bucket, points)
- chat(id, match_id, user_id, name, text, created_at)

## Reconnect design
Every ball receives a monotonically increasing `seq` inside the database transaction. Client connects with its last seen sequence. Server first sends all persisted balls with `seq > since` in ascending order, then subscribes the socket to live events. To avoid a replay/live race, the server joins the match room before reading replay; it buffers live events while replay is sent, then flushes only events whose sequence exceeds the replay high-water mark.

## Prediction design
A unique database constraint enforces one prediction per user per innings/over. The API rejects a prediction once that over has begun. At the end of an over, predictions are scored: 10 points exact, 3 points if the selected bucket is adjacent, otherwise 0.

## Scale trade-offs
This single-instance SQLite version is suitable for a demonstrable MVP. For multi-instance scale, use PostgreSQL for durable state and Redis Pub/Sub (or a managed WebSocket adapter) for cross-instance fan-out. At 100,000 concurrent fans, add load balancing, horizontal WebSocket nodes, Redis/Kafka event distribution, read replicas/cache, backpressure, observability, and CDN delivery.
