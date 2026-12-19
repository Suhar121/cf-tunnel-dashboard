# 🚀 Standalone EC2 Nginx Configuration (Phase 4)

This folder contains the complete, self-contained configuration and deployment script for **Phase 4: Configure Nginx** on an AWS EC2 instance running Ubuntu 22.04 or 24.04 LTS.

> 🔒 **100% Cloudflare-Free**: This setup connects directly to public internet traffic via standard DNS `A` records and Let's Encrypt SSL/TLS. No tunnels, agents, or Cloudflare proxies are used.

---

## 📋 Architecture Overview

- **Port 80 (HTTP) & Port 443 (HTTPS)** ➔ Handled by Nginx reverse proxy.
- `example.com` & `www.example.com` ➔ Reverse proxied to `http://localhost:3000` (Next.js / Frontend).
- `api.example.com` ➔ Reverse proxied to `http://localhost:8000` (API / Backend, configurable).
- **SSL/TLS**: Issued and auto-renewed directly on EC2 using Let's Encrypt (`certbot`).

---

## ⚡ Option A: Quick Automated Setup (1-Command)

1. Copy [`setup-nginx.sh`](./setup-nginx.sh) to your EC2 instance.
2. Run with your domain and backend port:
   ```bash
   # Syntax: sudo ./setup-nginx.sh <DOMAIN> <BACKEND_PORT>
   chmod +x setup-nginx.sh
   sudo ./setup-nginx.sh example.com 8000
   ```
   *(If you omit arguments, it defaults to `example.com` and port `8000`)*

---

## 🛠️ Option B: Manual Step-by-Step Execution

### Step 12: Install Nginx on EC2
```bash
sudo apt update
sudo apt install -y nginx
sudo systemctl enable nginx
sudo systemctl start nginx
```

### Step 13, 14, 15: Configure Reverse Proxy Routes
1. Edit `/etc/nginx/sites-available/default`:
   ```bash
   sudo nano /etc/nginx/sites-available/default
   ```
2. Paste the contents from [`nginx-default.conf`](./nginx-default.conf) (replacing `example.com` with your domain).
3. Ensure the symlink exists:
   ```bash
   sudo ln -sf /etc/nginx/sites-available/default /etc/nginx/sites-enabled/default
   ```

### Step 16: Test & Reload
```bash
# Check syntax
sudo nginx -t

# Reload service
sudo systemctl reload nginx
```

### Step 13 (Continued): Enable SSL on Port 443 with Certbot
Once your DNS `A` records for `example.com`, `www.example.com`, and `api.example.com` point to your EC2 IP:
```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d example.com -d www.example.com -d api.example.com
```

---

## 🔍 Verification Commands

Test that the reverse proxy is responding on your EC2 instance:

```bash
# 1. Check service status
sudo systemctl is-active nginx

# 2. Test syntax
sudo nginx -t

# 3. Test frontend routing (simulating Host header)
curl -I -H "Host: example.com" http://127.0.0.1
curl -I -H "Host: www.example.com" http://127.0.0.1

# 4. Test backend subdomain routing
curl -I -H "Host: api.example.com" http://127.0.0.1
```
