# Deployment Guide

## Pre-flight checklist

Before deploying to any environment, confirm:

- [ ] PostgreSQL 16+ is provisioned and accessible
- [ ] Redis 7+ is provisioned (optional but strongly recommended)
- [ ] Supabase project exists with Auth enabled
- [ ] All required environment variables are set (see below)
- [ ] `NODE_ENV=production` is set
- [ ] `JWT_TEST_SECRET` is **NOT** set (the app will refuse to start if it is)
- [ ] Migrations are up to date (`prisma migrate deploy`)

---

## Environment variables reference

### Required

| Variable | Description |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string (pooler URL for Supabase) |
| `DIRECT_URL` | Direct PostgreSQL connection (bypasses pooler — used by Prisma migrations) |
| `SUPABASE_URL` | Your Supabase project URL, e.g. `https://xxxx.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key (admin operations) |
| `ALLOWED_ORIGINS` | Comma-separated CORS origins, e.g. `https://app.yourdomain.com` |

### Optional

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3000` | Backend listening port |
| `REDIS_URL` | (none) | Redis connection string. App degrades gracefully without it |
| `SMTP_HOST` | (none) | SMTP server hostname. Email features disabled if unset |
| `SMTP_PORT` | `587` | SMTP port |
| `SMTP_USER` | (none) | SMTP username / API key |
| `SMTP_PASS` | (none) | SMTP password |
| `SMTP_FROM` | `Restaurant OS <no-reply@…>` | Sender address |
| `ANTHROPIC_API_KEY` | (none) | Claude API key for AI report narratives |
| `GEMINI_API_KEY` | (none) | Gemini API key (used if Claude key is absent) |

---

## Deployment with Docker Compose (recommended)

### 1. Provision a VPS

Any Ubuntu 22.04+ VPS with at least **2 GB RAM, 2 vCPU, 40 GB SSD** works.

```bash
# Install Docker
curl -fsSL https://get.docker.com | sh

# Add your user to the docker group
sudo usermod -aG docker $USER
```

### 2. Clone and configure

```bash
git clone https://github.com/your-org/restaurant-os /opt/restaurant-os
cd /opt/restaurant-os

# Create the staging env file
cp .env.staging.example .env.staging
nano .env.staging   # fill in your values
```

### 3. Edit the Caddyfile

Replace `yourdomain.com` in `Caddyfile` with your actual domain.

Make sure your domain's DNS A record points to the VPS IP before starting Caddy (otherwise Let's Encrypt cert issuance will fail).

### 4. Build or pull images

**Option A — build locally on the VPS:**
```bash
docker compose -f docker-compose.staging.yml build
```

**Option B — pull from a registry (recommended for CI/CD):**
```bash
# In .env.staging, set:
# BACKEND_IMAGE=ghcr.io/your-org/restaurant-os-backend:v1.2.3
# WEB_IMAGE=ghcr.io/your-org/restaurant-os-web:v1.2.3
docker compose -f docker-compose.staging.yml pull
```

### 5. Run database migrations

Migrations must be applied **before** starting the backend:

```bash
docker compose -f docker-compose.staging.yml run --rm backend \
  sh -c "npx prisma migrate deploy"
```

### 6. Start everything

```bash
docker compose -f docker-compose.staging.yml up -d
```

### 7. Seed demo data (optional)

```bash
docker compose -f docker-compose.staging.yml run --rm backend \
  sh -c "npx tsx prisma/seed.ts"
```

### 8. Verify

```bash
# Health check
curl https://yourdomain.com/health

# Check logs
docker compose -f docker-compose.staging.yml logs -f backend
```

---

## Startup order and dependencies

The Docker Compose file enforces this startup order:

```
postgres ──healthcheck──► redis ──healthcheck──► backend ──healthcheck──► web
```

The backend waits for both Postgres and Redis to be healthy before starting. The web container waits for the backend health endpoint to return 200.

**Important**: The backend startup also checks for unapplied migrations (in `NODE_ENV=production`). If any are found, it logs the migration names and exits with code 1 rather than silently starting with a mismatched schema.

---

## Zero-downtime updates

1. Build and push new images to your registry.
2. Pull the new images on the server.
3. Run migrations (safe — Prisma migrations are additive by convention).
4. Restart the backend: `docker compose -f docker-compose.staging.yml up -d backend`
5. Docker Compose restarts only the changed service; Caddy continues proxying.

For true zero-downtime with multiple backend instances, put a load balancer (Caddy upstream, Nginx, or Traefik) in front and rolling-restart one instance at a time.

---

## Monitoring

The `/health` endpoint returns:

```json
{
  "status": "healthy",
  "checks": {
    "database": "ok",
    "redis": "ok"
  },
  "timestamp": "2026-05-09T12:00:00.000Z"
}
```

- `200` — database ok (Redis optional).
- `503` — database unreachable (the app is degraded and should be restarted or investigated).

Recommended: set up an uptime monitor (Better Uptime, UptimeRobot, or Grafana) to poll `/health` every 30 seconds.

---

## Backup strategy

**Database** (PostgreSQL):
```bash
# Daily backup — run via cron on the VPS
docker compose -f docker-compose.staging.yml exec postgres \
  pg_dump -U postgres restaurant | gzip > /backups/restaurant-$(date +%F).sql.gz
```

**Redis**: Redis is used for ephemeral cache and pub/sub only. It does not need to be backed up — a restart simply means cache misses for the first few minutes.

---

## Rollback procedure

1. Stop the backend: `docker compose -f docker-compose.staging.yml stop backend`
2. Restore database if migration was destructive: `psql < /backups/restaurant-YYYY-MM-DD.sql.gz`
3. Pull previous image tag: update `BACKEND_IMAGE` in `.env.staging`
4. Start: `docker compose -f docker-compose.staging.yml up -d backend`

---

## Troubleshooting

| Symptom | Likely cause | Resolution |
|---|---|---|
| `FATAL: JWT_TEST_SECRET must not be set in NODE_ENV=production` | Leftover test secret in env | Remove `JWT_TEST_SECRET` from production env |
| `Unapplied or failed migrations detected` | New code deployed before migration ran | Run `prisma migrate deploy` then restart |
| Health endpoint returns `503` | Database unreachable | Check `DATABASE_URL`, confirm Postgres is healthy |
| Socket.io clients not syncing across instances | Redis adapter not connected | Check `REDIS_URL`, confirm Redis is healthy |
| `Authentication required` on socket connect | Frontend sending expired token | Check Supabase session refresh is working |
