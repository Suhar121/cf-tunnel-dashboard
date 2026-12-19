#!/usr/bin/env bash
# ==============================================================================
# Cloudflare Tunnel panel: self-managed server installer
#
# Installs the panel ON the server it will manage. After this, the server owns
# its own Cloudflare tunnel and nginx config; nothing pushes config to it.
#
#   sudo ./install.sh                 # from a checkout of this repo
#   curl -fsSL <raw-url>/install.sh | sudo REPO_URL=<git-url> bash
#
# Env overrides:
#   REPO_URL     git URL to clone when not run from a checkout
#   REPO_REF     branch/tag to build (default: main)
#   PANEL_PORT   first-install port (default 8080)
#   PANEL_BIND   first-install address (default 127.0.0.1; 0.0.0.0 = all interfaces)
#
# After install, change address/port in /etc/cf-tunnel-panel/panel.env and
# run: sudo systemctl restart cf-tunnel-panel
# ==============================================================================
set -euo pipefail

REPO_URL="${REPO_URL:-https://github.com/Suhar121/cf-tunnel-dashboard.git}"
REPO_REF="${REPO_REF:-main}"
# Remember what was passed explicitly: those values are written into an
# existing panel.env too; defaults never overwrite it.
PANEL_PORT_GIVEN="${PANEL_PORT:-}"
PANEL_BIND_GIVEN="${PANEL_BIND:-}"
PANEL_PORT="${PANEL_PORT:-8080}"
PANEL_BIND="${PANEL_BIND:-127.0.0.1}"
ENV_DIR=/etc/cf-tunnel-panel
ENV_FILE=$ENV_DIR/panel.env

PREFIX=/opt/cf-tunnel-panel
DATA_DIR=/var/lib/cf-tunnel-panel
SERVICE=cf-tunnel-panel

GREEN='\033[0;32m'; BLUE='\033[0;34m'; YELLOW='\033[1;33m'; RED='\033[0;31m'; NC='\033[0m'
step() { echo -e "${BLUE}[*]${NC} $*"; }
ok()   { echo -e "${GREEN}[✓]${NC} $*"; }
warn() { echo -e "${YELLOW}[!]${NC} $*"; }
die()  { echo -e "${RED}[x]${NC} $*"; exit 1; }

[ "$EUID" -eq 0 ] || die "Run as root: sudo ./install.sh"
command -v systemctl >/dev/null || die "systemd is required"

# --- 1. System packages -------------------------------------------------------
step "Installing nginx, git, build tools"
if command -v apt-get >/dev/null; then
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -qq
  apt-get install -y -qq curl ca-certificates git nginx iproute2 build-essential pkg-config
elif command -v dnf >/dev/null; then
  dnf install -y -q curl ca-certificates git nginx iproute gcc gcc-c++ make pkgconf-pkg-config
elif command -v yum >/dev/null; then
  yum install -y -q curl ca-certificates git nginx iproute gcc gcc-c++ make pkgconfig
else
  die "Unsupported distro: need apt, dnf or yum"
fi
mkdir -p /etc/nginx/sites-available /etc/nginx/sites-enabled
# RHEL-style nginx doesn't read sites-enabled by default
if ! grep -q "sites-enabled" /etc/nginx/nginx.conf; then
  sed -i 's|^\(\s*include /etc/nginx/conf.d/\*.conf;\)|\1\n    include /etc/nginx/sites-enabled/*.conf;|' /etc/nginx/nginx.conf
fi
systemctl enable --now nginx
ok "nginx running"

# --- 2. cloudflared ------------------------------------------------------------
case "$(uname -m)" in
  x86_64) CF_ARCH=amd64 ;;
  aarch64|arm64) CF_ARCH=arm64 ;;
  armv7l|armhf) CF_ARCH=arm ;;
  i386|i686) CF_ARCH=386 ;;
  *) die "Unsupported CPU: $(uname -m)" ;;
esac
if ! command -v cloudflared >/dev/null; then
  step "Installing cloudflared ($CF_ARCH)"
  curl -fsSL -o /usr/local/bin/cloudflared \
    "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-$CF_ARCH"
  chmod 755 /usr/local/bin/cloudflared
fi
ok "$(cloudflared --version | head -n1)"

