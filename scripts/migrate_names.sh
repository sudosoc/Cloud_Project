#!/usr/bin/env bash
# Move an installation made under the old name (quiz-portal) to exam-portal, keeping the data.
set -euo pipefail
cd "$(dirname "$0")/.."
old=quiz-portal_db_data
new=exam-portal_db_data

docker volume inspect "$old" > /dev/null 2>&1 || exit 0
if docker volume inspect "$new" > /dev/null 2>&1; then exit 0; fi

echo "==> Moving the data from the old name to exam-portal"
ids=$(docker ps -aq --filter label=com.docker.compose.project=quiz-portal)
if [ -n "$ids" ]; then docker rm -f $ids > /dev/null; fi
docker network rm quiz-portal_frontnet quiz-portal_backnet > /dev/null 2>&1 || true

docker volume create --label com.docker.compose.project=exam-portal \
    --label com.docker.compose.volume=db_data "$new" > /dev/null
# The old volume is only read, and is left in place as a safety copy.
if ! MSYS_NO_PATHCONV=1 docker run --rm -v "$old":/from:ro -v "$new":/to postgres:18 \
        sh -c 'cp -a /from/. /to/'; then
    docker volume rm "$new" > /dev/null
    echo "Copy failed; nothing was changed in $old." >&2
    exit 1
fi
echo "Done. The old volume $old is still there."
