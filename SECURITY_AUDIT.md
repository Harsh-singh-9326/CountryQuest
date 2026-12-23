# Security Audit Report — Country Quest (Country Clash)

Audit date: 2026-12-23 UTC
Scope: Country Quest repository (`agy/ux-overhaul`) and origin Ubuntu 26.04.1 LTS VM.

## 1. Automated Scans & Verification Performed
- **Dependency Audit (`npm audit --json`)**: `0` vulnerabilities (`critical: 0`, `high: 0`, `moderate: 0`, `low: 0`).
- **Static Sink & Secret Scan**: Checked `src/` and `server/` for hardcoded credentials, `eval`, `new Function`, `child_process`, `innerHTML`, and `dangerouslySetInnerHTML`. Only `GlobiEmote.tsx` uses `dangerouslySetInnerHTML` on deterministic catalog SVG strings (`getGlobiEmoteInnerSvg` with sanitized alphanumeric IDs) plus JSON-LD `<script type="application/ld+json">` serialized via `JSON.stringify` over static schema objects.
- **Security Integration Suite (`tests/security/security-controls.test.ts` inside `vitest run`)**: Passed (`9/9` test files, `38/38` tests). Verified unauthenticated/forged WebSocket rejection, cross-match snapshot isolation, duplicate submission rejection, stale round rejection, answer leakage prevention, SQL injection neutralization, and sliding-window rate limiting.
- **Live HTTP Security Header Verification**: Verified against Next.js production server (`next start`):
  - `Content-Security-Policy` present (`frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`)
  - `X-Frame-Options: DENY`
  - `X-Content-Type-Options: nosniff`
  - `Strict-Transport-Security: max-age=31536000; includeSubDomains`
  - `Cache-Control: no-store, private` on authenticated `/api/profile`
- **Database Security & Backup Restoration Test**:
  - PostgreSQL 18 verified bound exclusively to `localhost` (`listen_addresses = localhost`, `ssl = on`).
  - Role `country_clash` verified non-superuser (`rolsuper = f`, `rolbypassrls = f`).
  - Redis verified bound exclusively to loopback (`bind 127.0.0.1 -::1`).
  - Executed `pg_dump -d country_clash --format=custom` (85 KB) -> restored into clean `country_clash_restore_test` via `pg_restore --clean --if-exists` -> verified `16/16` tables restored cleanly -> dropped temporary test database.

## 2. Vulnerabilities / Hardening Gaps Found & Remediated
1. **Missing Content-Security-Policy & Private API Cache Directives**:
   - *Fix*: Added scoped `Content-Security-Policy`, production `Strict-Transport-Security`, and `Cache-Control: no-store, private` headers on authenticated API routes in `next.config.ts`, plus matching headers and `client_max_body_size 1m` in `deploy/nginx.conf`.

## 3. Infrastructure Security Checklist & External Blockers

| Check | Status | Evidence / Notes |
| --- | --- | --- |
| Critical / High dependency vulnerabilities | PASS | `npm audit`: 0 critical, 0 high, 0 total |
| Exposed credentials in code | PASS | Grep audit clean; `.env` excluded in `.gitignore` |
| Public database / Redis exposure | PASS | PostgreSQL `localhost:5432`, Redis `127.0.0.1:6379` |
| Least-privilege DB role | PASS | `country_clash` (`rolsuper=f`, `rolbypassrls=f`) |
| Database backup & restoration | PASS | `pg_dump` + `pg_restore` verified 16/16 tables |
| Input validation & WebSocket auth | PASS | Zod `.strict()` + `tests/security/security-controls.test.ts` |
| Gameplay manipulation protection | PASS | Server timers, hidden answers, transactional finality |
| HTTP security headers & no-store APIs | PASS | Verified live via production HTTP probe |
| Firewall (`ufw`) | PARTIAL | UFW active (`default deny incoming`), `5432`/`6379` closed; `8080/8081` currently open for host testing (restrict behind Cloudflare Tunnel / Nginx once cut over) |
| SSH key-only hardening | BLOCKED (SAFE) | `/home/ubuntu/.ssh/authorized_keys` is 0 bytes (`PasswordAuthentication yes` left intact intentionally so administrative SSH access is never locked out until an SSH public key is added) |
| Cloudflare WAF / Tunnel / Full (strict) TLS / Origin lockdown | NOT APPLICABLE / BLOCKED | `cloudflared`, `wrangler`, `CLOUDFLARE_API_TOKEN`, Cloudflare Tunnel credentials, and target domain are not present on the VM |

## 4. Residual Risks & Recommended Next Steps (Operator Required)
1. Provision an authorized public key in `/home/ubuntu/.ssh/authorized_keys` before disabling `PasswordAuthentication` or root SSH login.
2. Provide Cloudflare API/Tunnel credentials and target domain to install `cloudflared`, terminate HTTPS/WSS via Cloudflare Tunnel (`http://127.0.0.1:3100` & `http://127.0.0.1:3101`), enable Full (strict) SSL + WAF rules, and close direct inbound `8080`/`8081` UFW rules.
3. Run external container/SAST scanners (`trivy`, `semgrep`, `gitleaks`, OWASP ZAP) in CI once installed or authorized in the pipeline.
