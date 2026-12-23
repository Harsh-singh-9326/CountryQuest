# Production Infrastructure Architecture — Country Quest

## System Topology (Cloudflare + Origin VM)

```
Browser / Search Crawlers
  │
  ▼ HTTPS / WSS (443)
Cloudflare Edge (DNS, CDN, Full Strict TLS, WAF, Bot / Rate Limiting)
  │
  ▼ Cloudflare Tunnel (`cloudflared`) OR TLS Nginx Reverse Proxy (`deploy/nginx.conf`)
Origin VM (Ubuntu 26.04.1 LTS, 5.2 GiB RAM, 97 GiB disk)
  ├── Web App: Next.js App Router (:3100 bound to 127.0.0.1 in origin-protected mode)
  ├── Game Server: Node.js + Socket.IO (:3101 bound to 127.0.0.1, WSS upgrades on /socket.io/)
  ├── Database: PostgreSQL 18 (`127.0.0.1:5432`, `ssl=on`, `listen_addresses=localhost`, 16 tables)
  └── Cache / Pub-Sub: Redis (`127.0.0.1:6379`, loopback-bound)
```

## VM Inventory Observed on Host
- **OS**: Ubuntu 26.04.1 LTS (`Linux 7.0.0-48-generic x86_64`)
- **Compute / Disk**: 5.2 GiB RAM, 3.8 GiB Swap, 97 GiB root filesystem (50 GiB free, 47% used)
- **PostgreSQL 18**: Active on `127.0.0.1:5432`, `ssl=on`, `max_connections=100`, database `country_clash`, role `country_clash` (`rolsuper=f`, `rolbypassrls=f`), 16 schema tables initialized.
- **Redis**: Active on `127.0.0.1:6379`, responds `PONG`, `bind 127.0.0.1 -::1`.
- **Nginx & Firewall**: Nginx active; UFW active (`default: deny incoming`, `22/tcp`, `5443/tcp`, `8080/tcp`, `8081/tcp` allowed; `80/tcp` denied; `5432` & `6379` not exposed publicly).
- **Time Sync & Updates**: `chrony.service` and `unattended-upgrades.service` active.
- **Co-hosted VM Services (Untouched)**: `agenthunt-backend.service`, `agenthunt-frontend.service`, `agenthunt-worker.service` on `:80`, `:3000`, `:5443`, `:8000` remain isolated.

## Backup & Disaster Recovery
- Daily logical dumps via `pg_dump -d country_clash --format=custom --file=backup_YYYYMMDD.dump`.
- Recovery verified by restoring into clean database `country_clash_restore_test` (`pg_restore --clean --if-exists`), confirming all 16 tables restored cleanly before dropping temporary test DB.

## Deployment & Rollback Commands
```bash
# Build & verify before starting production services
npm run lint && npm run typecheck && npm run build && npm test

# Rollback to prior commit
git checkout <previous-commit>
npm ci && npm run build
```

## Estimated Monthly Cost (Self-Hosted VM + Free Cloudflare Tier)
- **VM Compute + Storage**: Existing Ubuntu VPS (no extra instance added).
- **Cloudflare Free Plan** (DNS, CDN, DDoS, Universal SSL, Tunnel, Web Analytics): **$0/month**.
- **PostgreSQL / Redis on VM**: **$0/month**.
