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

exec node dist/src/main.js
