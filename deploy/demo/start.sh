#!/bin/sh
# Starts the demo: a throwaway PostgreSQL and Redis inside the container, the migrations, a fresh demo
# workspace, then the API (with its queue workers). Everything is lost on restart, on purpose.
set -e

export PGDATA=/tmp/pgdata
# A restart of the same instance can leave the last run's files in /tmp: start clean every time.
rm -rf "$PGDATA"
initdb -D "$PGDATA" -U leadpilot --auth=trust >/dev/null
# Small settings: the free plan has 512 MB for everything.
pg_ctl -D "$PGDATA" -w -l /tmp/postgres.log start \
  -o "-k /tmp -c listen_addresses=127.0.0.1 -p 5432 -c shared_buffers=16MB -c max_connections=20" >/dev/null
createdb -h 127.0.0.1 -U leadpilot leadpilot
redis-server --dir /tmp --bind 127.0.0.1 --port 6379 --save "" --appendonly no --daemonize yes >/dev/null

export DATABASE_URL="postgresql://leadpilot@127.0.0.1:5432/leadpilot?connection_limit=5"
export REDIS_URL=redis://127.0.0.1:6379
# The host gives the port in PORT (Render: 10000).
export API_PORT="${PORT:-10000}"
# Secrets made at start unless the host sets them: the data is thrown away on restart anyway.
random() { node -e "process.stdout.write(require('crypto').randomBytes($1).toString('base64'))"; }
export JWT_ACCESS_SECRET="${JWT_ACCESS_SECRET:-$(random 48)}"
export ENCRYPTION_KEY="${ENCRYPTION_KEY:-$(random 32)}"

cd /repo/apps/api
./node_modules/.bin/prisma migrate deploy
node dist-seed/seed/run-seed.js
exec node dist/main
