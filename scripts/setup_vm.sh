#!/usr/bin/env bash
# Stage 1: prepare a fresh Ubuntu Server VM and start the portal.
set -euo pipefail
cd "$(dirname "$0")/.."

if [ "$(id -u)" -ne 0 ]; then
    echo "Run with: sudo bash scripts/setup_vm.sh" >&2
    exit 1
fi

echo "==> Installing Docker and the firewall"
apt-get update
DEBIAN_FRONTEND=noninteractive apt-get install -y docker.io docker-compose-v2 docker-buildx ufw curl
systemctl enable --now docker

echo "==> Firewall: allow SSH and HTTP only"
ufw allow OpenSSH
ufw allow 80/tcp
ufw --force enable

echo "==> Creating local passwords"
bash scripts/make_env.sh
if [ -n "${SUDO_USER:-}" ]; then
    chown "$SUDO_USER": .env
    usermod -aG docker "$SUDO_USER"
fi

echo "==> Building and starting the containers"
docker compose up -d --build --wait
docker compose ps

address=$(hostname -I | awk '{print $1}')
echo
echo "The portal is ready: http://${address}/"
echo "Sign-in passwords: grep -E 'ADMIN|DEMO_PASSWORD' .env"
