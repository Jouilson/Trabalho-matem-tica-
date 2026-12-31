# Jornada de Trabalhos Colaborativa 🎒📚

Plataforma escolar em tempo real (Node.js + Express + Socket.io + PostgreSQL) com três áreas:

- **Alunos** (`/`) — login/cadastro, escolha da disciplina e da equipe (uma única vez), trabalho colaborativo por equipes com editor, bate-papo e IA de apoio.
- **Professores** (`/professor.html`) — cadastro/login com senha forte, recuperação por e-mail, criador de trabalho que gera **3 exemplos com IA** para escolha, acompanhamento das equipes e recebimento dos envios por e-mail.
- **Administrador** (`/admin.html`) — login restrito, visão geral de todos os professores, trabalhos, equipes e conteúdos.

Cada disciplina tem sua própria página de trabalho em `public/trabalhos/`:
Português, Matemática, Geografia, História, Ética, Educação Física, Inglês, Espanhol, Ciências, Física, Biologia, Química, Oficina de Negócios e Artes.

---

## 1. Funcionalidades implementadas

### Alunos
- Tela de **login** com nome e série/ano; botão de entrar.
- Aluno não cadastrado é encaminhado para a **tela de cadastro** (nome completo, escola, série, e-mail); já cadastrado vai direto para a escolha do trabalho/disciplina.
- O aluno escolhe **uma única equipe**. Ao entrar novamente, é direcionado para a sua equipe e **não pode trocar de equipe**.
- O editor do trabalho **só é liberado quando a equipe atinge o número de integrantes** definido pelo professor; antes disso, a tela mostra o andamento e um botão de atualização.
- Páginas de trabalho por disciplina com: participantes da equipe, tema e subtema, dicas das 3 fases, botão **Salvar**, botão **Baixar PDF** e botão **Enviar ao Professor**.
- No topo de cada página de trabalho ficam a **data de início e a data de entrega**, com contagem de dias restantes.
- Ao clicar em enviar, aparece um **aviso**: o trabalho será concluído e salvo, mas **não poderá mais ser editado**, com o botão de confirmação "Sim, enviar para o professor". Após o envio, o editor trava e a equipe vê o status de concluído.
- Painel de **orientação de pesquisa** por fase: sem chave de IA usa as dicas locais da disciplina; com `AI_API_KEY` configurada, responde com a IA externa no contexto do tema e da equipe.

### Professor
- Login com **e-mail** (usado para receber os trabalhos) e **senha**; botão **Esqueci minha senha** (código de 6 dígitos enviado por e-mail, válido por 15 minutos).
- Tela de **cadastro**: nome completo, escola, disciplina, e-mail e senha. A senha deve ter **6 a 8 caracteres**, com pelo menos uma maiúscula, uma minúscula, um número e um caractere especial (validação no cliente e no servidor).
- Tela de **descrição do trabalho**: assunto, quantidade de equipes, integrantes por equipe, critérios de avaliação, data de início e data de entrega.
- Botão **Criar trabalho com IA**: o sistema gera **3 exemplos** (tema, subtema e 3 fases com pergunta e dica) e o professor escolhe um para criar o trabalho; as equipes são criadas automaticamente.
- As dicas seguem o modelo das fases:
  - **Fase 1 — Investigação:** pesquisar o tema com as próprias palavras (sem copiar e colar).
  - **Fase 2 — Cotidiano:** exemplos reais do dia a dia.
  - **Fase 3 — Solução/Projeto:** projeto aplicado da disciplina (cálculos, experimento, campanha, obra etc.).
- Painel com resumo dos trabalhos, equipes, integrantes e envios; visualização do texto, bate-papo e conversas com a IA de cada equipe.

### Administrador
- Login com e-mail e **senha provisória** cadastrada no banco de dados.
- Cadastro de administradores feito **apenas pela equipe de suporte** (chave `SUPPORT_KEY`); nenhum administrador se auto-cadastra pela interface.
- Acesso de leitura a todo o conteúdo: professores, trabalhos, equipes, textos, bate-papos e conversas com IA.

