# Implantação na AWS (+ backup Oracle) — Jornada TC

Guia para colocar o backend Node.js no ar na AWS e manter os dados seguros no
Oracle Cloud. Os aplicativos (PWA, desktop Electron e futuro Flutter) são
apenas clientes que falam com este servidor pela URL pública.

```
 Flutter / PWA / Electron  ──HTTPS + WebSocket──►  EC2 (Node + PM2 + Nginx)
                                                          │
                                                  PostgreSQL (local ou RDS)
                                                          │ noite
                                                  dump ──► Oracle Object Storage
```

## 1. Decisões importantes antes de começar

- **Uma única instância de app.** As sessões de professor/admin/suporte hoje
  ficam em memória do processo; com várias instâncias atrás de balanceador,
  o login cairia de uma para outra. Comece com 1 VM; quando crescer, troque
  as sessões por JWT/Redis (item 11).
- **Banco PostgreSQL** é o único estado que importa. Existe localmente na VM
  (mais barato) ou no RDS (mais gerenciado).
- **WebSocket (bate-papo/editor)** passa pelo Nginx com os cabeçalhos de
  Upgrade já prontos em `nginx/nginx.conf`.
- **HTTPS recomendado** (cookies `SameSite=Lax`, PWA seguro, iOS). Sem
  domínio, a VM responde por HTTP; não use assim em turma real.

## 2. Pré-requisitos

- Conta AWS com os créditos/free tier; usuário com permissão de criar EC2,
  Security Group e (opcionalmente) RDS.
- Código no GitHub (a pasta `source/` já tem `.gitignore` que exclui
  `node_modules`).
- Domínio (ex.: no Registro.br/Cloudflare) apontando para o IP da VM —
  opcional no teste, necessário em produção.

## 3. Opção A — EC2 Ubuntu + PM2 + Nginx + PostgreSQL local (recomendado)

### 3.1 Criar a VM

1. Console AWS → **EC2 → Launch instances**:
   - AMI: **Ubuntu 24.04 LTS x86**, tipo **t3.micro** (Free Tier elegível).
   - Key pair: baixe e guarde a chave `.pem` (ou use senha/SSM).
   - Security Group: liberar **22** (seu IP), **80** e **443** (0.0.0.0/0).
   - Storage: 20 GB gp3 (dentro do limite Free Tier).
2. Elástico IP (Elastic IP) para o endereço não mudar ao reiniciar.
3. Conectar:
   ```bash
   ssh -i sua-chave.pem ubuntu@IP-DA-VM
   ```

### 3.2 Preparar o sistema

```bash
git clone https://github.com/usuario/jornada-tc.git /tmp/jornada-tc
sudo bash /tmp/jornada-tc/deploy/scripts/ec2-setup-ubuntu.sh
sudo mv /tmp/jornada-tc /opt/jornada-tc   # ou rsync direto
sudo chown -R ubuntu:ubuntu /opt/jornada-tc
```

### 3.3 Banco local (Postgres na mesma VM)

```bash
sudo -u postgres psql <<'SQL'
CREATE USER jornada WITH PASSWORD 'trocar-senha-forte';
CREATE DATABASE jornada OWNER jornada;
SQL
```

### 3.4 Variáveis

```bash
cd /opt/jornada-tc
cp deploy/.env.example .env
nano .env
```
Preencha `DATABASE_URL=postgres://jornada:trocar-senha-forte@127.0.0.1:5432/jornada`,
`ADMIN_*`, `SUPPORT_*`, `CORS_ORIGINS` e salve.

### 3.5 Subir o app

```bash
bash deploy/scripts/deploy.sh
pm2 status
```

### 3.6 Nginx + HTTPS

```bash
sudo cp deploy/nginx/nginx.conf /etc/nginx/sites-available/jornada-tc
sudo nano /etc/nginx/sites-available/jornada-tc   # troque o server_name
sudo ln -sf /etc/nginx/sites-available/jornada-tc /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d jornada-tc.seudominio.com.br
```

## 4. Opção B — Docker Compose (teste rápido em uma VM)

