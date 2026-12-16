#!/usr/bin/env bash
# Deploys apps/api (Second Brain AI API) to a server over SSH and runs it with PM2.
#
# Ships the committed HEAD (git archive), not the working tree. Each deploy goes
# to its own release folder; "current" is swapped only after the health check
# passes, and the previous release comes back automatically if it fails.
#
# Usage:
#   DEPLOY_HOST=user@server bash scripts/deploy-api.sh --dry-run
#   DEPLOY_HOST=user@server bash scripts/deploy-api.sh
#   DEPLOY_HOST=user@server bash scripts/deploy-api.sh --rollback
#
# Environment:
#   DEPLOY_HOST    (required) SSH target, e.g. root@example.com
#   DEPLOY_PATH    remote root folder          (default: /srv/second-brain-api)
#   PM2_APP_NAME   PM2 process name            (default: second-brain-api)
#   KEEP_RELEASES  releases kept on the server (default: 5)
#
# Flags:
#   --dry-run      run tests and remote checks, change nothing
#   --skip-tests   do not run the local test suite first
#   --rollback     point "current" back to the previous release and reload
#
# See docs/api/DEPLOY.md for the one-time server setup.

set -euo pipefail

DRY_RUN=0
SKIP_TESTS=0
ROLLBACK=0
for arg in "$@"; do
  case "$arg" in
    --dry-run) DRY_RUN=1 ;;
    --skip-tests) SKIP_TESTS=1 ;;
    --rollback) ROLLBACK=1 ;;
    -h|--help) sed -n '2,25p' "$0"; exit 0 ;;
    *) echo "Unknown flag: $arg" >&2; exit 2 ;;
  esac
done

: "${DEPLOY_HOST:?Set DEPLOY_HOST (e.g. root@example.com). See docs/api/DEPLOY.md}"
DEPLOY_PATH="${DEPLOY_PATH:-/srv/second-brain-api}"
PM2_APP_NAME="${PM2_APP_NAME:-second-brain-api}"
KEEP_RELEASES="${KEEP_RELEASES:-5}"

case "$DEPLOY_PATH" in
  /*) ;;
  *) echo "DEPLOY_PATH must be an absolute path: $DEPLOY_PATH" >&2; exit 2 ;;
esac
case "$KEEP_RELEASES" in
  ''|*[!0-9]*|0) echo "KEEP_RELEASES must be a positive integer" >&2; exit 2 ;;
esac

REPO_ROOT="$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
cd "$REPO_ROOT"

log() { printf '\n==> %s\n' "$*"; }

remote() {
  # Runs a bash script read from stdin on the server, with positional args.
  ssh -o BatchMode=yes "$DEPLOY_HOST" bash -s -- "$@"
}

# Shared remote helpers, prepended to every remote script.
read -r -d '' REMOTE_LIB <<'EOF' || true
set -euo pipefail
ROOT="$1"; APP="$2"
read_port() {
  local port
  port="$(grep -E '^[[:space:]]*PORT=' "$ROOT/shared/.env" | tail -n1 | cut -d= -f2- | tr -d '"'"'"' \r' || true)"
  echo "${port:-3333}"
}
read_host() {
  # Address the health check must use: HOST from .env, or loopback when unset/all interfaces.
  local host
  host="$(grep -E '^[[:space:]]*HOST=' "$ROOT/shared/.env" | tail -n1 | cut -d= -f2- | tr -d '"'"'"' \r' || true)"
  case "$host" in ''|0.0.0.0|::) host=127.0.0.1 ;; esac
  echo "$host"
}
health_check() {
  local port host; port="$(read_port)"; host="$(read_host)"
  for _ in $(seq 1 15); do
    if node -e "fetch('http://$host:$port/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"; then
      return 0
    fi
    sleep 1
  done
  return 1
}
activate() {
  # Atomically points "current" at the given release and (re)starts PM2.
  ln -sfn "$1" "$ROOT/current.tmp"
  mv -Tf "$ROOT/current.tmp" "$ROOT/current"
  PM2_APP_NAME="$APP" pm2 startOrReload "$ROOT/current/ecosystem.config.cjs" --update-env >/dev/null
}
previous_release() {
  # Newest release older than the live one (release ids sort by UTC timestamp).
  local cur; cur="$(readlink -f "$ROOT/current")"
  ls -1d "$ROOT"/releases/*/ 2>/dev/null | sed 's:/$::' | awk -v c="$cur" '$0 < c' | sort | tail -n1
}
EOF

if [[ "$ROLLBACK" == 1 ]]; then
  log "Rolling back $PM2_APP_NAME on $DEPLOY_HOST:$DEPLOY_PATH"
  remote "$DEPLOY_PATH" "$PM2_APP_NAME" "$DRY_RUN" <<EOF
