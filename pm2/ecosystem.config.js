// PM2 — gerenciador de processo do Node na EC2.
// Uso: pm2 startOrReload deploy/pm2/ecosystem.config.js && pm2 save
// O aplicativo não depende do pacote dotenv; este arquivo lê /opt/jornada-tc/.env
// e injeta as variáveis no processo do app.

const fs = require('fs');
const path = require('path');

const envPath = path.join(__dirname, '..', '..', '.env');
const appEnv = {};

if (fs.existsSync(envPath)) {
  for (const rawLine of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    const separator = line.indexOf('=');
    if (separator < 0) continue;

    const key = line.slice(0, separator).trim();
    let value = line.slice(separator + 1).trim();

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    appEnv[key] = value;
  }
}

module.exports = {
  apps: [
    {
      name: 'jornada-tc',
      cwd: '/opt/jornada-tc',
      script: 'server.js',
      instances: 1,              // uma instância: as sessões atuais ficam em memória
      autorestart: true,
      max_restarts: 10,
      listen_timeout: 8000,
      env: {
        NODE_ENV: 'production',
        PORT: '3000',
        ...appEnv
      }
    }
  ]
};
