#!/usr/bin/env bash
# Deploy the latest code:  sudo bash /opt/fitcoach/deploy/update.sh   (optional: BRANCH=main)
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "Run with sudo"; exit 1; }
APP_DIR=/opt/fitcoach
BRANCH="${BRANCH:-main}"
APP_USER=$(stat -c %U "$APP_DIR")
sudo -u "$APP_USER" bash -c "cd $APP_DIR && git fetch origin $BRANCH && git checkout $BRANCH && git pull --ff-only origin $BRANCH"
sudo -u "$APP_USER" bash -c "cd $APP_DIR/backend && npm ci && npm run build"
if [ -f /etc/systemd/system/fitcoach-frontend.service ]; then
  sudo -u "$APP_USER" bash -c "cd $APP_DIR/frontend && npm ci && NEXT_PUBLIC_API_URL=/api npm run build"
  systemctl restart fitcoach-frontend
fi
systemctl restart fitcoach-backend
echo "Updated."
