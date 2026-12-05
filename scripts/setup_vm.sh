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
DEBIAN_FRONTEND=noninteractive apt-get install -y docker.io docker-compose-v2 docker-buildx ufw curl cron
systemctl enable --now docker

echo "==> Firewall: allow SSH and HTTP only"
ufw allow OpenSSH
ufw allow 80/tcp
ufw --force enable

# Changing the firewall can disturb Docker's network rules; a restart writes them again.
systemctl restart docker

echo "==> Creating local passwords"
bash scripts/make_env.sh
if [ -n "${SUDO_USER:-}" ]; then
    chown "$SUDO_USER": .env
    usermod -aG docker "$SUDO_USER"
fi

bash scripts/migrate_names.sh

echo "==> Building and starting the containers"
docker compose up -d --build --wait
docker compose ps

echo "==> Daily database backup at 02:00"
cat > /etc/cron.d/quiz-backup <<EOF
0 2 * * * root bash "$PWD/scripts/backup_db.sh" >> /var/log/quiz-backup.log 2>&1
EOF
chmod 644 /etc/cron.d/quiz-backup

address=$(hostname -I | awk '{print $1}')
echo
echo "The portal is ready: http://${address}/"
bash scripts/show_accounts.sh
