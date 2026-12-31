#!/usr/bin/env bash
# Deploy da Jornada TC em uma VM (EC2) com PM2.
# Execute a partir da raiz do projeto em /opt/jornada-tc:  bash deploy/scripts/deploy.sh
set -euo pipefail

APP_DIR=/opt/jornada-tc
cd "$APP_DIR"

echo "== 1. Carregando .env =="
if [ -f .env ]; then
  set -a; . ./.env; set +a
else
  echo "Aviso: .env não encontrado; copie deploy/.env.example e preencha."
fi

echo "== 2. Dependências de produção =="
npm ci --omit=dev

echo "== 3. Subindo/religando com PM2 =="
pm2 startOrReload deploy/pm2/ecosystem.config.js
pm2 save
pm2 startup systemd -u "$USER" --hp "$HOME" | tail -3 || true

echo "== 4. Nginx =="
sudo nginx -t
sudo systemctl reload nginx

cat <<'FIM'

Deploy concluído. Teste:
  curl http://127.0.0.1:3000/api/health
  curl http://127.0.0.1:3000/
Depois abra o domínio/apontamento no navegador e confirme:
  /  (alunos)  /professor.html  /admin.html  /suporte.html
FIM
