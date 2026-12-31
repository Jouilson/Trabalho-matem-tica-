# Backup e contingência — Oracle Cloud (Always Free)

Objetivo: depois que os créditos da AWS expirarem (ou se a AWS cair), os
dados não se perdem. O Oracle Free Tier não tem prazo de fatura para os
recursos Always Free e oferece bucket de objeto sem custo.

## Recursos Always Free utilizáveis

- **Object Storage:** até 20 GB (Standard, bucket de uma região).
- **Compute:** até 2 VMs AMD (1/8 OCPU, 1 GB) ou ARM Ampere A1 (até 4 OCPU,
  24 GB) — uma pode servir de app reserva.
- Autonomous Database (opcional, 20 GB) — não necessário se usarmos PostgreSQL.

> Criação de conta: o Oracle pede cartão para verificar identidade; não cobra
> nos recursos Always Free. Algumas regiões ficam sem capacidade de ARM; use
> a VM AMD ou tente outra região.

## 1. Criar o bucket no Oracle Console

1. Console → **Storage → Buckets → Create Bucket** (nome: `jornada-backups`,
   caminho `backups/jornada/`, sem versionamento por enquanto).
2. Criar um usuário dedicado para backup: **Identity → Users → Create**.
3. Anexar a política (Grupos → Policy):

```
Allow group jornada-admins to manage objects in bucket jornada-backups
Allow group jornada-admins to inspect buckets in tenancy
```

4. Nesse usuário: **API Keys → Add Key**, baixe a chave privada e o
   fingerprint; monte `~/.oci/config` na EC2 seguindo o modelo exibido.

## 2. Instalar o OCI CLI na EC2

```bash
bash -c "$(curl -L https://raw.githubusercontent.com/oracle/oci-cli/master/scripts/install/install.sh)"
# reinicie o shell e valide:
oci os bucket get -ns SEU_NAMESPACE -bn jornada-backups
```

## 3. Variáveis e cron

Crie `/etc/jornada-backup.env` (donos `root:root`, permissão 600):

```env
PGHOST=127.0.0.1
PGPORT=5432
PGUSER=jornada
PGDATABASE=jornada
PGPASSWORD=senha-do-postgres
OCI_NAMESPACE=seu-namespace-de-tenancy
OCI_BUCKET=jornada-backups
OCI_PREFIX=backups/jornada
```

Cron diário às 03:15 (`sudo crontab -e` root):

```cron
15 3 * * * set -a; . /etc/jornada-backup.env; set +a; /opt/jornada-tc/deploy/backup/pg_backup_oracle.sh >> /var/log/jornada-backup.log 2>&1
```

## 4. Testar restauração (obrigatório antes de confiar no backup)

```bash
set -a; . /etc/jornada-backup.env; set +a
./deploy/backup/pg_restore.sh list
./deploy/backup/pg_restore.sh latest   # restaura em uma base de teste
```

Confirme tabelas e alguns registros; depois aponte uma instância de teste
para essa base e entre como um aluno/professor de exemplo.

## 5. Contingência (se a AWS sair do ar)

1. Suba uma VM Oracle Always Free, instale Node 22 + PostgreSQL (igual ao
   `ec2-setup-ubuntu.sh`).
2. Restaure o dump mais recente (`pg_restore.sh latest`).
3. Suba o app com as mesmas variáveis (ajuste `DATABASE_URL` local).
4. Troque o DNS/endereço do PWA e dos apps para a VM da Oracle.

## Observações

- O bucket também pode receber o envio por API S3-compatível (Rclone) se o
  OCI CLI não for desejado; o roteiro acima usa o cliente oficial.
- Mantenha pelo menos um restore prático a cada mês; backup sem teste não é
  backup.
- Dados de sessão (cookies `prof_token` etc.) ficam em memória e não vão ao
  banco; após restore, todos fazem login novamente — comportamento normal.