$REMOTE_LIB
[[ -L "\$ROOT/current" ]] || { echo "Nothing deployed yet" >&2; exit 1; }
prev="\$(previous_release)"
echo "current: \$(readlink -f "\$ROOT/current")"
echo "target:  \${prev:-<none>}"
[[ -n "\$prev" ]] || { echo "No older release to roll back to" >&2; exit 1; }
[[ "\$3" == 1 ]] && { echo "Dry run: nothing changed."; exit 0; }
activate "\$prev"
health_check || { echo "Health check failed after rollback to \$prev" >&2; exit 1; }
pm2 save >/dev/null
echo "Live release: \$prev (\$(cat "\$prev/REVISION"))"
EOF
  exit 0
fi

SHA="$(git rev-parse HEAD)"
SHORT_SHA="$(git rev-parse --short HEAD)"
RELEASE_ID="$(date -u +%Y%m%d%H%M%S)-$SHORT_SHA"

log "Deploying $SHORT_SHA to $DEPLOY_HOST:$DEPLOY_PATH (pm2: $PM2_APP_NAME)"

if ! git diff --quiet HEAD -- apps/api || [[ -n "$(git ls-files --others --exclude-standard apps/api)" ]]; then
  echo "WARNING: apps/api has uncommitted changes; they will NOT be deployed (only HEAD ships)."
fi

if [[ "$SKIP_TESTS" == 0 ]]; then
  log "Running tests"
  (cd apps/api && node --test test/*.test.js)
fi

log "Checking server"
remote "$DEPLOY_PATH" "$PM2_APP_NAME" <<EOF
$REMOTE_LIB
fail=0
major="\$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)"
if (( major >= 20 )); then echo "ok   node \$(node -v)"; else echo "FAIL node >= 20 required (found: \$major)"; fail=1; fi
if command -v pm2 >/dev/null; then echo "ok   pm2 \$(pm2 -v)"; else echo "FAIL pm2 not installed"; fail=1; fi
if [[ -f "\$ROOT/shared/.env" ]]; then echo "ok   \$ROOT/shared/.env (\$(read_host):\$(read_port))"; else echo "FAIL missing \$ROOT/shared/.env (see docs/api/DEPLOY.md)"; fail=1; fi
if [[ -L "\$ROOT/current" ]]; then
  cur="\$(readlink -f "\$ROOT/current")"
  echo "live \$(cat "\$cur/REVISION" 2>/dev/null || echo unknown) (\$cur)"
else
  echo "live none (first deploy)"
fi
exit \$fail
EOF

if [[ "$DRY_RUN" == 1 ]]; then
  log "Dry run: would upload HEAD:apps/api as releases/$RELEASE_ID and switch current. Nothing changed."
  exit 0
fi

log "Uploading release $RELEASE_ID"
git archive --format=tar "HEAD:apps/api" | ssh -o BatchMode=yes "$DEPLOY_HOST" \
  "set -e; mkdir -p '$DEPLOY_PATH/releases/$RELEASE_ID' && tar -x -C '$DEPLOY_PATH/releases/$RELEASE_ID'"

log "Activating"
remote "$DEPLOY_PATH" "$PM2_APP_NAME" "$RELEASE_ID" "$SHA" "$KEEP_RELEASES" <<EOF
$REMOTE_LIB
REL_ID="\$3"; SHA="\$4"; KEEP="\$5"
REL="\$ROOT/releases/\$REL_ID"
mkdir -p "\$ROOT/shared/logs"
chmod 600 "\$ROOT/shared/.env"
rm -rf "\$REL/logs"
ln -sfn "\$ROOT/shared/logs" "\$REL/logs"
echo "\$SHA" > "\$REL/REVISION"

prev=""
[[ -L "\$ROOT/current" ]] && prev="\$(readlink -f "\$ROOT/current")"

activate "\$REL"
if ! health_check; then
  echo "Health check failed for \$REL_ID" >&2
  if [[ -n "\$prev" ]]; then
    echo "Rolling back to \$prev" >&2
    activate "\$prev"
    health_check && echo "Rollback OK" >&2 || echo "Rollback health check ALSO failed: check pm2 logs \$APP" >&2
  else
    pm2 delete "\$APP" >/dev/null 2>&1 || true
  fi
  rm -rf "\$REL"
  exit 1
fi
pm2 save >/dev/null

# Prune old releases, never the live one.
live="\$(readlink -f "\$ROOT/current")"
ls -1d "\$ROOT"/releases/*/ | sed 's:/\$::' | sort | head -n -"\$KEEP" | while read -r old; do
  [[ "\$old" == "\$live" ]] || rm -rf "\$old"
done
echo "Live release: \$REL_ID (\$SHA)"
EOF

log "Done"
