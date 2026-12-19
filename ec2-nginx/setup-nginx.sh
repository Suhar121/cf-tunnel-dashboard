#!/usr/bin/env bash
# ==============================================================================
# Phase 4: Standalone Nginx Setup for AWS EC2 (Ubuntu 22.04 / 24.04 LTS)
# 100% independent of Cloudflare. Direct public HTTP/HTTPS with Let's Encrypt.
# ==============================================================================
set -euo pipefail

# Configurable variables (override via environment or parameters)
DOMAIN="${1:-example.com}"
BACKEND_PORT="${2:-8000}"
FRONTEND_PORT="3000"

echo "=========================================================="
echo " Starting Phase 4: Configure Nginx on EC2"
echo " Target Domain:       ${DOMAIN}"
echo " Frontend Mapping:    ${DOMAIN}, www.${DOMAIN} -> localhost:${FRONTEND_PORT}"
echo " Backend Mapping:     api.${DOMAIN} -> localhost:${BACKEND_PORT}"
echo "=========================================================="

# 1. Verify sudo privileges
if [ "$EUID" -ne 0 ]; then
    echo "[-] Please run as root or with sudo: sudo ./setup-nginx.sh"
    exit 1
fi

# 2. Update packages and install Nginx
echo "[1/5] Updating apt repository and installing Nginx..."
apt-get update -y
apt-get install -y nginx

# 3. Configure UFW firewall (if active)
if ufw status | grep -q "Status: active"; then
    echo "[*] UFW firewall detected active. Allowing Nginx and SSH..."
    ufw allow 'Nginx Full'
    ufw allow OpenSSH
    ufw reload
fi

# 4. Backup existing default configuration
DEFAULT_CONF="/etc/nginx/sites-available/default"
if [ -f "$DEFAULT_CONF" ]; then
    BACKUP_PATH="/etc/nginx/sites-available/default.backup.$(date +%s)"
    echo "[2/5] Backing up existing default configuration to ${BACKUP_PATH}..."
    cp "$DEFAULT_CONF" "$BACKUP_PATH"
fi

# 5. Generate reverse proxy configuration
echo "[3/5] Writing Nginx server blocks to ${DEFAULT_CONF}..."
cat << 'EOF' > "$DEFAULT_CONF"
# ==============================================================================
# 1. FRONTEND: DOMAIN_PLACEHOLDER & www.DOMAIN_PLACEHOLDER -> localhost:FRONTEND_PORT
# ==============================================================================
server {
    listen 80;
    listen [::]:80;
    server_name DOMAIN_PLACEHOLDER www.DOMAIN_PLACEHOLDER;

    client_max_body_size 50M;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;

        # WebSocket support
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";

        # Standard reverse proxy headers
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # Timeouts
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
    }
}

# ==============================================================================
# 2. BACKEND: api.DOMAIN_PLACEHOLDER -> localhost:BACKEND_PORT_PLACEHOLDER
# ==============================================================================
server {
    listen 80;
    listen [::]:80;
    server_name api.DOMAIN_PLACEHOLDER;

    client_max_body_size 50M;

    location / {
        proxy_pass http://127.0.0.1:BACKEND_PORT_PLACEHOLDER;
        proxy_http_version 1.1;

        # WebSocket support
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";

        # Standard reverse proxy headers
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # Timeouts
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
    }
}
EOF

# Replace placeholders with actual values
sed -i "s/DOMAIN_PLACEHOLDER/${DOMAIN}/g" "$DEFAULT_CONF"
sed -i "s/BACKEND_PORT_PLACEHOLDER/${BACKEND_PORT}/g" "$DEFAULT_CONF"

# Ensure symlink in sites-enabled exists
if [ ! -f /etc/nginx/sites-enabled/default ]; then
    ln -sf "$DEFAULT_CONF" /etc/nginx/sites-enabled/default
fi

# 6. Test Nginx Configuration
echo "[4/5] Testing Nginx syntax..."
nginx -t

# 7. Reload Nginx
echo "[5/5] Enabling and reloading Nginx service..."
systemctl enable nginx
systemctl reload nginx

echo ""
echo "=========================================================="
echo " [SUCCESS] Nginx is configured and running on Port 80!"
echo "=========================================================="
echo "Route 1: http://${DOMAIN} and http://www.${DOMAIN} -> http://localhost:${FRONTEND_PORT}"
echo "Route 2: http://api.${DOMAIN} -> http://localhost:${BACKEND_PORT}"
echo ""
echo "--- Next Step: Port 443 SSL Setup (Certbot) ---"
echo "When your DNS A records point to this EC2 public IP, run:"
echo "  sudo apt install -y certbot python3-certbot-nginx"
echo "  sudo certbot --nginx -d ${DOMAIN} -d www.${DOMAIN} -d api.${DOMAIN}"
echo "=========================================================="