# --- 3. Toolchains (Rust + Node 20+) -------------------------------------------
export PATH="$HOME/.cargo/bin:$PATH"
if ! command -v cargo >/dev/null && ! command -v rustup >/dev/null; then
  step "Installing Rust (rustup, minimal profile)"
  curl -fsSL https://sh.rustup.rs | sh -s -- -y --profile minimal
fi
# rustup can be present with no default toolchain (e.g. the distro's rustup
# package); then `cargo` is only a proxy that refuses to run.
if ! cargo --version >/dev/null 2>&1; then
  command -v rustup >/dev/null || die "cargo is installed but not working, and rustup is missing"
  step "Setting up the stable Rust toolchain"
  rustup toolchain install stable --profile minimal
  rustup default stable
fi
cargo --version >/dev/null 2>&1 || die "Rust is still not usable: check 'cargo --version'"

NODE_MAJOR=$(node -v 2>/dev/null | sed -E 's/^v([0-9]+).*/\1/' || echo 0)
if [ "${NODE_MAJOR:-0}" -lt 20 ]; then
  step "Installing Node.js 22"
  if command -v apt-get >/dev/null; then
    curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
    apt-get install -y -qq nodejs
  else
    curl -fsSL https://rpm.nodesource.com/setup_22.x | bash -
    (dnf install -y -q nodejs || yum install -y -q nodejs)
  fi
fi
ok "rust $(cargo --version | cut -d' ' -f2), node $(node -v)"

# --- 4. Source -----------------------------------------------------------------
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" 2>/dev/null && pwd || echo /nonexistent)"
if [ -f "$SCRIPT_DIR/backend/Cargo.toml" ] && [ -f "$SCRIPT_DIR/frontend/package.json" ]; then
  SRC="$SCRIPT_DIR"
  step "Building from this checkout: $SRC"
else
  SRC="$PREFIX/src"
  step "Fetching $REPO_URL ($REPO_REF)"
  if [ -d "$SRC/.git" ]; then
    git -C "$SRC" fetch -q origin "$REPO_REF" && git -C "$SRC" checkout -q -f FETCH_HEAD
  else
    rm -rf "$SRC"; git clone -q --depth 1 --branch "$REPO_REF" "$REPO_URL" "$SRC"
  fi
fi

# --- 5. Build ------------------------------------------------------------------
step "Building the panel backend (first build takes a few minutes)"
(cd "$SRC/backend" && cargo build --release --quiet)
step "Building the dashboard"
# Next.js stops the first build on a machine with an upgrade notice; the retry goes through.
(cd "$SRC/frontend" && npm ci --no-audit --no-fund --loglevel=error && { npm run build || npm run build; })

mkdir -p "$PREFIX/bin" "$PREFIX/web" "$DATA_DIR"
systemctl stop "$SERVICE" 2>/dev/null || true
install -m 755 "$SRC/backend/target/release/backend" "$PREFIX/bin/cf-tunnel-panel"
rm -rf "$PREFIX/web"; cp -r "$SRC/frontend/out" "$PREFIX/web"
chmod 700 "$DATA_DIR"
ok "Installed to $PREFIX"

# --- 6. Retire the old remote-managed agent, if this box had one ---------------
if systemctl list-unit-files 2>/dev/null | grep -q '^homelab-agent.service'; then
  step "Removing the old homelab-agent (config is now managed here)"
  systemctl disable --now homelab-agent.service 2>/dev/null || true
  rm -f /etc/systemd/system/homelab-agent.service /usr/local/bin/homelab-agent.sh
fi

# --- 7. Settings file (kept across re-installs) --------------------------------
mkdir -p "$ENV_DIR"
if [ ! -f "$ENV_FILE" ]; then
  cat > "$ENV_FILE" <<EOF
# cf-tunnel-panel settings. After editing: sudo systemctl restart cf-tunnel-panel

# Address the panel listens on:
#   127.0.0.1    only this server (open it via SSH port-forward or its tunnel address)
#   0.0.0.0      every network interface (reachable on your LAN/public IP; protected
#                by the panel login, but consider a firewall rule too)
#   192.168.x.y  one specific interface
BIND_ADDR=$PANEL_BIND

# Port the panel listens on
PORT=$PANEL_PORT
EOF
  chmod 600 "$ENV_FILE"
  ok "Wrote $ENV_FILE"
