#!/bin/bash
# Put Harrier up on a fresh Ubuntu server, or bring it up to date: run it again any time.
#
#   curl -fsSL https://raw.githubusercontent.com/TadhgMurray/Xc-game/main/server/setup.sh -o setup.sh && sudo bash setup.sh
#
# Settings (environment variables): DOMAIN (harrierxc.com), WORKERS (race processes: the
# cores less two, at least one), REPO, BRANCH, STATS_PASSWORD (to set or change the password of
# the stats page, /stats; otherwise one is made up the first time and kept), GOOGLE_CLIENT_ID (turns on
# "Sign in with Google", README.md; kept from then on, and off turns it off).
#
# What it sets up: Node 22 and Caddy; the game in /srv/harrier, built into dist/; accounts in
# /var/lib/harrier; three services that start with the machine and come back if they stop
# (harrier-relay: accounts, harrier-fast: races, caddy: https and the game's files); and a
# firewall that lets in only ssh, http and https.
set -euo pipefail

DOMAIN="${DOMAIN:-harrierxc.com}"
REPO="${REPO:-https://github.com/TadhgMurray/Xc-game.git}"
BRANCH="${BRANCH:-main}"
CORES="$(nproc)"
WORKERS="${WORKERS:-$(( CORES > 3 ? CORES - 2 : 1 ))}"
APP=/srv/harrier
DATA=/var/lib/harrier
NODE_MAJOR=22

[ "$(id -u)" = 0 ] || { echo "Run it with sudo."; exit 1; }
case "${GOOGLE_CLIENT_ID:-off}" in
  off) ;;
  *[!A-Za-z0-9._-]*) BAD=1 ;;
  *.apps.googleusercontent.com) ;;
  *) BAD=1 ;;
esac
[ -z "${BAD:-}" ] || { echo "GOOGLE_CLIENT_ID looks like 1234-abc.apps.googleusercontent.com"; exit 1; }
export DEBIAN_FRONTEND=noninteractive
say() { printf '\n== %s\n' "$*"; }

say "Packages"
PKGS="curl git ca-certificates gnupg xz-utils ufw debian-keyring debian-archive-keyring apt-transport-https"
# the package lists are refreshed at most once a day (the slow part of a re-run), or when something is missing.
# Ubuntu's automatic updates can hold the package lock for a few minutes after boot: wait for them
STAMP=/var/lib/harrier-apt-updated
if ! dpkg -s $PKGS >/dev/null 2>&1 || [ -z "$(find "$STAMP" -mmin -1440 2>/dev/null)" ]; then
  apt-get -o DPkg::Lock::Timeout=900 update -q && touch "$STAMP"
  apt-get -o DPkg::Lock::Timeout=900 install -y -q $PKGS
fi

say "Node $NODE_MAJOR"
# (the services run /usr/local/bin/node: another Node elsewhere on the PATH doesn't count)
if [ ! -x /usr/local/bin/node ] || [ "$(/usr/local/bin/node -p 'process.versions.node.split(".")[0]')" != "$NODE_MAJOR" ]; then
  V="$(curl -fsSL "https://nodejs.org/dist/latest-v${NODE_MAJOR}.x/SHASUMS256.txt" | grep -o "node-v[0-9.]*-linux-x64.tar.xz" | head -1)"
  curl -fsSL "https://nodejs.org/dist/latest-v${NODE_MAJOR}.x/$V" -o "/tmp/$V"
  curl -fsSL "https://nodejs.org/dist/latest-v${NODE_MAJOR}.x/SHASUMS256.txt" | grep " $V\$" | (cd /tmp && sha256sum -c -)
  tar -xJf "/tmp/$V" -C /usr/local --strip-components=1
  rm -f "/tmp/$V"
fi
node -v

say "Caddy"
if ! command -v caddy >/dev/null; then
  curl -fsSL 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -fsSL 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
  apt-get -o DPkg::Lock::Timeout=900 update -q
  apt-get -o DPkg::Lock::Timeout=900 install -y -q caddy
