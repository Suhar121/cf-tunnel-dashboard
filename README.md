# 🛡️ Cloudflare Tunnel Central (Rust + Next.js)

<p align="center">
  <strong>Zero-Touch, Automated Cloudflare Tunnel Provisioner & Ingress Routing Platform</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Rust-Axum_0.7-orange?logo=rust&logoColor=white" alt="Rust" />
  <img src="https://img.shields.io/badge/Next.js-16_(Turbopack)-black?logo=next.js&logoColor=white" alt="Next.js" />
  <img src="https://img.shields.io/badge/Cloudflare-Zero_Trust-F38020?logo=cloudflare&logoColor=white" alt="Cloudflare" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-v4-38B2AC?logo=tailwind-css&logoColor=white" alt="Tailwind" />
  <img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License" />
</p>

---

## What it is

A small panel that runs **on the server it manages**. Each server owns its own
Cloudflare tunnel and nginx config: add a route in the panel and it is written
to this server's nginx and pushed to Cloudflare (DNS + tunnel ingress + optional
Access email PIN) straight away. No central dashboard, no agent polling your PC.

## Install on a server

Linux with systemd (Ubuntu/Debian, or Fedora/RHEL-like), as root.

**1. Get the code onto the server.** Either clone it (once this repo is pushed
and public):

```bash
git clone https://github.com/Suhar121/cf-tunnel-dashboard.git
cd cf-tunnel-dashboard
```

or send your local checkout from your PC, without build folders (works in
PowerShell too; run it inside the project folder):

```bash
tar --exclude=node_modules --exclude=target --exclude=out --exclude=.next -czf - backend frontend install.sh | ssh you@your-server "mkdir -p cf-tunnel-dashboard && tar -xzf - -C cf-tunnel-dashboard"
```

**2. Run the installer:**

```bash
cd ~/cf-tunnel-dashboard
sudo bash install.sh
```

It installs nginx, cloudflared, Rust and Node 22 (if missing), builds the
panel, and runs it as the `cf-tunnel-panel` systemd service on
`127.0.0.1:8080`. Re-run it to update. If the box had the old
`homelab-agent`, it is removed. The first build takes a few minutes and needs
about 2 GB of RAM; on a small VPS add swap first:

```bash
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
```

**3. Open the panel.** By default it only listens on localhost, so from your
own computer:

```bash
ssh -L 8080:localhost:8080 you@your-server
```

and browse to `http://localhost:8080`. To reach it directly on the server's
IP instead, change the address (see *Address and port* below).

**On first visit, create the panel account.** Sign-up is only open while no
account exists; after that it closes and everyone has to log in. Sessions
last 30 days; *Log out* is at the bottom of the sidebar.

**4a. No domain / no API token: quick tunnels.** Under *Quick tunnels*, enter
a port (e.g. `3000`) and press *Start tunnel*. You get a random
`https://….trycloudflare.com` address in a few seconds. No Cloudflare account
needed. The address changes whenever the tunnel or panel restarts, and anyone
with the link can open it, so use it for testing and sharing, not for the
panel itself (the panel refuses to publish itself this way).

**4b. Your own domain.**

1. **Settings**: Cloudflare account ID and API token (permissions below).
2. **Set up this server**: pick the domain. The panel creates the tunnel,
   installs cloudflared here as a service and writes its nginx site. Give it a
   **panel address** (e.g. `panel.yourdomain.com`) and the panel is published
   through its own tunnel behind a Cloudflare Access email code, so you no
   longer need the SSH tunnel.
3. **Routes**: add `app.yourdomain.com → http://localhost:3000`, or expose a
   detected listening port in one click.

## How a request flows

```
Visitor ─HTTPS─▶ Cloudflare (TLS, Access) ─tunnel─▶ cloudflared ─▶ nginx 127.0.0.1:80 ─▶ your service
                                                                  ▲
                    cf-tunnel-panel (127.0.0.1:8080) writes ──────┘ and updates Cloudflare via API
```

- nginx listens on **loopback only**, so traffic can't skip Cloudflare Access by
  hitting the server's port 80 directly.
- If nginx is down or its config fails `nginx -t`, the panel rolls the file back
  and points the tunnel ingress straight at the services until nginx recovers.
- `ssh://` and `tcp://` routes go through cloudflared directly, not nginx.

## What lives where on the server

