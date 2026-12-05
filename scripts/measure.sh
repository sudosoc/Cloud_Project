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

echo "== Disk"
docker images --format '{{.Repository}}:{{.Tag}}  {{.Size}}' | grep -E 'quiz-|postgres'
df -h /

echo "== Idle memory"
sleep 15
docker stats --no-stream --format '{{.Name}}  {{.MemUsage}}'
free -h
