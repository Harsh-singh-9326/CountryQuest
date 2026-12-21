# Country Clash — Deployment Guide (Docker & Ubuntu VPS)

## Required Environment Variables
See `.env.example`:
- `SESSION_SECRET`: 32+ char cryptographically random secret (`openssl rand -hex 32`).
- `DATABASE_URL`: PostgreSQL connection string (e.g. `postgres://user:pass@host:5432/country_clash`).
- `REDIS_URL`: Redis connection string (`redis://redis:6379`) for Socket.IO Redis adapter and queue coordination.
- `AUTH_PROVIDER`: Set to `supabase` in production with Supabase Auth, or `local` for self-hosted scrypt + HMAC sessions.
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`: Required when `AUTH_PROVIDER=supabase`. Never expose `SUPABASE_SERVICE_ROLE_KEY` to browser code (`NEXT_PUBLIC_*`).
- `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_GAME_SERVER_URL`, `CORS_ORIGIN`: Canonical HTTPS URLs in production.

## Local Docker Compose Stack
```bash
cp .env.example .env
# Edit .env with strong SESSION_SECRET and POSTGRES_PASSWORD
docker compose up --build -d
```
Services started:
- `postgres:16-alpine` (automatically runs `supabase/migrations/001_initial_schema.sql` & `002_rls_and_functions.sql`)
- `redis:7-alpine` with `deploy/redis.conf`
- `game-server` on `:3101` (`GET /health`)
- `web` on `:3100` (`GET /api/health`)

## Ubuntu VPS Production Deployment
1. Provision Ubuntu 22.04/24.04 VPS with Docker Engine, Docker Compose plugin, Nginx, and Certbot.
2. Clone repository and configure `.env` with `NODE_ENV=production`, strong `SESSION_SECRET`, Supabase/Postgres `DATABASE_URL`, and `REDIS_URL`.
3. Run database migrations:
   ```bash
   npm run db:migrate
   ```
4. Build and launch containers (`docker compose up -d --build`).
5. Install `deploy/nginx.conf` in `/etc/nginx/sites-available/countryclash`, obtain TLS certificate via `certbot --nginx -d yourdomain.com`, and verify WSS upgrades on `/socket.io/`.
6. Configure `NEXT_PUBLIC_GAME_SERVER_URL=https://yourdomain.com` so browser Socket.IO clients connect over HTTPS/WSS through Nginx.

## Database Backups & Recovery
- Automated daily logical backup:
  ```bash
  pg_dump "$DATABASE_URL" --format=custom --file="backup_$(date -u +%Y%m%d).dump"
  ```
- Restore into a clean database:
  ```bash
  pg_restore --clean --if-exists --dbname="$DATABASE_URL" backup_YYYYMMDD.dump
  ```
- For Supabase-hosted Postgres, enable Point-in-Time Recovery (PITR) and verify `public.finalize_match_transaction` permissions are restricted to `service_role`.
