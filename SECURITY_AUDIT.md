# Security Audit Report — Country Quest (Country Clash)

Audit date: 2026-12-23 UTC
Live Production URL: `https://country-quest.harshs9326.workers.dev`

## 1. Automated Scans & Verification Performed
- **Dependency Audit (`npm audit --json`)**: `0` vulnerabilities (`critical: 0`, `high: 0`, `moderate: 0`, `low: 0`).
- **Static Sink & Secret Scan**: Verified `src/`, `server/`, `cloudflare/`, `wrangler.jsonc`, and markdown docs contain zero hardcoded API tokens or origin secrets. Only `GlobiEmote.tsx` uses `dangerouslySetInnerHTML` over sanitized deterministic catalog SVGs plus static `JSON.stringify` Schema.org scripts.
- **Security Test Suite (`tests/security/security-controls.test.ts` inside `vitest run`)**: Passed (`9/9` test files, `38/38` tests).
- **Live HTTPS Security Headers & Origin Protection Verification** (`verify_prod_live.py` against `https://country-quest.harshs9326.workers.dev`):
  - `Content-Security-Policy` present (`frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`)
  - `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Strict-Transport-Security: max-age=31536000; includeSubDomains`
  - Direct request to origin Nginx gateway (`http://127.0.0.1:3180/api/health`) without `X-Origin-Secret` returned `403 Forbidden`.
  - UFW port `3180/tcp` restricted strictly to Cloudflare IPv4 & IPv6 CIDRs.
- **Database Isolation & Backup Restoration**:
  - Dedicated production database `country_quest_prod` owned by non-superuser least-privilege role `country_quest_app` (`NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS`), PostgreSQL bound to `localhost:5432` (`ssl=on`), Redis bound to `127.0.0.1 -::1`.
  - Tested `pg_dump` -> `pg_restore --clean --if-exists` restoring 16/16 schema tables cleanly; automated daily backup script produced `135K` dump in `/var/backups/country-clash/`.

## 2. Final Security Checklist

| Check | Status | Evidence / Notes |
| --- | --- | --- |
| Critical / High dependency vulnerabilities | PASS | `npm audit`: 0 critical, 0 high, 0 total |
| Exposed credentials in Git/code | PASS | Verified clean via grep (`no_secrets_in_repo`); runtime secrets stored in `/etc/country-clash/env` (`640`) & Cloudflare Worker secret |
| Public database / Redis exposure | PASS | PostgreSQL `localhost:5432`, Redis `127.0.0.1:6379` |
| Least-privilege DB role | PASS | `country_quest_app` (`NOSUPERUSER`, `NOBYPASSRLS`) |
| Database backup & restoration | PASS | Daily cron configured + `135K` dump & 16-table `pg_restore` verified |
| Input validation & WebSocket auth | PASS | Zod `.strict()` + live `wss://` Socket.IO AI match verified |
| Gameplay manipulation protection | PASS | Server timers, hidden answers, transactional finality |
| HTTP security headers & no-store APIs | PASS | Verified live via HTTPS on `https://country-quest.harshs9326.workers.dev` |
| Origin bypass protection (`:3180`) | PASS | Verified `403` without `X-Origin-Secret` + UFW restricted to Cloudflare IPv4/IPv6 ranges |
| SSH key-only hardening | BLOCKED (SAFE) | `/home/ubuntu/.ssh/authorized_keys` is 0 bytes (`PasswordAuthentication yes` preserved intentionally so SSH access is not lost until you add an authorized public key) |
| Encrypted Worker <-> Origin hop | RESIDUAL RISK | Edge TLS 1.3 terminates at Cloudflare Workers; Worker -> origin `:3180` traverses `http://103-135-121-152.sslip.io:3180` with `X-Origin-Secret` because upstream network blocks outbound port `7844` (`cloudflared` tunnel) & UFW blocks port `80` (`certbot` HTTP-01) |
| Legacy UFW ports `8080`/`8081` | OPERATOR NOTE | Still open on UFW for the unrelated `8080`/`8081` host test processes (`pid 293417/293418`); close via `ufw` once those test processes are retired |
