#!/usr/bin/env bash
# Create .env with random passwords. An existing file is never overwritten.
set -euo pipefail
cd "$(dirname "$0")/.."

if [ -f .env ]; then
    echo ".env already exists, keeping it."
    exit 0
fi

random() { head -c 64 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | cut -c "1-$1"; }

umask 077
cat > .env <<EOF
DB_PASSWORD=$(random 24)
SECRET_KEY=$(random 48)
ADMIN_PASSWORD=$(random 14)
SEED_DEMO=true
DEMO_PASSWORD=$(random 12)
WEB_PORT=${WEB_PORT:-80}
EOF
echo "Created .env. Read the sign-in passwords with: grep -E 'ADMIN|DEMO_PASSWORD' .env"