else
  # kept up to date (with the package lists from the last refresh)
  apt-get -o DPkg::Lock::Timeout=900 install -y -q --only-upgrade caddy >/dev/null
fi
caddy version

say "The game"
id harrier >/dev/null 2>&1 || useradd --system --home "$APP" --shell /usr/sbin/nologin harrier
mkdir -p "$DATA"
# the checkout belongs to the harrier user; root may still update it
git config --global --get-all safe.directory | grep -qx "$APP" || git config --global --add safe.directory "$APP"
if [ -d "$APP/.git" ]; then
  git -C "$APP" fetch -q origin "$BRANCH"
  git -C "$APP" reset -q --hard "origin/$BRANCH"
else
  rm -rf "$APP"
  git clone -q --branch "$BRANCH" "$REPO" "$APP"
fi
# an older copy of this script (one saved by an earlier run) carries on as the one just fetched, so the
# server settings below are always the current ones
if [ -z "${HARRIER_SETUP_FRESH:-}" ] && ! cmp -s "$0" "$APP/server/setup.sh"; then
  say "Carrying on with the newest setup.sh"
  case "$0" in *.sh) [ -f "$0" ] && cp "$APP/server/setup.sh" "$0" 2>/dev/null || true ;; esac
  DOMAIN="$DOMAIN" WORKERS="$WORKERS" REPO="$REPO" BRANCH="$BRANCH" HARRIER_SETUP_FRESH=1 exec bash "$APP/server/setup.sh"
fi
# the game's relay address, for this domain
sed -i "s|^export const RELAY_URL = .*|export const RELAY_URL = 'wss://$DOMAIN/ws';|" "$APP/js/net/config.js"
chown -R harrier:harrier "$APP" "$DATA"
# packages are installed again only when package-lock.json has changed since the last time; the build keeps
# each file's compressed copies in .cache/, so a re-run only compresses what changed
sudo -u harrier -H bash -c "cd '$APP' && L=\$(sha256sum package-lock.json | cut -c1-64) && \
  if [ \"\$(cat node_modules/.lock-hash 2>/dev/null)\" != \"\$L\" ]; then npm ci --no-audit --no-fund --loglevel=error && echo \$L > node_modules/.lock-hash; fi && \
  npm run build"
node -e "require('$APP/node_modules/uWebSockets.js')" >/dev/null 2>&1 || { echo "uWebSockets.js didn't load"; exit 1; }

say "Services ($WORKERS race workers on $CORES cores)"
ORIGINS="https://$DOMAIN,https://www.$DOMAIN"
cat > /etc/systemd/system/harrier-relay.service <<EOF
[Unit]
Description=Harrier accounts and stats
After=network.target

[Service]
User=harrier
WorkingDirectory=$APP
Environment=HOST=127.0.0.1 PORT=8787 DATA=$DATA TRUST_PROXY=1 ORIGINS=$ORIGINS WORKER_PORTS=8800-$((8800 + WORKERS - 1))
EnvironmentFile=-/etc/harrier/stats.env
EnvironmentFile=-/etc/harrier/google.env
ExecStart=/usr/local/bin/node server/relay.mjs
Restart=always
RestartSec=2

[Install]
WantedBy=multi-user.target
EOF
cat > /etc/systemd/system/harrier-fast.service <<EOF
[Unit]
Description=Harrier races
After=network.target

[Service]
User=harrier
WorkingDirectory=$APP
Environment=HOST=127.0.0.1 PORT=8800 WORKERS=$WORKERS ORIGINS=$ORIGINS
ExecStart=/usr/local/bin/node server/fast.mjs
Restart=always
RestartSec=2
LimitNOFILE=1048576

[Install]
WantedBy=multi-user.target
EOF

# the stats page's password: kept in /etc/harrier/stats-password (only root can read it)
mkdir -p /etc/harrier && chmod 700 /etc/harrier
PASSFILE=/etc/harrier/stats-password
if [ -n "${STATS_PASSWORD:-}" ]; then
  # (letters, digits and . _ ~ - only: systemd would change quotes, backslashes and spaces on the way to the relay)
  case "$STATS_PASSWORD" in *[!A-Za-z0-9._~-]*) echo "STATS_PASSWORD may only use letters, digits and . _ ~ -"; exit 1 ;; esac
  printf '%s' "$STATS_PASSWORD" > "$PASSFILE"