else
  set_env() { # key value
    if grep -q "^$1=" "$ENV_FILE"; then sed -i "s|^$1=.*|$1=$2|" "$ENV_FILE"; else echo "$1=$2" >> "$ENV_FILE"; fi
  }
  [ -n "$PANEL_BIND_GIVEN" ] && set_env BIND_ADDR "$PANEL_BIND_GIVEN"
  [ -n "$PANEL_PORT_GIVEN" ] && set_env PORT "$PANEL_PORT_GIVEN"
  if [ -n "$PANEL_BIND_GIVEN$PANEL_PORT_GIVEN" ]; then
    ok "Updated $ENV_FILE"
  else
    ok "Keeping existing $ENV_FILE"
  fi
fi
# Read back what the service will actually use (for the messages below)
PANEL_BIND=$(sed -n 's/^BIND_ADDR=//p' "$ENV_FILE" | tail -n1); PANEL_BIND=${PANEL_BIND:-127.0.0.1}
PANEL_PORT=$(sed -n 's/^PORT=//p' "$ENV_FILE" | tail -n1); PANEL_PORT=${PANEL_PORT:-8080}

# The panel service is stopped at this point, so anything on the port is
# another program.
case "$PANEL_PORT" in ''|*[!0-9]*) die "PORT in $ENV_FILE is not a number: '$PANEL_PORT'" ;; esac
if command -v ss >/dev/null && [ -n "$(ss -ltnH "( sport = :$PANEL_PORT )" 2>/dev/null)" ]; then
  echo ""
  ss -ltnpH "( sport = :$PANEL_PORT )" 2>/dev/null || true
  echo ""
  die "Port $PANEL_PORT is already used by the program above. Pick another port:
      sudo PANEL_PORT=9000 bash install.sh
    or set PORT= in $ENV_FILE and run: sudo systemctl restart $SERVICE"
fi

# --- 8. Service ----------------------------------------------------------------
cat > /etc/systemd/system/$SERVICE.service <<EOF
[Unit]
Description=Cloudflare Tunnel panel (manages this server's tunnel and nginx)
After=network-online.target nginx.service
Wants=network-online.target

[Service]
Type=simple
Environment=PORT=8080
Environment=BIND_ADDR=127.0.0.1
EnvironmentFile=-$ENV_FILE
Environment=DATABASE_PATH=$DATA_DIR/panel.db
Environment=STATIC_DIR=$PREFIX/web
Environment=RUST_LOG=backend=info
ExecStart=$PREFIX/bin/cf-tunnel-panel
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable --now "$SERVICE"
sleep 2
systemctl is-active --quiet "$SERVICE" || { journalctl -u "$SERVICE" -n 12 --no-pager; die "Panel failed to start (log above)"; }
ok "Panel running on $PANEL_BIND:$PANEL_PORT"

HOST_IP=$(hostname -I 2>/dev/null | awk '{print $1}')
echo ""
echo -e "${GREEN}==========================================================${NC}"
echo -e "${GREEN} Panel installed. This server now manages itself.${NC}"
echo -e "${GREEN}==========================================================${NC}"
if [ "$PANEL_BIND" = "127.0.0.1" ] || [ "$PANEL_BIND" = "localhost" ]; then
  echo " The panel only listens on localhost. To open it, from your own"
  echo " computer run:"
  echo ""
  echo "   ssh -L $PANEL_PORT:localhost:$PANEL_PORT ${SUDO_USER:-user}@${HOST_IP:-this-server}"
  echo ""
  echo " then browse to http://localhost:$PANEL_PORT"
else
  if [ "$PANEL_BIND" = "0.0.0.0" ]; then SHOW_IP=${HOST_IP:-this-server}; else SHOW_IP=$PANEL_BIND; fi
  echo " Open http://$SHOW_IP:$PANEL_PORT in your browser."
fi
echo ""
echo " First visit: create the panel account (sign-up closes after that). Then:"
echo "   1. Settings: add your Cloudflare account ID and API token"
echo "      (or skip it and use Quick tunnels, no token needed)"
echo "   2. Set up this server: pick the domain, and a panel address"
echo "      (e.g. panel.yourdomain.com, behind an email code) so you"
echo "      don't need the SSH tunnel after that"
echo ""
echo " Address/port: $ENV_FILE  (then: sudo systemctl restart $SERVICE)"
echo " Logs:    journalctl -u $SERVICE -f"
echo " Update:  re-run this script"
