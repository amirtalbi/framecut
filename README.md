# FrameCut

Video review platform. Client Frame.io. Upload video, get preview + thumbnail, timecode comments, share link public.

## Stack

- Backend: NestJS + Prisma + PostgreSQL
- Queue/cache/pubsub: Redis (BullMQ)
- Storage: MinIO (S3-compatible)
- Transcode worker: ffmpeg, separate process
- Frontend: Nuxt 3, Pinia, Socket.io client, i18n
- Realtime: Socket.io gateway, namespace `/framecut`
- Monorepo: pnpm workspaces

## Architecture

```
frontend (Nuxt, :3000)
   |
   v
backend (NestJS API, :4000) --- postgres (data)
   |                        --- redis (cache, queue, pubsub)
   |                        --- minio (video/preview/thumb objects)
   v
worker (separate process) --- ffmpeg transcode
```

Backend and worker share same Docker image (`apps/backend/Dockerfile`), worker started with `pnpm worker` command override in docker-compose.

## Data model (Prisma)

- **User**: auth, email verify flag, refresh tokens
- **Project**: owned by User, holds Videos
- **Video**: belongs to Project. `originalName` + `version` track re-uploads of same logical file. `threadId` shared across versions (comments carry over). `status`: PENDING → TRANSCODING → READY / FAILED
- **Comment**: tied to `threadId` (not videoId directly) so comments persist across versions. `timecodeMs` for frame-accurate feedback. `parentId` for replies
- **ShareLink**: token-based public access, VIEW or COMMENT permission, optional expiry, revocable
- **RefreshToken**: rotation-based, hashed, tied to tokenId

## Upload flow

Two paths, both in `videos.service.ts`:

1. **Direct**: `createUploadUrl` → presigned MinIO PUT URL → client uploads → `confirmUpload` checks object exists, content-type is `video/*`, size > 0 → enqueues transcode job
2. **Chunked** (large files): `initChunkedUpload` stores session in Redis (`upload-session:{videoId}`) → `uploadChunk` per part, tracked in a Redis set (`upload-chunks:{videoId}`), enforces `MIN_CHUNK_SIZE_BYTES` on non-final parts → `completeChunkedUpload` verifies all indexes present, calls `storage.composeParts`, cleans up, enqueues transcode

Each new upload for an existing logical filename bumps `version` and reuses `threadId`.

## Transcode worker (`worker.ts`)

Runs as its own process, listens on BullMQ `transcode` queue:

1. Pull video row, get presigned download URL from MinIO, fetch to temp dir
2. `ffmpeg` → scale to 720p, h264/aac, faststart → `preview.mp4`
3. `ffmpeg` → single frame thumbnail → `thumbnail.jpg`
4. Upload both back to MinIO, set video `status = READY`, publish `video:ready` on Redis pubsub channel `framecut-events`
5. On failure: `status = FAILED`, publish `video:failed`

Second queue, `retention`, runs a cron job (`0 3 * * *`) that purges videos older than `RETENTION_DAYS` whose share links are all revoked/expired — deletes DB rows + all MinIO objects (source, preview, thumb).

## Realtime (`framecut.gateway.ts`)

Socket.io gateway, namespace `/framecut`. On connect: rate-limits by IP, authenticates via JWT (owner) or share token (guest). Subscribes to Redis channel `framecut-events` and re-broadcasts to the right room (`project:{id}`) so every connected client sees upload progress, transcode completion, and new comments live without polling.

## Comments

Keyed by `threadId`, not `videoId` — a comment thread survives across re-uploaded versions of the same file. Access controlled via `ensureVideoAccess`: either owner JWT or a valid, non-revoked, non-expired share token with COMMENT permission.

## Share links

Owner-only creation. Random 24-byte hex token. Two permission levels: VIEW (watch only) or COMMENT. Optional `expiresAt`. Revocable without deleting (`revoked` flag), which also feeds the retention purge logic.

## Auth

JWT access + refresh token pair. Refresh tokens hashed (sha256) and stored with a `tokenId` for rotation/revocation tracking. Email verification via 6-digit code in Redis (15 min TTL) sent through nodemailer. Password reset flow same pattern.

## Environment

Config validated at boot via Joi (`config/env.ts`). Required: `FRONTEND_URL`, `JWT_ACCESS_SECRET`/`JWT_REFRESH_SECRET` (min 32 chars), `DATABASE_URL`, `REDIS_URL`, `MINIO_*`. Hard rule: `NODE_ENV=production` requires `MINIO_USE_SSL=true`, boot throws otherwise. SMTP optional (empty defaults = no real email sending). `RETENTION_DAYS` default 30.

## Running locally

```bash
cp .env.example .env   # fill in secrets — file not present in repo, create it
pnpm install
docker compose up -d postgres redis minio
pnpm --filter backend prisma migrate deploy
pnpm dev                # runs backend + frontend in parallel
pnpm --filter backend worker   # separate terminal, transcode worker
```

Or full stack in Docker:

```bash
docker compose up --build
```

Backend on `:4000`, frontend on `:3000`, MinIO console on `:9001`.

## Known loose ends in repo

- Two patch files sit at root unapplied: `fix-resumable-upload.patch`, `hardening-round2.patch` — check if merged into current `videos.service.ts`/`storage.service.ts` or still pending
- No root `.env.example` found — build one from `envSchema` in `apps/backend/src/config/env.ts`
- `pnpm test` just runs `build` across packages, not actual test execution — real tests exist (`*.spec.ts` in auth, comments, share-links) but aren't wired to a `test` script