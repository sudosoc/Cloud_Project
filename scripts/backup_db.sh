#!/usr/bin/env bash
# Save a compressed copy of the database under backups/.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p backups
file="backups/quiz-$(date +%Y%m%d-%H%M%S).sql.gz"
docker compose exec -T db pg_dump -U quiz quiz | gzip > "$file"
# Keep the seven newest copies.
ls -1t backups/quiz-*.sql.gz | tail -n +8 | xargs -r rm --
echo "Saved $file"