### Equipe de suporte (área reservada `/suporte.html`) — administrador master
- Página **isolada das três áreas públicas**: não há links para ela em `index.html`, `professor.html` ou `admin.html`, e o acesso é bloqueado para mecanismos de busca (`noindex, nofollow`).
- Login com **usuário e senha exclusivos** (`SUPPORT_USER` / `SUPPORT_PASSWORD`), cookie `HttpOnly` de 12h e **bloqueio de 15 minutos após 5 tentativas erradas** por usuário/IP.
- Visão total de leitura: resumo geral, professores, administradores, alunos, trabalhos, equipes, conteúdo textual, bate-papos e conversas do orientador.
- **Cadastra e remove administradores** (sempre deve sobrar pelo menos um administrador no app).
- **Identidade da escola:** nome da escola e logotipo (PNG/JPG/WEBP/SVG) aplicados automaticamente nas páginas públicas.
- **Painel de funções:** liga/desliga, por escolha marcada, cadastro e login de alunos, cadastro e recuperação de professores, entrada em equipes, edição do texto, envio do trabalho, assistente de IA, bate-papo e criação de trabalhos. O servidor rejeita a função desativada mesmo por chamada direta.
- **Zona de perigo:** apaga todos os alunos, professores, trabalhos, equipes, textos, bate-papos e conversas (exige digitar `APAGAR`); mantém administradores, identidade da escola e configurações das funções.

---

## 2. Estrutura do projeto

```
/
├─ server.js                 # API Express + Socket.io + regras de negócio
├─ lib/
│  ├─ store.js               # Dados: PostgreSQL (produção) ou memória (teste local)
│  └─ proposals.js           # Geração dos 3 exemplos (IA local) + opção IA externa
├─ db/schema.sql             # Referência das tabelas (criadas automaticamente no boot)
├─ scripts/criar-admin.js    # Cadastra admin pela equipe de suporte (SUPPORT_KEY)
└─ public/
   ├─ index.html             # Portal do aluno (login, cadastro, escolha de equipe)
   ├─ professor.html         # Painel do professor
   ├─ admin.html             # Administração geral
   ├─ suporte.html           # Área reservada da equipe de suporte (sem links públicos)
   ├─ css/app.css
   ├─ js/common.js, portal.js, trabalho.js, professor.js, admin.js, suporte.js
   └─ trabalhos/             # 14 páginas de disciplina (uma por matéria)
```

---

## 3. Execução local

```bash
npm install
npm start
```

- Sem `DATABASE_URL`, o servidor usa um **banco em memória** para testes (os dados somem ao reiniciar).
- Com `DATABASE_URL` configurado, usa PostgreSQL.
- Acesse: `http://localhost:3000/` (alunos), `/professor.html`, `/admin.html` e `/suporte.html` (equipe de suporte).

---

## 4. Variáveis de ambiente (Render)

| Variável | Obrigatória | Descrição |
|---|---|---|
| `DATABASE_URL` | Sim (Render) | String de conexão do PostgreSQL do Render. |
| `PORT` | Não | Render define automaticamente (padrão 3000 local). |
| `ADMIN_EMAIL` | Recomendada | E-mail do administrador provisório criado no primeiro boot. |
| `ADMIN_PASSWORD` | Recomendada | Senha provisória desse administrador (mude depois pelo painel de suporte). |
| `SUPPORT_KEY` | Recomendada | Segredo que libera o endpoint de cadastro de administradores via script/CLI da equipe de suporte. |
| `SUPPORT_USER` | Recomendada | Usuário exclusivo da página reservada de suporte (padrão `suporte`). |
| `SUPPORT_PASSWORD` | Obrigatória para a área | Senha exclusiva da equipe de suporte. Recomendado mínimo de 10 caracteres com maiúscula, minúscula, número e símbolo. Ausente: o login de `/suporte.html` fica indisponível. |
| `AI_API_KEY` | Não | Chave de IA compatível com OpenAI. Ausente: usa o gerador local de 3 exemplos e o orientador de pesquisa local (sem custo e sem provedor). |
| `AI_API_BASE` | Não | Base da IA externa (padrão `https://api.openai.com/v1`). |
| `AI_MODEL` | Não | Modelo (padrão `gpt-4o-mini`). |
| `ALLOW_SUBMIT_WITHOUT_EMAIL` | Não | `1` permite concluir o envio mesmo se o e-mail falhar em testes. |