elif [ ! -s "$PASSFILE" ]; then head -c 18 /dev/urandom | base64 | tr -d '/+=' > "$PASSFILE"; fi
chmod 600 "$PASSFILE"
# handed to the relay, which checks it (the page asks for it itself: phones don't show a browser password pop-up)
printf 'STATS_PASSWORD=%s\n' "$(cat "$PASSFILE")" > /etc/harrier/stats.env
chmod 600 /etc/harrier/stats.env

# Google's client id, once given (it isn't a secret: every page that shows the button has it)
case "${GOOGLE_CLIENT_ID:-}" in
  '') ;;
  off) rm -f /etc/harrier/google.env ;;
  *) printf 'GOOGLE_CLIENT_ID=%s\n' "$GOOGLE_CLIENT_ID" > /etc/harrier/google.env ;;
esac

UPSTREAMS=""
for i in $(seq 0 $((WORKERS - 1))); do UPSTREAMS="$UPSTREAMS 127.0.0.1:$((8800 + i))"; done
# written beside the live one and checked before it replaces it, so a bad one never goes live
cat > /etc/caddy/Caddyfile.new <<EOF
# written by server/setup.sh; run it again rather than editing this

www.$DOMAIN {
	redir https://$DOMAIN{uri} permanent
}

$DOMAIN {
	# races: one room, one address (/ws?room=...), one worker. In a handle of its own: Caddy runs
	# handle blocks before a bare reverse_proxy, so outside one the catch-all below took /ws (a 404)
	@race path /ws
	handle @race {
		reverse_proxy {
			to$UPSTREAMS
			lb_policy uri_hash
		}
	}

	handle /api/* {
		reverse_proxy 127.0.0.1:8787
	}

	handle {
		# the page and anything else is checked each visit; a split-off chunk is named by its
		# contents (js/c/HASH.js), so it can be kept for good
		header Cache-Control "no-cache"
		header /js/c/* Cache-Control "public, max-age=31536000, immutable"
		root * $APP/dist
		encode zstd gzip
		file_server {
			precompressed br gzip
		}
	}
}
EOF
caddy validate --config /etc/caddy/Caddyfile.new --adapter caddyfile >/dev/null || {
  echo "The new Caddy settings didn't check out (above); the old ones are still in place."; exit 1; }
mv /etc/caddy/Caddyfile.new /etc/caddy/Caddyfile
mkdir -p /etc/systemd/system/caddy.service.d
printf '[Service]\nLimitNOFILE=1048576\n' > /etc/systemd/system/caddy.service.d/files.conf

systemctl daemon-reload
systemctl enable -q harrier-relay harrier-fast caddy
systemctl restart harrier-relay harrier-fast caddy

say "Firewall"
ufw allow OpenSSH >/dev/null
ufw allow 80/tcp >/dev/null
ufw allow 443/tcp >/dev/null
ufw allow 443/udp >/dev/null
ufw --force enable >/dev/null
ufw status | head -3

say "Check"
sleep 3
for s in harrier-relay harrier-fast caddy; do printf '%-14s %s\n' "$s" "$(systemctl is-active "$s")"; done
curl -fsS http://127.0.0.1:8787/api/hello >/dev/null && echo "accounts answer" || echo "accounts don't answer: journalctl -u harrier-relay"
curl -fsS http://127.0.0.1:8800/ >/dev/null && echo "races answer" || echo "races don't answer: journalctl -u harrier-fast"
echo
echo "Done. Once $DOMAIN points at this server, https://$DOMAIN is the game (Caddy gets the certificate itself)."
echo "Stats: https://$DOMAIN/stats  password: $(cat "$PASSFILE")"
echo "  (change it: sudo STATS_PASSWORD='something' bash setup.sh)"
echo "To update later, run the same command again."
