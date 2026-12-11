#!/usr/bin/env bash
# Build SeatBid, start the built worker against a throwaway local D1 database,
# and run the listing-flow smoke test against it. Needs Node 22.13+ and pnpm deps installed.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${PORT:-8787}"
STATE="$(mktemp -d)"
export WRANGLER_SEND_METRICS=false
# Keep the run offline: skip the Request.cf metadata download.
export CLOUDFLARE_CF_FETCH_ENABLED=false
WRANGLER="node ./node_modules/wrangler/bin/wrangler.js"

if [[ "${SKIP_BUILD:-}" != "1" ]]; then pnpm build; fi

for migration in drizzle/*.sql; do
  $WRANGLER d1 execute site-creator-d1 --local --persist-to "$STATE" \
    --config dist/server/wrangler.json --file "$migration" >/dev/null
done

$WRANGLER dev --config dist/server/wrangler.json --local --persist-to "$STATE" \
  --ip 127.0.0.1 --port "$PORT" --inspector-port 0 \
  --var ADMIN_USER_IDS:smoke-admin >"$STATE/worker.log" 2>&1 &
WORKER=$!
trap 'kill "$WORKER" 2>/dev/null || true; rm -rf "$STATE"' EXIT

for _ in $(seq 60); do
  curl -fs -o /dev/null "http://127.0.0.1:$PORT/home/" && break
  sleep 1
done

if ! BASE_URL="http://127.0.0.1:$PORT" ADMIN_ID=smoke-admin node tests/smoke/listing-flow.mjs; then
  echo "--- worker log ---"; tail -50 "$STATE/worker.log"; exit 1
fi
