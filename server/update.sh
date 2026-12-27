#!/bin/bash
# Keeps the site up to date by itself: takes what is new on the branch (main) from GitHub. server/setup.sh puts it on the
# server as /usr/local/sbin/harrier-update, run every five minutes by harrier-update.timer.
#
#   journalctl -u harrier-update                      what it has done
#   sudo systemctl disable --now harrier-update.timer  stop it (enable --now: start it again)
#   sudo harrier-update                               look now rather than in five minutes
#
# The new version is built beside the one that is up and tried on ports of its own. It takes the old one's place only when
# nobody is in an online race or waiting for one, and if the site doesn't answer after that the old one is put back.
# A version that failed is not tried again: the next one is. Only this copy and setup.sh run as root, and neither is
# changed from GitHub by this: a change to them (or to the server settings in setup.sh) needs setup.sh run by hand.
set -euo pipefail

CONF="${HARRIER_CONF:-/etc/harrier/setup.env}"
# shellcheck source=/dev/null
[ -f "$CONF" ] && . "$CONF"
DOMAIN="${DOMAIN:-harrierxc.com}" REPO="${REPO:-https://github.com/TadhgMurray/Xc-game.git}" BRANCH="${BRANCH:-main}"
WORKERS="${WORKERS:-1}" APP="${APP:-/srv/harrier}" STATE="${STATE:-/var/lib/harrier-update}" RUNAS="${RUNAS-harrier}"
LOCK="${LOCK:-/run/harrier-update.lock}" RELAY_PORT="${RELAY_PORT:-8787}" RACE_PORT="${RACE_PORT:-8800}" TRY_PORT="${TRY_PORT:-8950}"
NEXT="$APP-next" OLD="$APP-old"
PATIENCE=$((24 * 3600)) # after a day of somebody always there, a room with only one person in it no longer holds it up

say() { echo "$*"; }
# as the game's own user, which is all that anything from GitHub runs as
AS=(env "HOME=$NEXT")
[ -z "$RUNAS" ] || AS=(setpriv "--reuid=$RUNAS" "--regid=$RUNAS" --init-groups env "HOME=$NEXT")
as() { "${AS[@]}" "$@"; }

cd /
exec 9>"$LOCK"
flock -n 9 || { say "setup.sh or another update is at work"; exit 0; }
mkdir -p "$STATE"
# (cut off between the two moves of a swap: the old one back)
[ -d "$APP" ] || { [ -d "$OLD" ] && mv "$OLD" "$APP"; }

HAVE=$(as git -C "$APP" rev-parse HEAD)
WANT=$(as git ls-remote "$REPO" "refs/heads/$BRANCH" | cut -f1)
[ -n "$WANT" ] || { say "GitHub gave no $BRANCH"; exit 0; }
[ "$WANT" != "$HAVE" ] || exit 0
[ "$WANT" != "$(cat "$STATE/failed" 2>/dev/null || true)" ] || exit 0
fail() { say "$1: ${WANT:0:9} is not taken, ${HAVE:0:9} stays up"; echo "$WANT" > "$STATE/failed"; rm -rf "$NEXT"; exit 1; }

# whether a web address answers within n seconds @param address, seconds
answers() { local i; for ((i = 0; i < $2 * 2; i++)); do curl -fsS -m 3 -o /dev/null "$1" 2>/dev/null && return 0; sleep 0.5; done; return 1; }

