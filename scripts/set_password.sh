#!/usr/bin/env bash
# Give the built-in accounts one password of your choice, for demonstrations.
# The password is typed here and stored only on this machine.
set -euo pipefail
cd "$(dirname "$0")/.."

read -rsp "New password for the built-in accounts: " first; echo
read -rsp "Type it again: " second; echo
[ "$first" = "$second" ] || { echo "The two entries differ." >&2; exit 1; }
[[ "$first" =~ ^[A-Za-z0-9._-]{6,64}$ ]] || { echo "Use 6 to 64 letters, digits, dot, dash or underscore." >&2; exit 1; }

export NEW_PASSWORD="$first"
docker compose exec -T -e NEW_PASSWORD backend python -m app.set_password

# Keep .env in step, so the other scripts and the Docker manager use the same value.
temp=$(mktemp)
awk 'BEGIN { split("ADMIN_PASSWORD DEMO_PASSWORD MANAGER_PASSWORD", names, " ") }
     { for (i in names) if (index($0, names[i] "=") == 1) { print names[i] "=" ENVIRON["NEW_PASSWORD"]; seen[names[i]] = 1; next } print }
     END { for (i in names) if (!(names[i] in seen)) print names[i] "=" ENVIRON["NEW_PASSWORD"] }' .env > "$temp"
cat "$temp" > .env
rm -f "$temp"

if [ -n "$(docker ps -q --filter label=com.docker.compose.project=exam-manager)" ]; then
    bash scripts/manager.sh
fi
echo "Done."
