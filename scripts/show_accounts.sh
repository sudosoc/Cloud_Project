#!/usr/bin/env bash
# Show the sign-in details created on this machine.
set -euo pipefail
cd "$(dirname "$0")/.."
value() { grep "^$1=" .env | cut -d= -f2; }

if [ ! -f .env ]; then
    echo "No .env yet. Run: sudo bash scripts/setup_vm.sh" >&2
    exit 1
fi
printf '%-34s %s\n' "USERNAME" "PASSWORD"
printf '%-34s %s\n' "admin" "$(value ADMIN_PASSWORD)"
if [ "$(value SEED_DEMO)" = "true" ]; then
    printf '%-34s %s\n' "dr.nour, dr.karim" "$(value DEMO_PASSWORD)"
    printf '%-34s %s\n' "student1 ... student6" "$(value DEMO_PASSWORD)"
fi
if grep -q '^MANAGER_PASSWORD=' .env; then
    printf '%-34s %s
' "Docker manager (port 9000)" "$(value MANAGER_PASSWORD)"
fi
echo
echo "A password changed inside the portal is not updated here."