### 4.1 Sobre a IA da plataforma (importante)

O app funciona em **dois modos de IA**, e a troca é feita só pelas variáveis acima, sem mudar código:

- **Modo local (padrão, sem nenhuma chave):** o servidor gera os 3 exemplos de trabalho com regras pedagógicas por disciplina e responde às perguntas dos alunos com orientações por fase (Investigação, Cotidiano, Solução/Projeto). Roda no Render gratuito, não depende de provedor externo e não tem custo por uso.
- **Modo IA externa (opcional):** quando `AI_API_KEY` está configurada, tanto a geração dos 3 exemplos do professor quanto o assistente de pesquisa dos alunos usam uma API compatível com OpenAI (OpenAI, Groq, OpenRouter, Gemini em endpoint compatível, etc.). Basta preencher `AI_API_KEY`, `AI_API_BASE` e `AI_MODEL` no Render; se a chamada falhar, o app cai automaticamente para o modo local.

> Este assistente de conversa (Dola) não oferece uma API pública com chave para ser embutida em uma aplicação publicada no Render, por isso não é possível ligar o app diretamente a ele; o modo local e o gancho para provedores externos foram mantidos justamente para cobrir essa necessidade.

### 4.2 Área reservada da equipe de suporte (`/suporte.html`)

- Endereço direto e **isolado das três áreas públicas**: não existe nenhum link para ela em `index.html`, `professor.html` ou `admin.html`, e a resposta traz `X-Robots-Tag: noindex, nofollow, noarchive`.
- Credenciais próprias e separadas dos logins de aluno, professor e administrador; cookie `HttpOnly`, `SameSite=Lax` (com `Secure` em HTTPS), sessão de 12 horas e comparação de senha em tempo constante.
- Proteções adicionais: **bloqueio de 15 minutos após 5 tentativas erradas** (por usuário e IP), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer` e cache `no-store` na página reservada. As respostas da API nunca devolvem senhas ou hashes.
- Visão total em **leitura**: resumo geral, professores, administradores, alunos, trabalhos, equipes, conteúdo textual, bate-papos e conversas do orientador. Como **administrador master**, a sessão também pode gerenciar administradores, marca, funções e limpeza de dados.
- **Identidade da escola:** no bloco "Identidade da escola", informe o nome e envie um logotipo (a imagem é reduzida para cerca de 180 px). Nome e logotipo aparecem no topo das páginas públicas; o nome também passa ao título da aba do navegador.
- **Funções controláveis:** no bloco "Controle das funções do app", marque ou desmarque e salve: cadastro de alunos, login de alunos, cadastro de professores, recuperação de senha do professor, entrada em equipes, edição e salvamento do texto, envio ao professor, assistente de pesquisa (IA), bate-papo da equipe e criação de trabalhos. Desativada, a interface mostra aviso e bloqueia o controle; o servidor também responde `403` a chamadas diretas.
- **Remover administrador:** botão "Remover" ao lado de cada administrador na página reservada; o último administrador do app nunca é removido.
- **Apagar todos os dados (zona de perigo):** digite `APAGAR` e confirme. Remove alunos, professores, trabalhos, equipes, textos, bate-papos e conversas; mantém administradores, nome/logotipo da escola e o estado das funções.
- Para testar localmente:

```bash
SUPPORT_USER=suporte SUPPORT_PASSWORD='UmaSenhaForte2026!' npm start
```

Abra `http://localhost:3000/suporte.html`.

Rotas master protegidas pela sessão de suporte:

| Rota | Método | Função |
|---|---|---|
| `/api/support/settings` | `GET` | Marca e funções atuais |
| `/api/support/settings` | `PUT` | Salvar nome da escola, logotipo e flags |
| `/api/support/admins/:email` | `DELETE` | Remover administrador (mantendo pelo menos um) |
| `/api/support/reset` | `POST` | Limpar dados; corpo `{"confirm":"APAGAR"}` |

