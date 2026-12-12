#!/usr/bin/env bash
# Builds shared/docker/static-site.Dockerfile with a fixture site and BASE_PATH=/demo/, runs it and checks the
# behaviour (ADR-012). Needs Docker and curl. The fixture is created in a temporary folder and is not committed.
set -euo pipefail
export MSYS_NO_PATHCONV=1

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
port="${STATIC_DOCKER_TEST_PORT:-${TEAM_PORT_BASE:-18080}}"
suffix="$$"
image="shared-static-site-test:$suffix"
name="shared-static-site-test-$suffix"
work="$(mktemp -d)"
cleanup() { docker rm -f "$name" >/dev/null 2>&1 || true; docker rmi -f "$image" >/dev/null 2>&1 || true; rm -rf "$work"; }
trap cleanup EXIT
host() { (cd "$1" && (pwd -W 2>/dev/null || pwd)); }
fail() { echo "FAIL: $*"; exit 1; }

# Fixture site: its "build" writes dist/index.html and dist/404.html
mkdir -p "$work/site/docker"
cat >"$work/site/package.json" <<'EOF'
{ "name": "fixture", "version": "1.0.0", "private": true, "scripts": { "build:pages": "node build.mjs" } }
EOF
cat >"$work/site/package-lock.json" <<'EOF'
{ "name": "fixture", "version": "1.0.0", "lockfileVersion": 3, "requires": true, "packages": { "": { "name": "fixture", "version": "1.0.0" } } }
EOF
cat >"$work/site/build.mjs" <<'EOF'
import { mkdirSync, writeFileSync } from 'node:fs';
mkdirSync('dist', { recursive: true });
writeFileSync('dist/index.html', '<h1>FIXTURE INDEX</h1>');
writeFileSync('dist/404.html', '<h1>FIXTURE 404</h1>');
EOF
cp "$root/shared/docker/nginx.conf.template" "$work/site/docker/nginx.conf.template"

echo "== build with BASE_PATH=/demo/"
docker build --quiet --file "$(host "$root")/shared/docker/static-site.Dockerfile" \
  --build-arg BUILD_DIR=dist --build-arg BASE_PATH=/demo/ --tag "$image" "$(host "$work/site")" >/dev/null

echo "== run on 127.0.0.1:$port"
docker run -d --name "$name" -p "127.0.0.1:$port:8080" --health-interval 2s --health-start-period 1s "$image" >/dev/null
base="http://127.0.0.1:$port"

for _ in $(seq 1 60); do
  curl -fs -o /dev/null "$base/demo/" 2>/dev/null && break
  sleep 1
done

# Responses are captured in variables (a native curl on Windows cannot write to MSYS temp paths).
# get <url> prints the body, then the HTTP status code on the last line.
get() { curl -s -w '\n%{http_code}' "$1" || true; }
last_line() { printf '%s\n' "$1" | tail -n 1; }

resp="$(get "$base/demo/")"
[ "$(last_line "$resp")" = "200" ] || fail "GET /demo/ returned $(last_line "$resp")"
echo "$resp" | grep -q 'FIXTURE INDEX' || fail "GET /demo/ did not serve index.html"

resp="$(get "$base/demo/unknown/route")"
[ "$(last_line "$resp")" = "404" ] || fail "unknown path returned $(last_line "$resp"), expected 404"
echo "$resp" | grep -q 'FIXTURE 404' || fail "unknown path did not serve /demo/404.html"

server_header="$(curl -sI "$base/demo/" | tr -d '\r' | grep -i '^server:' || true)"
echo "$server_header"
echo "$server_header" | grep -qE 'nginx/[0-9]' && fail "response leaks the nginx version: $server_header"

uid="$(docker exec "$name" id -u)"
[ "$uid" != "0" ] || fail "container runs as root"
echo "runs as uid $uid on port 8080"

status=""
for _ in $(seq 1 30); do
  status="$(docker inspect --format '{{.State.Health.Status}}' "$name")"
  [ "$status" = "healthy" ] && break
  sleep 1
done
[ "$status" = "healthy" ] || fail "healthcheck status is '$status'"
echo "static-docker: OK (healthy)"
