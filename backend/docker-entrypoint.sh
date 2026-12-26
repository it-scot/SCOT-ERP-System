#!/bin/sh
set -eu

attempts=0
until ./node_modules/.bin/prisma db push --skip-generate; do
  attempts=$((attempts + 1))
  if [ "$attempts" -ge 10 ]; then
    echo "Database schema push failed"
    exit 1
  fi
  echo "Database is not ready (attempt ${attempts}). Retrying..."
  sleep 3
done

# Re-apply native PostgreSQL sequences, partial unique indexes, and CHECK constraints
# (prisma db push does not track partial unique indexes or sequences natively).
if [ -f /app/scripts/harden-databases.mjs ]; then
  node /app/scripts/harden-databases.mjs || echo "Warning: harden-databases.mjs exited non-zero; continuing boot"
fi

exec node dist/src/main.js