```bash
sudo apt install -y docker.io docker-compose-plugin
cd /opt/jornada-tc
cp deploy/.env.example .env   # ajuste; o compose sobe o db internamente
sudo docker compose --env-file .env up -d --build
```
O app escuta em `127.0.0.1:3000`; aponte o Nginx (3.6) para ele.

## 5. Opção C — RDS PostgreSQL gerenciado

1. **RDS → Create database → Standard Create → PostgreSQL 16**, template
   Free Tier (db.t4g.micro, armazenamento gp3 20 GB, credenciais master).
2. Segurança: o Security Group do RDS aceita a porta 5432 apenas do SG da EC2.
3. Copie a **URI** do RDS e ponha em `DATABASE_URL` no `.env`; reinicie com
   `pm2 reload jornada-tc`.
4. As tabelas são criadas automaticamente no primeiro boot (não rode o
   `db/schema.sql` manualmente; ele é só referência).

## 6. Variáveis de ambiente (resumo)

| Variável | Obrigatória | Observação |
|---|---|---|
| `DATABASE_URL` | Produção | URI do Postgres (local ou RDS) |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Sim | Admin provisório criado no boot; troque depois |
| `SUPPORT_KEY` | Recomendada | Segredo de cadastro de admins |
| `SUPPORT_USER` / `SUPPORT_PASSWORD` | Sim para a `/suporte.html` | Senha forte |
| `CORS_ORIGINS` | Se houver PWA/site externo | URLs separadas por vírgula |
| `AI_API_KEY` / `AI_API_BASE` / `AI_MODEL` | Não | Vazio = IA local gratuita |
| `PORT` | Não | Padrão 3000 |
| `ALLOW_SUBMIT_WITHOUT_EMAIL` | Só testes | Remover em produção |

## 7. Verificação no ar

```bash
curl http://127.0.0.1:3000/api/health        # deve responder JSON ok
curl -I http://127.0.0.1:3000/               # 200
```
No navegador, na URL pública:
- `/` (aluno), `/professor.html`, `/admin.html`, `/suporte.html`
- Cadastre um professor de teste, crie um trabalho e abra duas abas de
  aluno para confirmar o bate-papo em tempo real (WebSocket passando pelo
  Nginx).
- Primeiro envio de trabalho exige ativação do e-mail FormSubmit no endereço
  do professor (um clique).

## 8. Custos (referência; confira no console antes de criar)

- **EC2 t3.micro / t2.micro:** Free Tier 750 h/mês por 12 meses (uma VM
  ligada o mês inteiro cabe no limite); acima disso, os créditos cobrem.
- **RDS db.t4g.micro:** Free Tier 750 h/mês por 12 meses + 20 GB de
  armazenamento.
- **Oracle Object Storage:** 20 GB Always Free, sem prazo de fatura — é o
  destino do backup (ver `backup/README.md`).
- Certifique-se de apagar recursos não usados (volumes, elastic IP parado,
  snapshots) para não gerar cobrança inesperada.

## 9. Backup e contingência

Ver `backup/README.md`: dump noturno para o bucket Oracle, teste de restore e
passo a passo para subir uma reserva na Oracle caso a AWS saia do ar.

## 10. Atualizações de versão

```bash
cd /opt/jornada-tc
git pull
npm ci --omit=dev
pm2 reload jornada-tc
sudo systemctl reload nginx
```

## 11. Limitações atuais e próximos passos

- Sessões em memória → **1 instância** por enquanto; para escalar, migrar
  autenticação para JWT e colocar sessões/estado de tempo real no Redis.
- Backup do banco cobre dados; arquivos de logo da escola enviados na área de
  suporte ficam no sistema de arquivos da VM (em uma versão futura, enviar
  para o Object Storage da Oracle/S3 também).
- E-mail usa FormSubmit (externo); em volume grande, trocar por um provider
  próprio (SES da AWS encaixa nos créditos).
- Quando o app Flutter existir, ele chamará exatamente estas rotas `/api/*`;
  o CORS já foi preparado para aceitá-lo.
