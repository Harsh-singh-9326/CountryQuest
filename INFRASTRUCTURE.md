# Production Infrastructure Architecture — Country Quest

**Live Production URL**: `https://country-quest.harshs9326.workers.dev`

## System Topology (Cloudflare Workers Edge + VM Origin)

```
Browser / Search Crawlers
  │
  ▼ HTTPS / WSS (443, Cloudflare TLS 1.3)
Cloudflare Worker (`country-quest.harshs9326.workers.dev`)
  ├── Static Assets (`env.ASSETS`, 239 files from `./public`: `/flags/*`, `/art/*`, `/avatars/*`, `/emotes/*`, `/geo/*`)
  └── Proxy & WebSocket Relay (`cloudflare/worker.ts` injecting `X-Origin-Secret` -> `http://103-135-121-152.sslip.io:3180`)
        │
        ▼ Nginx Reverse Proxy Gateway (`:3180`, UFW allowlisted strictly to Cloudflare IPv4/IPv6 CIDRs + `X-Origin-Secret`)
Origin VM (Ubuntu 26.04.1 LTS, 5.2 GiB RAM, 97 GiB disk)
  ├── Web App (`country-clash-web.service`): Next.js App Router on `127.0.0.1:3100`
  ├── Game Server (`country-clash-game.service`): Node.js + Socket.IO on `127.0.0.1:3101`
  ├── Database: PostgreSQL 18 (`127.0.0.1:5432`, `ssl=on`, database `country_quest_prod`, least-privilege role `country_quest_app`)
  └── Cache / Pub-Sub: Redis (`127.0.0.1:6379`, `bind 127.0.0.1 -::1`)
```

## Architecture & Upstream Constraint Notes
- **Existing Cloudflare Resources Untouched**: Existing Worker `"tilebound"` and DNS zone `"opendeskapp.in"` were left unmodified.
- **Why Worker -> Cloudflare-allowlisted Nginx `:3180` was chosen over `cloudflared` Tunnel**: Upstream ISP/network firewall on this host blocks outbound TCP/UDP port `7844` (`region1.v2.argotunnel.com` / `region2.v2.argotunnel.com`), preventing `cloudflared` tunnels from connecting. Nginx on `:3180` is locked down in UFW exclusively to Cloudflare's published IPv4 & IPv6 CIDRs and rejects any request lacking the 256-bit `ORIGIN_SECRET` secret (`403 Forbidden`), while browser traffic uses HTTPS/WSS (`443`) on `https://country-quest.harshs9326.workers.dev`.
- **Cloudflare Bindings & Environment Variables** (`wrangler.jsonc`):
  - `env.ASSETS`: `./public` (239 static files)
  - `env.COUNTRY_QUEST_KV`: KV namespace `f0c9eb1fa9854b89b5e40153f0e42e0d`
  - `env.ORIGIN_URL` (var): `http://103-135-121-152.sslip.io:3180`
  - `env.ORIGIN_SECRET` (Cloudflare Worker Secret): matched against `/etc/country-clash/nginx-origin-secret.conf`
- **VM Runtime Config** (`/etc/country-clash/env`, `chmod 640`, outside Git): `NEXT_PUBLIC_APP_URL` and `NEXT_PUBLIC_GAME_SERVER_URL` set to `https://country-quest.harshs9326.workers.dev`, `SESSION_SECRET` & `DATABASE_URL` generated with 256-bit/192-bit random secrets.

## Automated Backups & Recovery
- Automated daily backup cron `/etc/cron.d/country-clash-backup` (`03:15 UTC`) executes `/usr/local/bin/country-clash-backup.sh` -> `/var/backups/country-clash/country_quest_*.dump` (14-day retention; tested immediately producing `135K` dump; `pg_dump` -> `pg_restore` verified cleanly across 16 tables).
- Systemd services (`country-clash-game.service`, `country-clash-web.service`) auto-restart on failure (`RestartSec=3`) and start automatically on boot.

## Rollback Procedure
```bash
git checkout <previous-commit>
set -a && source /etc/country-clash/env && set +a
npm ci && npm run build
sudo systemctl restart country-clash-game country-clash-web
npx wrangler deploy
```

## Estimated Monthly Cost
- Cloudflare Workers Free Tier + KV + Static Assets + Ubuntu VM (existing host): **$0 additional monthly cost**.
