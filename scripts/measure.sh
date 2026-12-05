#!/usr/bin/env bash
# Measurements for the comparison table.
set -euo pipefail
cd "$(dirname "$0")/.."

echo "== Start time (stopped to healthy), 3 runs"
for run in 1 2 3; do
    docker compose stop > /dev/null 2>&1
    begin=$(date +%s%3N)
    docker compose up -d --wait > /dev/null 2>&1
    echo "run $run: $(( $(date +%s%3N) - begin )) ms"
done

echo "== Recovery after the backend process stops"
begin=$(date +%s%3N)
docker compose exec -T backend sh -c 'kill 1' || true
sleep 1
until docker compose exec -T frontend wget -qO /dev/null http://backend:8000/api/health 2>/dev/null; do sleep 0.5; done
echo "answering again after $(( $(date +%s%3N) - begin )) ms"

echo "== Four copies of the backend"
begin=$(date +%s%3N)
docker compose up -d --wait --scale backend=4 > /dev/null 2>&1
echo "ready after $(( $(date +%s%3N) - begin )) ms with one command:"
echo "  docker compose up -d --scale backend=4"
docker compose ps backend --format '{{.Name}}  {{.Status}}'
docker compose up -d --wait --scale backend=1 > /dev/null 2>&1

echo "== Disk"
docker images --format '{{.Repository}}:{{.Tag}}  {{.Size}}' | grep -E 'quiz-|postgres'
df -h /

echo "== Idle memory"
sleep 15
docker stats --no-stream --format '{{.Name}}  {{.MemUsage}}'
if command -v free > /dev/null; then free -h; fi
