#!/usr/bin/env bash
# NEXUS Linux dev/gamedev workstation setup (Ubuntu 24.04). Run as root via Azure Run Command.
set -u
export DEBIAN_FRONTEND=noninteractive
log(){ echo "[$(date +%H:%M:%S)] $*"; }

log "Updating"
apt-get update -y && apt-get upgrade -y

log "Desktop + remote desktop (XFCE + xrdp)"
apt-get install -y xfce4 xfce4-goodies xrdp dbus-x11 firefox
echo "xfce4-session" > /etc/skel/.xsession
for h in /home/*; do echo "xfce4-session" > "$h/.xsession"; chown "$(basename "$h")": "$h/.xsession" 2>/dev/null; done
adduser xrdp ssl-cert || true
systemctl enable --now xrdp

log "Core dev tools"
apt-get install -y git curl wget unzip p7zip-full build-essential cmake python3 python3-pip python3-venv \
  default-jdk htop neovim tmux ffmpeg

log "Node.js 22"
curl -fsSL https://deb.nodesource.com/setup_22.x | bash - && apt-get install -y nodejs

log "VS Code"
wget -qO /tmp/code.deb "https://code.visualstudio.com/sha/download?build=stable&os=linux-deb-x64" && apt-get install -y /tmp/code.deb

log "Wine (run Windows apps) + winetricks"
dpkg --add-architecture i386
mkdir -pm755 /etc/apt/keyrings
wget -qO /etc/apt/keyrings/winehq-archive.key https://dl.winehq.org/wine-builds/winehq.key
wget -qNP /etc/apt/sources.list.d/ https://dl.winehq.org/wine-builds/ubuntu/dists/noble/winehq-noble.sources
apt-get update -y && (apt-get install -y --install-recommends winehq-stable || apt-get install -y wine64 wine32)
apt-get install -y winetricks

log "Docker"
apt-get install -y docker.io docker-compose-v2 && systemctl enable --now docker
for h in /home/*; do usermod -aG docker "$(basename "$h")" 2>/dev/null; done

log "Game dev + art + audio"
apt-get install -y blender krita gimp inkscape audacity lmms love tiled
snap install godot-4 2>/dev/null || true
snap install blockbench 2>/dev/null || true
snap install pixelorama 2>/dev/null || true

mkdir -p /opt/GameDev && cd /opt/GameDev
log "raylib + SGDK sources"
git clone --depth 1 https://github.com/raysan5/raylib.git 2>/dev/null || true
git clone --depth 1 https://github.com/Stephane-D/SGDK.git 2>/dev/null || true
log "GB Studio"
url=$(curl -s https://api.github.com/repos/chrismaltby/gb-studio/releases/latest | grep -o 'https://[^"]*\.deb' | head -1)
[ -n "$url" ] && wget -qO /tmp/gbstudio.deb "$url" && apt-get install -y /tmp/gbstudio.deb || true
chmod -R a+rwX /opt/GameDev

log "DONE. Connect with Remote Desktop to this VM's IP, port 3389, user mark."
