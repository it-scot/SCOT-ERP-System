#!/usr/bin/env bash
set -euo pipefail

DEST="${1:?Usage: deploy-vm.sh <deploy_dir> <ghcr_user>}"
GHCR_USER="${2:?Usage: deploy-vm.sh <deploy_dir> <ghcr_user>}"
COMPOSE_FILE="docker-compose.prod.yml"
HEALTH_TIMEOUT_SECONDS=180

cd "$DEST"

if [ ! -f ".env.production" ]; then
  echo "ERROR: Missing $DEST/.env.production. Create it from env.production.example before deploying." >&2
  exit 1
fi

if [ ! -f "images.next.env" ]; then
  echo "ERROR: Missing $DEST/images.next.env." >&2
  exit 1
fi

# Read GHCR token from stdin and always log out on exit
GHCR_TOKEN="$(cat)"
cleanup() {
  docker logout ghcr.io >/dev/null 2>&1 || true
  rm -f images.next.env
}
trap cleanup EXIT

printf '%s' "$GHCR_TOKEN" | docker login ghcr.io -u "$GHCR_USER" --password-stdin >/dev/null

compose() {
  docker compose --env-file .env.production --env-file images.env -f "$COMPOSE_FILE" "$@"
}

wait_for_healthy() {
  local deadline=$(( $(date +%s) + HEALTH_TIMEOUT_SECONDS ))
  echo "Waiting up to ${HEALTH_TIMEOUT_SECONDS}s for backend & frontend containers to report healthy..."

  while [ "$(date +%s)" -lt "$deadline" ]; do
    local backend_cid frontend_cid proxy_cid backend_health frontend_health proxy_state
    backend_cid="$(compose ps -q backend || true)"
    frontend_cid="$(compose ps -q frontend || true)"
    proxy_cid="$(compose ps -q proxy || true)"

    backend_health="starting"
    frontend_health="starting"
    proxy_state="starting"
    if [ -n "$backend_cid" ]; then
      backend_health="$(docker inspect --format='{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$backend_cid" 2>/dev/null || echo 'missing')"
    fi
    if [ -n "$frontend_cid" ]; then
      frontend_health="$(docker inspect --format='{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$frontend_cid" 2>/dev/null || echo 'missing')"
    fi
    if [ -n "$proxy_cid" ]; then
      proxy_state="$(docker inspect --format='{{.State.Status}}' "$proxy_cid" 2>/dev/null || echo 'missing')"
    fi

    echo "  backend=${backend_health} frontend=${frontend_health} proxy=${proxy_state}"

    if [ "$backend_health" = "healthy" ] && [ "$frontend_health" = "healthy" ] && [ "$proxy_state" = "running" ]; then
      # Probe live API health (including Cloud SQL connectivity) inside the backend container
      if compose exec -T backend node -e "fetch('http://127.0.0.1:3001/api/health').then(async r => { const body = await r.json(); if (!r.ok || body.status !== 'ok' || body.database !== 'up') process.exit(1); console.log('API health OK:', JSON.stringify(body)); }).catch(() => process.exit(1))"; then
        # Probe live frontend root inside the frontend container
        if compose exec -T frontend node -e "fetch('http://127.0.0.1:3000/').then(r => { if (!r.ok) process.exit(1); console.log('Frontend health OK:', r.status); }).catch(() => process.exit(1))"; then
          return 0
        fi
      fi
    fi

    if [ "$backend_health" = "unhealthy" ] || [ "$backend_health" = "exited" ] || [ "$frontend_health" = "unhealthy" ] || [ "$frontend_health" = "exited" ]; then
      echo "Container entered failed state (backend=${backend_health}, frontend=${frontend_health})." >&2
      return 1
    fi

    sleep 4
  done

  echo "Timed out waiting for services to become healthy after ${HEALTH_TIMEOUT_SECONDS}s." >&2
  return 1
}

rollback() {
  echo "::error::Deployment health check failed. Dumping recent container logs..." >&2
  compose logs --tail=60 backend frontend || true

  if [ -f "images.prev.env" ]; then
    echo "Rolling back to previous working release from images.prev.env..." >&2
    sed 's/^PULL_POLICY=.*/PULL_POLICY=missing/' images.prev.env > images.env
    compose up -d --remove-orphans || true
    if wait_for_healthy; then
      echo "Automatic rollback succeeded — previous production release is healthy." >&2
    else
      echo "::error::Rollback also failed to pass health checks. Manual VM inspection required." >&2
    fi
  else
    echo "No previous images.prev.env found for automatic rollback." >&2
  fi
  exit 1
}

# Preserve previous working images.env before swapping
if [ -f "images.env" ]; then
  cp images.env images.prev.env
fi
cp images.next.env images.env

echo "Pulling release images..."
if ! compose pull; then
  echo "ERROR: Failed to pull release images." >&2
  rollback
fi

echo "Starting updated stack..."
if ! compose up -d --remove-orphans; then
  echo "ERROR: docker compose up failed." >&2
  rollback
fi

if ! wait_for_healthy; then
  rollback
fi

echo "Deployment verified healthy. Pruning images older than 72h..."
docker image prune -f --filter "until=72h" >/dev/null 2>&1 || true
echo "Production deployment complete."
