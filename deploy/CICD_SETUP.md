# SCOT Campus ERP — End-to-End CI/CD Pipeline Guide

## Pipeline Overview

```text
Push / PR (Disitha or main)
  └─► CI (.github/workflows/ci.yml) + CodeQL (.github/workflows/codeql.yml)
        ├─ Secrets check + Gitleaks
        ├─ Backend: Prisma validate/generate + Jest (97 tests) + Nest build + npm audit
        ├─ Frontend: tsc --noEmit + Unit tests + Next.js build + npm audit
        ├─ Production SPDX license check
        ├─ Docker builds (GHA cached) + Trivy HIGH/CRITICAL CVE scans
        └─ CI Gate ("All Checks Passed")
              │
              ▼  (only on push to main when CI succeeds)
        CD (.github/workflows/deploy.yml)
          ├─ Resolve release commit SHA (or manual rollback_sha)
          ├─ Build & push GHCR images (:<sha> + :latest) with Buildx GHA cache
          └─ Deploy to Linux VM via deploy/deploy-vm.sh
                ├─ Backup current images.env → images.prev.env
                ├─ Pull new images & run docker compose up -d --remove-orphans
                ├─ Backend entrypoint auto-runs prisma db push --skip-generate
                ├─ Verify container health + live /api/health (DB up) & frontend /
                ├─ Automatic rollback to images.prev.env if health check fails
                └─ Prune unused Docker images older than 72h
```

## Required GitHub Repository Configuration

Configure these in **GitHub Repository → Settings → Secrets and variables → Actions**:

### Repository Variables (`vars`)
| Name | Required | Example |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | **Yes** | `http://35.244.59.111/api` (or `https://erp.scot.lk/api`) |
| `PRODUCTION_URL` | Optional | `http://35.244.59.111` (shown on the GitHub `production` environment link) |
| `ATTENDANCE_DB_NAME` | Optional | `biosecurity-boot` (biometric attendance DB on the same Cloud SQL server) |
| `ASSETS_DB_NAME` | Optional | `scot-assets` (migrated AssetFlow DB on the same Cloud SQL server) |
| `LIBRARY_DB_NAME` | Optional | `scot-library` (campus Library catalog & loans DB on the same Cloud SQL server) |
| `CORS_ORIGINS` | Optional | `http://35.244.59.111` |
| `SITE_ADDRESS` | Optional | `:80` (or domain name for automatic HTTPS via Caddy) |

### Repository Secrets (`secrets`)
| Name | Required | Description |
| --- | --- | --- |
| `VM_HOST` | **Yes** | Public IP or hostname of the Linux VM (e.g. `35.244.59.111`) |
| `VM_USER` | **Yes** | SSH user on the VM with Docker access (e.g. `ubuntu` or `deploy`) |
| `VM_SSH_KEY` | **Yes** | Private SSH key matching `~/.ssh/authorized_keys` on the VM |
| `DATABASE_URL` | Optional | Encrypted Cloud SQL URL (`sslmode=require`, special characters URL-encoded). Used to bootstrap `/opt/scot-ums/.env.production` automatically if missing on a fresh VM (existing `.env.production` on the VM is never overwritten). |
| `VM_SSH_PORT` | Optional | SSH port (defaults to `22`) |
| `VM_PATH` | Optional | Deployment folder on the VM (defaults to `/opt/scot-ums`) |
| `INTERNAL_API_SECRET` | Optional | Shared secret passed to backend & frontend build arg if enabled |

> Note: `GITHUB_TOKEN` is automatically provided by GitHub Actions with `packages: write` in the publish job and `packages: read` in the deploy job to push/pull images on `ghcr.io`.

## One-Time Linux VM Bootstrap

1. Install Docker Engine + Docker Compose plugin on the VM and add `$VM_USER` to the `docker` group.
2. Create the deployment directory and production environment file:
   ```bash
   sudo mkdir -p /opt/scot-ums/deploy
   sudo chown -R "$USER:$USER" /opt/scot-ums
   cp env.production.example /opt/scot-ums/.env.production
   chmod 600 /opt/scot-ums/.env.production
   ```
3. Fill in `/opt/scot-ums/.env.production` with the Google Cloud SQL `DATABASE_URL` (`sslmode=require`), `CORS_ORIGINS`, `SITE_ADDRESS`, and `NEXT_PUBLIC_API_URL`.

## Branch Protection (Recommended)

In **GitHub → Settings → Branches → Branch protection rules (`main`)**:
- Enable **Require status checks to pass before merging**.
- Select **`All Checks Passed`** (from `CI`) and **`Analyze`** (from `CodeQL`).

## Manual Deploy & One-Click Rollback

Open **GitHub → Actions → CD (Deploy to Production) → Run workflow**:
- **Normal manual deploy**: leave `rollback_sha` blank and click **Run workflow**.
- **Instant rollback (~20s, no rebuild)**: paste any previous published commit SHA into `rollback_sha` and click **Run workflow**. CD skips the Docker build and deploys those existing GHCR images directly with full health verification.
