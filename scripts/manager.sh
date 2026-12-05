#!/usr/bin/env bash
# Start (or update) the Docker manager on port 9000.
set -euo pipefail
cd "$(dirname "$0")/.."
[ -f .env ] || { echo "Run scripts/setup_vm.sh first." >&2; exit 1; }

if ! grep -q '^MANAGER_PASSWORD=' .env; then
    echo "MANAGER_PASSWORD=$(head -c 64 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | cut -c 1-14)" >> .env
fi
docker compose --env-file .env -f manager/compose.yaml up -d --build --wait
address=$(hostname -I 2>/dev/null | awk '{print $1}' || true)
echo "Docker manager: http://${address:-localhost}:9000/"
echo "Password: sudo bash scripts/show_accounts.sh"