# --- built and tried beside the one that is up
make_next() {
  rm -rf "$NEXT"
  mkdir "$NEXT"
  [ -z "$RUNAS" ] || chown "$RUNAS:$RUNAS" "$NEXT"
  # (what git has already is shared with the old one's, not fetched again)
  as git clone -q --no-checkout "$APP" "$NEXT"
  as git -C "$NEXT" remote set-url origin "$REPO"
  as git -C "$NEXT" fetch -q origin "$BRANCH"
  WANT=$(as git -C "$NEXT" rev-parse "origin/$BRANCH")
  as git -C "$NEXT" checkout -q -f -B "$BRANCH" "$WANT"
  as sed -i "s|^export const RELAY_URL = .*|export const RELAY_URL = 'wss://$DOMAIN/ws';|" "$NEXT/js/net/config.js"
  # the packages, what is compressed already, and the scripts that pages open now may still ask for
  if [ -d "$APP/node_modules" ]; then as cp -a "$APP/node_modules" "$NEXT/"; fi
  if [ -d "$APP/.cache" ]; then as cp -a "$APP/.cache" "$NEXT/"; fi
  if [ -d "$APP/dist/js/c" ]; then as mkdir -p "$NEXT/dist/js"; as cp -a "$APP/dist/js/c" "$NEXT/dist/js/"; fi
  local L; L=$(sha256sum "$NEXT/package-lock.json" | cut -c1-64)
  if [ "$(cat "$NEXT/node_modules/.lock-hash" 2>/dev/null || true)" != "$L" ]; then
    (cd "$NEXT" && as npm ci --no-audit --no-fund --loglevel=error) || return 1
    as sh -c "echo $L > '$NEXT/node_modules/.lock-hash'"
  fi
  (cd "$NEXT" && as npm run -s build) || return 1
  local main; main=$(grep -oE '<script type="module" src="[^"?]+' "$NEXT/dist/index.html" | head -1 | sed 's/.*src="//')
  [ -n "$main" ] && [ -s "$NEXT/dist/$main" ] || { say "the page has no script"; return 1; }
}
# both servers, on ports of their own and with a data folder of their own
try_next() {
  local ok=0 D p q; D=$(as mktemp -d)
  cd "$NEXT"
  "${AS[@]}" HOST=127.0.0.1 PORT="$TRY_PORT" DATA="$D" node server/relay.mjs >/dev/null 2>&1 9>&- & p=$!
  "${AS[@]}" HOST=127.0.0.1 PORT="$((TRY_PORT + 1))" HARRIER_WORKER=try node server/fast.mjs >/dev/null 2>&1 9>&- & q=$!
  cd /
  { answers "http://127.0.0.1:$TRY_PORT/api/hello" 20 && answers "http://127.0.0.1:$((TRY_PORT + 1))/" 20 && kill -0 "$p" && kill -0 "$q"; } || ok=1
  kill "$p" "$q" 2>/dev/null || true
  wait "$p" "$q" 2>/dev/null || true
  as rm -rf "$D"
  return $ok
}
if [ "$(cat "$STATE/ready" 2>/dev/null || true)" != "$WANT" ] || [ ! -d "$NEXT/dist" ]; then
  FREE=$(df -Pk "$(dirname "$APP")" | awk 'NR==2{print $4}') NEED=$(du -sk "$APP" | cut -f1)
  [ "$FREE" -gt $((NEED + 300000)) ] || { say "not enough room on the disk for the new version beside the old one"; exit 1; }
  say "${WANT:0:9} is new: building it"
  rm -f "$STATE/ready"
  make_next || fail "the build failed"
  try_next || fail "its servers didn't start"
  echo "$WANT" > "$STATE/ready"
  date +%s > "$STATE/since"
fi

# --- in, once nobody would notice
# "people in rooms, rooms with more than one": from each race worker (a worker that doesn't answer has nobody in it)
busy() {
  local i r=0 m=0 j
  for ((i = 0; i < WORKERS; i++)); do
    j=$(curl -fsS -m 3 "http://127.0.0.1:$((RACE_PORT + i))/stats" 2>/dev/null || true)
    r=$((r + $(sed -nE 's/.*"racing":([0-9]+).*/\1/p' <<< "$j" | grep . || echo 0)))
    m=$((m + $(sed -nE 's/.*"races":([0-9]+).*/\1/p' <<< "$j" | grep . || echo 0)))
  done
  echo "$r $m"
}
read -r PEOPLE RACES <<< "$(busy)"
WAITED=$(($(date +%s) - $(cat "$STATE/since")))
if [ "$PEOPLE" -gt 0 ] && { [ "$RACES" -gt 0 ] || [ "$WAITED" -lt "$PATIENCE" ]; }; then
  say "${WANT:0:9} is ready; waiting for $PEOPLE online to finish"; exit 0
fi

up() {
  local i
  systemctl restart harrier-relay harrier-fast || return 1
  answers "http://127.0.0.1:$RELAY_PORT/api/hello" 20 || return 1
  for ((i = 0; i < WORKERS; i++)); do answers "http://127.0.0.1:$((RACE_PORT + i))/" 20 || return 1; done
}
rm -rf "$OLD"
mv "$APP" "$OLD"
mv "$NEXT" "$APP"
rm -f "$STATE/ready"
if up; then
  say "up: ${WANT:0:9}, in place of ${HAVE:0:9}"
  cmp -s "$OLD/server/setup.sh" "$APP/server/setup.sh" && cmp -s "$OLD/server/update.sh" "$APP/server/update.sh" || say "server/setup.sh or update.sh changed: run setup.sh by hand for that part"
  rm -rf "$OLD" "$STATE/failed"
else
  mv "$APP" "$NEXT"
  mv "$OLD" "$APP"
  up || say "the old one doesn't answer either: journalctl -u harrier-relay -u harrier-fast"
  fail "the site didn't answer with it"
fi
