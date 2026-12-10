#!/usr/bin/env node
// Cadastro de administrador pela equipe de suporte (requer SUPPORT_KEY configurada no servidor).
//
// Uso local:
//   SUPPORT_KEY=chave-secreta BASE_URL=http://localhost:3100 \
//   node scripts/criar-admin.js admin@suporte.com 'NovaSenha1!'
//
// Uso no Render (substitua pela URL da aplicação):
//   SUPPORT_KEY=chave BASE_URL=https://seu-app.onrender.com \
//   node scripts/criar-admin.js admin@suporte.com 'NovaSenha1!'

const base = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
const supportKey = process.env.SUPPORT_KEY;
const email = process.argv[2];
const password = process.argv[3];

if (!supportKey) {
  console.error('Defina a variável SUPPORT_KEY (igual à configurada no servidor).');
  process.exit(1);
}
if (!email || !password) {
  console.error('Uso: node scripts/criar-admin.js <email> <senha-provisória>');
  process.exit(1);
}

(async () => {
  const response = await fetch(`${base}/api/support/admins`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-support-key': supportKey },
    body: JSON.stringify({ email: email.toLowerCase(), password })
  });
  const data = await response.json().catch(() => ({}));
  if (response.ok && data.ok) {
    console.log('✔ Administrador cadastrado:', email);
  } else {
    console.error('✖ Erro:', data.error || `HTTP ${response.status}`);
    process.exit(1);
  }
})();
