#!/usr/bin/env bash
# Lokal kompyuterdan serverga deploy: ./deploy/deploy.sh backend | frontend | all
# Kod rsync bilan ~/portfolio/src ga ko'chiriladi, Docker image qayta quriladi, konteyner yangisi bilan almashadi.
# Migratsiya: backend'dan keyin alohida (oldin baza zaxirasi!):
#   ssh coder@SERVER 'cd ~/portfolio && docker run --rm --network host --user 1001:1001 \
#       --env-file backend.env portfolio-api:latest alembic upgrade head'
set -euo pipefail

SERVER="${SERVER:-coder@169.58.64.85}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
# Docker loglari cheksiz o'smasin: har konteynerda ko'pi bilan 3 x 10 MB
LOGS="--log-opt max-size=10m --log-opt max-file=3"

backend() {
  rsync -az --delete --exclude .venv --exclude __pycache__ --exclude '*.pyc' --exclude portfolio.db \
    --exclude 'portfolio.db-*' --exclude media --exclude '.env*' --exclude .pytest_cache --exclude .ruff_cache \
    "$ROOT/backend/" "$SERVER:portfolio/src/backend/"
  ssh "$SERVER" "cd ~/portfolio && docker build -q -t portfolio-api:latest src/backend \
    && docker rm -f portfolio-api >/dev/null \
    && docker run -d --name portfolio-api --restart unless-stopped --network host --user 1001:1001 $LOGS \
       --env-file backend.env -v \$HOME/portfolio/data/media:/app/media portfolio-api:latest >/dev/null \
    && sleep 4 && docker ps --filter name=portfolio-api --format '{{.Names}} {{.Status}}'"
}

frontend() {
  rsync -az --delete --exclude node_modules --exclude .next --exclude '*.tsbuildinfo' --exclude '.env*' \
    "$ROOT/frontend/" "$SERVER:portfolio/src/frontend/"
  ssh "$SERVER" "cd ~/portfolio && docker build -q -t portfolio-web:latest \
       --build-arg BACKEND_INTERNAL_URL=http://127.0.0.1:8100 src/frontend \
    && docker rm -f portfolio-web >/dev/null \
    && docker run -d --name portfolio-web --restart unless-stopped --network host $LOGS portfolio-web:latest >/dev/null \
    && sleep 4 && docker ps --filter name=portfolio-web --format '{{.Names}} {{.Status}}'"
}

case "${1:-}" in
  backend) backend ;;
  frontend) frontend ;;
  all) backend && frontend ;;
  *) echo "Ishlatish: $0 backend | frontend | all" >&2; exit 1 ;;
esac
