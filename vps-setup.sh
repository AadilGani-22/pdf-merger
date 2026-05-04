#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────
#  VPS one-time setup script for pdf-merger
#  Run as root (or with sudo) on a fresh Ubuntu 22.04 / 24.04 VPS
#
#  Usage:
#    curl -fsSL https://raw.githubusercontent.com/YOU/REPO/main/vps-setup.sh | bash
#  Or:
#    chmod +x vps-setup.sh && sudo ./vps-setup.sh
# ─────────────────────────────────────────────────────────────
set -euo pipefail

DEPLOY_DIR="/opt/pdf-merger"
DEPLOY_USER="deploy"          # non-root user the app runs as
GITHUB_OWNER="${1:-}"         # pass your GitHub username as $1

# ── 1. Ensure running as root ─────────────────────────────────
if [[ $EUID -ne 0 ]]; then
  echo "Please run as root or with sudo." && exit 1
fi

echo "▶ Installing Docker..."
if ! command -v docker &>/dev/null; then
  curl -fsSL https://get.docker.com | sh
  systemctl enable --now docker
else
  echo "  Docker already installed — skipping."
fi

# ── 2. Create a dedicated deploy user ────────────────────────
if ! id "$DEPLOY_USER" &>/dev/null; then
  echo "▶ Creating user '$DEPLOY_USER'..."
  useradd -m -s /bin/bash "$DEPLOY_USER"
  usermod -aG docker "$DEPLOY_USER"
else
  echo "▶ User '$DEPLOY_USER' already exists — ensuring docker group..."
  usermod -aG docker "$DEPLOY_USER"
fi

# ── 3. Create app directory ───────────────────────────────────
echo "▶ Creating $DEPLOY_DIR..."
mkdir -p "$DEPLOY_DIR"
chown "$DEPLOY_USER:$DEPLOY_USER" "$DEPLOY_DIR"

# ── 4. Write docker-compose.yml from repo ────────────────────
if [[ -z "$GITHUB_OWNER" ]]; then
  read -rp "Enter your GitHub username: " GITHUB_OWNER
fi

echo "▶ Writing docker-compose.yml..."
cat > "$DEPLOY_DIR/docker-compose.yml" <<EOF
services:
  web:
    image: ghcr.io/${GITHUB_OWNER}/pdf-merger:latest
    restart: unless-stopped
    ports:
      - "80:5001"
    environment:
      - FLASK_ENV=production
    mem_limit: 512m
    mem_reservation: 128m
EOF
chown "$DEPLOY_USER:$DEPLOY_USER" "$DEPLOY_DIR/docker-compose.yml"

# ── 5. Set up SSH for GitHub Actions ─────────────────────────
echo "▶ Setting up SSH authorized_keys for GitHub Actions..."
SSH_DIR="/home/$DEPLOY_USER/.ssh"
mkdir -p "$SSH_DIR"
chmod 700 "$SSH_DIR"
touch "$SSH_DIR/authorized_keys"
chmod 600 "$SSH_DIR/authorized_keys"
chown -R "$DEPLOY_USER:$DEPLOY_USER" "$SSH_DIR"

echo ""
echo "════════════════════════════════════════════════════════"
echo " Setup complete!"
echo ""
echo " Next steps:"
echo ""
echo " 1. Generate an SSH key pair ON YOUR LOCAL MACHINE:"
echo "      ssh-keygen -t ed25519 -C 'github-actions' -f ~/.ssh/github_actions_deploy"
echo ""
echo " 2. Copy the PUBLIC key to this VPS:"
echo "      ssh-copy-id -i ~/.ssh/github_actions_deploy.pub ${DEPLOY_USER}@<VPS_IP>"
echo "    Or manually append it to:"
echo "      /home/${DEPLOY_USER}/.ssh/authorized_keys"
echo ""
echo " 3. Add these 4 secrets to your GitHub repo"
echo "    (Settings → Secrets → Actions):"
echo ""
echo "      VPS_HOST   →  <your VPS IP or domain>"
echo "      VPS_USER   →  ${DEPLOY_USER}"
echo "      VPS_SSH_KEY →  (paste contents of ~/.ssh/github_actions_deploy)"
echo "      CR_PAT      →  GitHub PAT with read:packages scope"
echo "                     github.com/settings/tokens → Generate new token (classic)"
echo "                     Scopes: ✓ read:packages"
echo ""
echo " 4. Push to main — the pipeline will deploy automatically."
echo "════════════════════════════════════════════════════════"
