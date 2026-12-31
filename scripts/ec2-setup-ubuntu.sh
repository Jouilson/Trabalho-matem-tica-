#!/usr/bin/env bash
# Prepara uma EC2 Ubuntu 22.04/24.04 (t3.micro, Free Tier) para a Jornada TC.
# Como usuário com sudo (ex.: ubuntu):  bash deploy/scripts/ec2-setup-ubuntu.sh
set -euo pipefail

SUDO="sudo"
echo "== 1. Atualizando pacotes =="
$SUDO apt-get update -y
$SUDO apt-get upgrade -y

echo "== 2. Node.js 22 (NodeSource) =="
if ! command -v node >/dev/null || [ "$(node -v | cut -d. -f1 | tr -d v)" -lt 18 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | $SUDO -E bash -
  $SUDO apt-get install -y nodejs
fi
node -v; npm -v

echo "== 3. Ferramentas e serviços =="
$SUDO apt-get install -y nginx git postgresql postgresql-contrib \
  certbot python3-certbot-nginx ufw rsync

echo "== 4. PM2 (gerente do processo Node) =="
$SUDO npm install -g pm2

echo "== 5. Firewall (security group da AWS já deve liberar 22, 80, 443) =="
$SUDO ufw allow OpenSSH
$SUDO ufw allow 'Nginx Full'
$SUDO ufw --force enable

echo "== 6. Pasta da aplicação =="
$SUDO mkdir -p /opt/jornada-tc
$SUDO chown -R "$USER:$USER" /opt/jornada-tc

cat <<'FIM'

Pronto! Próximos passos na máquina:
  1. Enviar o código para /opt/jornada-tc (git clone ou rsync).
  2. Copiar deploy/.env.example para /opt/jornada-tc/.env e preencher.
  3. Em /opt/jornada-tc:  bash deploy/scripts/deploy.sh
  4. Configurar deploy/nginx/nginx.conf com seu domínio e:
       sudo ln -s /etc/nginx/sites-available/jornada-tc /etc/nginx/sites-enabled/
       sudo nginx -t && sudo systemctl reload nginx
  5. HTTPS: sudo certbot --nginx -d jornada-tc.seudominio.com.br
  6. Criar o banco Postgres local ou usar RDS (ver deploy/README.md).
FIM
