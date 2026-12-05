#!/usr/bin/env bash
# Quick check that the three containers work together.
set -euo pipefail
cd "$(dirname "$0")/.."
base=${1:-http://localhost}
password=$(grep '^DEMO_PASSWORD=' .env | cut -d= -f2)
jar=$(mktemp)
trap 'rm -f "$jar"' EXIT

check() { if "${@:2}" > /dev/null; then echo "PASS  $1"; else echo "FAIL  $1"; exit 1; fi; }

check "interface loads" curl -fsS "$base/"
check "API reaches the database" curl -fsS "$base/api/health"
check "student signs in" curl -fsS -c "$jar" -H 'Content-Type: application/json' \
    -d "{\"username\":\"student1\",\"password\":\"$password\"}" "$base/api/auth/login"
check "student sees quizzes" curl -fsS -b "$jar" "$base/api/student/quizzes"
code=$(curl -s -o /dev/null -w '%{http_code}' -b "$jar" "$base/api/admin/users")
check "student cannot open admin pages" test "$code" = 403
