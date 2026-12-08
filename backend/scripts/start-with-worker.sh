#!/bin/sh
set -eu

port="${PORT:-3001}"

node dist/index.js &
api_pid=$!

ready=0
i=0
while [ "$i" -lt 40 ]; do
  if node -e "fetch('http://127.0.0.1:' + process.argv[1] + '/api/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))" "$port"; then
    ready=1
    break
  fi
  i=$((i + 1))
  sleep 1
done

if [ "$ready" -ne 1 ]; then
  echo "API did not become healthy"
  kill "$api_pid" 2>/dev/null || true
  exit 1
fi

node dist/worker.js &
worker_pid=$!

trap 'kill "$api_pid" "$worker_pid" 2>/dev/null || true' TERM INT
wait -n
kill "$api_pid" "$worker_pid" 2>/dev/null || true
exit 1