### Cadastrar administrador pela equipe de suporte

Há três formas aceitas:

1. **Página reservada `/suporte.html`:** entre com `SUPPORT_USER` e `SUPPORT_PASSWORD` e use o formulário "Cadastrar administrador".
2. **Script de suporte**, com `SUPPORT_KEY` configurado no servidor:

```bash
SUPPORT_KEY=sua-chave \
BASE_URL=https://seu-app.onrender.com \
node scripts/criar-admin.js admin@suporte.com 'SenhaProvisoria1!'
```

3. **Chamada direta com a chave:**

```bash
curl -X POST https://seu-app.onrender.com/api/support/admins \
  -H "Content-Type: application/json" -H "x-support-key: sua-chave" \
  -d '{"email":"admin@suporte.com","password":"SenhaProvisoria1!"}'
```

---

## 5. E-mails (FormSubmit)

- Os trabalhos enviados e os códigos de recuperação de senha são entregues com o [FormSubmit](https://formsubmit.co) para o **e-mail do professor cadastrado**.
- No primeiro envio para cada novo e-mail de professor, o FormSubmit envia uma mensagem de ativação; basta clicar no link de confirmação uma vez.
- Não há envio de e-mail para os alunos; o cadastro deles usa apenas nome, escola, série e e-mail para identificação.

---

## 6. Deploy do zero: GitHub + Render

Pré-requisitos: conta no GitHub, conta no Render (mesmo e-mail do GitHub autoriza a conexão) e, no computador, o Git instalado. Não é preciso instalar Node no computador para publicar (só para testar localmente).

### 6.1 Preparar a pasta do projeto

1. Descompacte o zip entregue em uma pasta do computador. A raiz deve conter `server.js`, `package.json`, `public/`, `lib/`, `db/` e `scripts/`.
2. Não envie a pasta `node_modules/`: o `.gitignore` já exclui, e o Render roda `npm install` para recriá-la.
3. Mantenha a pasta de arquivos estáticos em letras minúsculas (`public/`). Se o envio pelo navegador do GitHub deixar `Public/` com letra maiúscula, o `server.js` atualizado aceita os dois nomes (`public` e `Public`), então não é necessário renomear os arquivos um a um.
4. (Opcional, só para testar antes de publicar) na pasta: `npm install` e `npm start`; abra `http://localhost:3000/`.

### 6.2 Criar o repositório no GitHub

No GitHub: **New repository** e deixe a tela de configuração exatamente assim:

| Campo | Configuração |
|---|---|
| **Choose visibility** | **Public** (recomendado) — Private também funciona, mas o Render precisa autorizar a conta do GitHub no primeiro acesso. |
| **Add README** | **Off** (o projeto já tem `README.md`; gerar outro causa conflito no envio). |
| **Add .gitignore** | **No .gitignore** (o projeto já tem `.gitignore`). |
| **Add license** | **No license** (opcional, não é preciso). |
| **Choose hash algorithm** | **SHA-1** (padrão, não altere). |

Toque em **Create repository** e copie a URL HTTPS do repositório (ex.: `https://github.com/usuario/jornada-trabalhos.git`).

### 6.3 Enviar o código para o GitHub

No terminal, dentro da pasta do projeto:

```bash
git init
git add .
git commit -m "Versao 2.0: alunos, professores, 14 disciplinas e administracao"
git branch -M main
git remote add origin https://github.com/usuario/jornada-trabalhos.git
git push -u origin main
```

Se o Git pedir identidade antes do commit:

```bash
git config user.name "Seu Nome"
git config user.email "seu-email@exemplo.com"
```

Se o GitHub pedir senha no push, use um **Personal Access Token** (GitHub → Settings → Developer settings → Tokens) no lugar da senha da conta, ou use o GitHub Desktop para fazer o push com interface.

> Sem Git, alternativa pelo navegador: no repositório vazio, **Add file → Upload files**, arraste a pasta inteira (o GitHub mantém os caminhos `public/js/...`, `lib/...` etc.) e clique em **Commit changes**. Para muitos arquivos, o Git/Desktop é mais seguro.

Confirme na aba **Code** que apareceram `server.js`, `package.json`, `package-lock.json`, `public/`, `lib/`, `db/` e `scripts/`.

### 6.4 Criar o PostgreSQL no Render

1. No Render: **New → Postgres**. Dê um nome (ex.: `jornada-db`), deixe o plano **Free** e crie.
2. Copie a **Internal Database URL** (string que começa com `postgres://`). Ela será usada na variável `DATABASE_URL` do Web Service.
3. As tabelas são criadas automaticamente na primeira inicialização do app; não é necessário executar `db/schema.sql` manualmente (ele serve apenas de referência/migração).

### 6.5 Criar o Web Service no Render

1. **New → Web Service** → autorize a conta do GitHub → selecione o repositório.
2. Configure:
   - **Language:** Node.js
   - **Branch:** `main`
   - **Build Command:** `npm install`
   - **Start Command:** `node server.js`
   - **Instance Type:** Free
3. Em **Environment**, adicione as variáveis:

| Variável | Valor |
|---|---|
| `DATABASE_URL` | Internal Database URL copiado do Postgres (SSL já tratado pelo servidor). |
| `ADMIN_EMAIL` | E-mail do administrador provisório do app (ex.: `admin@suporte.com`). |
| `ADMIN_PASSWORD` | Senha provisória forte desse administrador (anote; pode trocar depois). |
| `SUPPORT_KEY` | Segredo só da equipe de suporte, usado no script/curl de cadastro de administradores. |
| `SUPPORT_USER` | Usuário exclusivo da página `/suporte.html` (ex.: `suporte`). |
| `SUPPORT_PASSWORD` | Senha exclusiva e forte da equipe de suporte (não use a mesma de `ADMIN_PASSWORD`). |
| `AI_API_KEY` | Deixe **vazio** para usar a IA local; preencha depois se conectar uma IA compatível com OpenAI. |

4. Clique em **Create Web Service** e aguarde o build terminar; a URL pública aparecerá no topo (ex.: `https://jornada-trabalhos.onrender.com`).

### 6.6 Testar e terminar a configuração

1. Abra as quatro rotas na URL do Render: `/` (alunos), `/professor.html` (professores), `/admin.html` (administrador) e `/suporte.html` (equipe de suporte).
2. Cadastre o primeiro professor pela tela de cadastro (senha com 6–8 caracteres, maiúscula, minúscula, número e especial).
3. Para cadastrar administradores adicionais, use a própria página reservada `/suporte.html` (formulário na tela) ou, no computador com a pasta do projeto, o script abaixo:

```bash
SUPPORT_KEY="a-mesma-chave-do-Render" \
BASE_URL="https://seu-app.onrender.com" \
node scripts/criar-admin.js admin2@suporte.com 'NovaSenha1!'
```

4. **Primeiro envio de trabalho:** o FormSubmit exige um clique de ativação no e-mail do professor na primeira vez; depois disso os trabalhos chegam normalmente.
5. Observações do plano Free do Render: o Web Service "dorme" após inatividade e o primeiro acesso leva alguns segundos; o banco Free tem prazo de validade e deve ser acompanhado nas configurações do Render.

### 6.7 Testar sem deixar rastros (dados de teste)

**No computador (recomendado para testar tudo antes de usar de verdade):**

- Sem `DATABASE_URL`, o servidor usa **memória local**: ao parar e subir novamente, todos os alunos, professores, trabalhos e equipes somem.
- Com `ALLOW_SUBMIT_WITHOUT_EMAIL=1`, o botão **Enviar ao Professor** conclui o trabalho sem disparar e-mail:

```bash
ALLOW_SUBMIT_WITHOUT_EMAIL=1 \
ADMIN_EMAIL=admin@suporte.com ADMIN_PASSWORD='Admin123!' \
SUPPORT_KEY=sup48723 SUPPORT_USER=suporte SUPPORT_PASSWORD='SuporteTeste1!' npm start
```

- Abra `http://localhost:3000/`, `http://localhost:3000/professor.html`, `http://localhost:3000/admin.html` e `http://localhost:3000/suporte.html`; nada é gravado no banco do Render.

**Se os testes forem feitos direto no Render:**

1. Deixe `ALLOW_SUBMIT_WITHOUT_EMAIL=1` nas variáveis durante os testes para não enviar e-mails reais; remova essa variável e redeploy quando for usar de verdade.
2. Use sempre um e-mail fictício para o professor de teste.
3. Limpeza fácil: exclua o Postgres de teste, crie outro, troque `DATABASE_URL` e reinicie — as tabelas são criadas sozinhas e o administrador provisório é recriado pelas variáveis `ADMIN_EMAIL`/`ADMIN_PASSWORD`.
4. Limpeza por SQL, mantendo o banco (psql, pgAdmin ou similar):

```sql
TRUNCATE TABLE teams_v2, works, memberships, students, professors RESTART IDENTITY;
```

Essa limpeza mantém a tabela `admins`, então o login administrativo continua funcionando.

**No navegador:** use uma aba anônima para cada perfil (aluno, professor, administrador) e clique em **Sair** quando terminar; ao fechar a aba, os cookies e o `localStorage` com o aluno logado são apagados.

> A tabela antiga `teams(grade, name)` da versão anterior pode ser mantida no banco sem uso; a nova versão usa as tabelas descritas em `db/schema.sql` (`teams_v2`, `works`, `professors`, `students`, `memberships`, `admins`).

---

## 7. Regras de negócio importantes

- Um aluno pertence a **uma única equipe**; a troca é bloqueada no servidor.
- O conteúdo só é salvo/editado quando a equipe está completa e dentro do prazo.
- Após **Enviar ao Professor**, o trabalho é marcado como `finished`, o editor é travado e o e-mail é enviado ao professor.
- O prazo (início/entrega) é exibido no topo da página da disciplina; fora da janela o conteúdo fica apenas leitura.
- A senha do professor: 6 a 8 caracteres, com letra maiúscula, letra minúscula, número e caractere especial.
- Séries disponíveis no cadastro/login do aluno: 6º a 9º Ano do Ensino Fundamental e 1º a 3º Ano do Ensino Médio.
- A página `/suporte.html` é isolada: não há links públicos, o acesso exige `SUPPORT_USER`/`SUPPORT_PASSWORD`, e a sessão é o administrador master da plataforma.
- Flags de função desativadas são aplicadas no servidor (resposta `403`), não apenas na interface: cadastro/login de aluno, cadastro/recuperação de professor, entrada em equipe, edição, envio, IA, bate-papo e criação de trabalho.
- A zona de perigo (`POST /api/support/reset`, confirmação `APAGAR`) remove alunos, professores, trabalhos e equipes; nunca remove administradores nem apaga a identidade da escola e as flags salvas.
- Pelo menos um administrador deve existir: a remoção é recusada quando restar apenas um administrador.

---

## 8. Versões instaláveis (Windows, Linux, Android, iOS)

A pasta `../` (nível superior deste projeto, `jornada-apps/`) reúne os pacotes
prontos e o guia completo em `docs/INSTALACAO.md`:

- **Desktop (Electron):** `builds/Jornada-TC-win32-x64-portable.zip` (Windows,
  pasta portátil) e `builds/Jornada-TC-linux-x64.tar.gz` (Linux). Modo nuvem
  (URL do Render) ou modo local embutido com banco persistente em arquivo
  (`FILE_DB_PATH`, ativado automaticamente pelo app desktop em
  `data.json` na pasta de dados do sistema).
- **PWA:** frontend com `manifest.webmanifest`, `sw.js` e ícones em `public/`;
  permite "Instalar aplicativo" no Chrome/Android e "Adicionar à Tela de
  Início" no Safari/iOS quando hospedado em HTTPS.
- **Mobile nativo (Capacitor):** `mobile-capacitor/android/` (gerar APK no
  Android Studio) e `mobile-capacitor/ios/` (gerar IPA só em Mac com Xcode);
  ambos carregam a instância definida em `capacitor.config.json` → `server.url`.

Observação importante: para colaboração real entre aparelhos, mantenha o banco
central (Postgres no Render). O modo local embutido do desktop guarda os
dados apenas naquele aparelho e serve para testes offline.
