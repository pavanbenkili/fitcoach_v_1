#!/usr/bin/env bash
# One-time setup of FitCoach on a fresh Ubuntu 22.04/24.04 EC2 instance.
# Run:  sudo bash ec2-setup.sh        (optional: BRANCH=main PUBLIC_URL=https://your.domain)
set -euo pipefail

if [ "$(id -u)" -ne 0 ]; then echo "Run with sudo: sudo bash $0"; exit 1; fi

REPO_URL="${REPO_URL:-https://github.com/pavanbenkili/fitcoach_v_1.git}"
BRANCH="${BRANCH:-main}"
APP_DIR=/opt/fitcoach
DATA_DIR=/var/lib/fitcoach
APP_USER="${SUDO_USER:-ubuntu}"

echo "==> Packages (nginx, git, Node 22)"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y nginx git curl ca-certificates openssl
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 20 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi

echo "==> 2 GB swap (small instances run out of memory while building Next.js)"
if ! swapon --show | grep -q .; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  grep -q '/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

echo "==> Public address"
if [ -z "${PUBLIC_URL:-}" ]; then
  TOKEN=$(curl -fsS -X PUT http://169.254.169.254/latest/api/token -H 'X-aws-ec2-metadata-token-ttl-seconds: 60' || true)
  IP=$(curl -fsS -H "X-aws-ec2-metadata-token: $TOKEN" http://169.254.169.254/latest/meta-data/public-ipv4 || true)
  [ -n "$IP" ] || { echo "Could not detect public IP. Re-run with PUBLIC_URL=http://YOUR_IP"; exit 1; }
  PUBLIC_URL="http://$IP"
fi
echo "    $PUBLIC_URL"

echo "==> Code ($BRANCH)"
if [ -d "$APP_DIR/.git" ]; then
  git -C "$APP_DIR" fetch origin "$BRANCH" && git -C "$APP_DIR" checkout "$BRANCH" && git -C "$APP_DIR" pull --ff-only origin "$BRANCH"
else
  git clone --branch "$BRANCH" "$REPO_URL" "$APP_DIR"
fi
mkdir -p "$DATA_DIR"
chown -R "$APP_USER":"$APP_USER" "$APP_DIR" "$DATA_DIR"

echo "==> Backend settings"
ENV_FILE="$APP_DIR/backend/.env"
if [ ! -f "$ENV_FILE" ]; then
  cat > "$ENV_FILE" <<ENV
NODE_ENV=production
PORT=4000
FRONTEND_URL=$PUBLIC_URL
JWT_SECRET=$(openssl rand -hex 32)
DATABASE_URL=$DATA_DIR/fitcoach.db
ANTHROPIC_API_KEY=
ANTHROPIC_MODEL=claude-sonnet-5-5
ENV
  chown "$APP_USER":"$APP_USER" "$ENV_FILE"; chmod 600 "$ENV_FILE"
else
  echo "    $ENV_FILE already exists, keeping it"
fi

echo "==> Build"
sudo -u "$APP_USER" bash -c "cd $APP_DIR/backend && npm ci && npm run build"
sudo -u "$APP_USER" bash -c "cd $APP_DIR/frontend && npm ci && NEXT_PUBLIC_API_URL=/api npm run build"

echo "==> Services"
sed "s/__APP_USER__/$APP_USER/g" "$APP_DIR/deploy/fitcoach-backend.service"  > /etc/systemd/system/fitcoach-backend.service
sed "s/__APP_USER__/$APP_USER/g" "$APP_DIR/deploy/fitcoach-frontend.service" > /etc/systemd/system/fitcoach-frontend.service
cp "$APP_DIR/deploy/nginx-fitcoach.conf" /etc/nginx/sites-available/fitcoach
ln -sf /etc/nginx/sites-available/fitcoach /etc/nginx/sites-enabled/fitcoach
rm -f /etc/nginx/sites-enabled/default
systemctl daemon-reload
systemctl enable --now fitcoach-backend fitcoach-frontend
nginx -t && systemctl reload nginx

echo
echo "Done. Open: $PUBLIC_URL"
echo "Register the FIRST account yourself right away - it becomes the admin."
echo "AI coach (optional): add ANTHROPIC_API_KEY to $ENV_FILE then: sudo systemctl restart fitcoach-backend"