| Path | What |
| --- | --- |
| `/opt/cf-tunnel-panel/bin/cf-tunnel-panel` | panel binary |
| `/opt/cf-tunnel-panel/web/` | dashboard (static export) |
| `/etc/cf-tunnel-panel/panel.env` | listen address and port |
| `/var/lib/cf-tunnel-panel/panel.db` | settings, routes, API token, panel account (root-only) |
| `/etc/nginx/sites-available/cf-tunnel-panel.conf` | generated nginx site |
| `cf-tunnel-panel.service`, `cloudflared.service` | systemd units |

### Address and port

Edit `/etc/cf-tunnel-panel/panel.env` (the installer creates it and never
overwrites it), then restart:

```bash
sudo nano /etc/cf-tunnel-panel/panel.env
sudo systemctl restart cf-tunnel-panel
```

```ini
BIND_ADDR=0.0.0.0   # 127.0.0.1 = this server only, 0.0.0.0 = every interface, or one IP
PORT=8080
```

You can also set them on first install: `sudo PANEL_BIND=0.0.0.0 PANEL_PORT=9000 bash install.sh`.
With `0.0.0.0` the panel is reachable on your LAN/public IP, protected by its
login over plain HTTP; prefer the tunnel address or an SSH port-forward from
outside your network, or firewall the port.

Other settings (in the unit): `DATABASE_PATH`, `STATIC_DIR`, `NGINX_CONF_PATH`,
`NGINX_ENABLED_PATH`, `LOCAL_APPLY=0` to stop the panel touching
nginx/cloudflared. For local development the backend also reads `backend/.env`
(see `backend/.env.example`).

## Local development

```bash
# Terminal 1 (on Windows/macOS the panel won't touch nginx or cloudflared)
cd backend && cargo run
# Terminal 2
cd frontend && npm install && npm run dev   # http://localhost:3000, proxies /api to :8080
```

`npm run build` produces the static export in `frontend/out`, which the backend
serves from `STATIC_DIR` (default `../frontend/out`).

---

## 🔑 Cloudflare API Setup

In **Settings**:
1. Provide a Cloudflare API Token with these permissions:
   - **Account** ➔ `Cloudflare Tunnel` ➔ `Edit`
   - **Zone** ➔ `DNS` ➔ `Edit`
   - **Zone** ➔ `Zone` ➔ `Read`
   - **Account** ➔ `Access: Apps and Policies` ➔ `Edit` (for 1-click Zero Trust Email PIN protection)
2. Provide your **Account ID** (found in the sidebar of any domain in the Cloudflare dashboard).
3. The dashboard will automatically fetch your active domains and offer them when you set up the server.

---

## 💻 SSH Through Cloudflare Tunnel

To connect to any machine exposed via `ssh://localhost:22`:

### 1. Quick One-Line SSH
```bash
ssh -o ProxyCommand="cloudflared access ssh --hostname %h" user@ssh.yourdomain.com
```

### 2. Config File Setup (`~/.ssh/config`)
Add this block to `~/.ssh/config`:
```ssh-config
Host homelab ssh.yourdomain.com
    HostName ssh.yourdomain.com
    User your-user
    ProxyCommand cloudflared access ssh --hostname %h
```

Now you can connect simply by typing:
```bash
ssh homelab
```
*(Also compatible with VS Code's **Remote - SSH** extension!)*

---

## 📁 Repository Structure

```
cf-tunnel-dashboard/
├── install.sh                 # Installs the panel on a server (run as root)
├── backend/                   # Rust Axum panel
│   └── src/
│       ├── main.rs            # Routes, static dashboard, health loop
│       ├── local_node.rs      # Writes nginx, installs cloudflared, health, port scan
│       ├── nginx_compiler.rs  # Routes -> nginx site
│       ├── cloudflare.rs      # Cloudflare API v4 client
│       ├── db.rs / models.rs  # SQLite persistence
│       └── routes/            # machines, cloudflare, logs
└── frontend/                  # Next.js dashboard, built as a static export
```

---

## 🛡️ Security Note

- **Never commit `.db` or `.env` files.** The `.gitignore` is configured to ignore all SQLite databases and environment secrets.
- No inbound ports need to be open. The tunnel is outbound-only, nginx and the panel listen on localhost only.
- The panel runs as root (it edits nginx and installs services) and stores the Cloudflare API token in `/var/lib/cf-tunnel-panel` (mode 700). Only publish the panel through a route protected by Cloudflare Access.

---

## 📄 License

MIT License. Built for modern homelab and cloud infrastructure automation.
