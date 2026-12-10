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
   ├─ css/app.css
   ├─ js/common.js, portal.js, trabalho.js, professor.js, admin.js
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
- Acesse: `http://localhost:3000/` (alunos), `/professor.html`, `/admin.html`.

---

## 4. Variáveis de ambiente (Render)

| Variável | Obrigatória | Descrição |
|---|---|---|
| `DATABASE_URL` | Sim (Render) | String de conexão do PostgreSQL do Render. |
| `PORT` | Não | Render define automaticamente (padrão 3000 local). |
| `ADMIN_EMAIL` | Recomendada | E-mail do administrador provisório criado no primeiro boot. |
| `ADMIN_PASSWORD` | Recomendada | Senha provisória desse administrador (mude depois pelo painel de suporte). |
| `SUPPORT_KEY` | Recomendada | Segredo que libera o endpoint de cadastro de administradores da equipe de suporte. |
| `AI_API_KEY` | Não | Chave de IA compatível com OpenAI. Ausente: usa o gerador local de 3 exemplos e o orientador de pesquisa local (sem custo e sem provedor). |
| `AI_API_BASE` | Não | Base da IA externa (padrão `https://api.openai.com/v1`). |
| `AI_MODEL` | Não | Modelo (padrão `gpt-4o-mini`). |
| `ALLOW_SUBMIT_WITHOUT_EMAIL` | Não | `1` permite concluir o envio mesmo se o e-mail falhar em testes. |

### 4.1 Sobre a IA da plataforma (importante)

O app funciona em **dois modos de IA**, e a troca é feita só pelas variáveis acima, sem mudar código:

- **Modo local (padrão, sem nenhuma chave):** o servidor gera os 3 exemplos de trabalho com regras pedagógicas por disciplina e responde às perguntas dos alunos com orientações por fase (Investigação, Cotidiano, Solução/Projeto). Roda no Render gratuito, não depende de provedor externo e não tem custo por uso.
- **Modo IA externa (opcional):** quando `AI_API_KEY` está configurada, tanto a geração dos 3 exemplos do professor quanto o assistente de pesquisa dos alunos usam uma API compatível com OpenAI (OpenAI, Groq, OpenRouter, Gemini em endpoint compatível, etc.). Basta preencher `AI_API_KEY`, `AI_API_BASE` e `AI_MODEL` no Render; se a chamada falhar, o app cai automaticamente para o modo local.

> Este assistente de conversa (Dola) não oferece uma API pública com chave para ser embutida em uma aplicação publicada no Render, por isso não é possível ligar o app diretamente a ele; o modo local e o gancho para provedores externos foram mantidos justamente para cobrir essa necessidade.

### Cadastrar administrador pela equipe de suporte

Com `SUPPORT_KEY` configurado no servidor:

```bash
SUPPORT_KEY=sua-chave \
BASE_URL=https://seu-app.onrender.com \
node scripts/criar-admin.js admin@suporte.com 'SenhaProvisoria1!'
```

Ou chamada direta:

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

## 6. Deploy no Render + GitHub

1. Envie todos os arquivos deste projeto para o repositório do GitHub (raiz do repositório).
2. No Render: **New → Web Service → conecte o repositório**.
   - Runtime: Node.js
   - **Build Command:** `npm install`
   - **Start Command:** `node server.js`
3. Crie um **Render PostgreSQL** e copie a string em `DATABASE_URL` (SSL já tratado pelo servidor).
4. Adicione as variáveis de ambiente da seção 4 e deploy.
5. Teste as três rotas: `/`, `/professor.html`, `/admin.html`.

> A tabela antiga `teams(grade, name)` da versão anterior pode ser mantida no banco sem uso; a nova versão usa as tabelas descritas em `db/schema.sql` (`teams_v2`, `works`, `professors`, `students`, `memberships`, `admins`).

---

## 7. Regras de negócio importantes

- Um aluno pertence a **uma única equipe**; a troca é bloqueada no servidor.
- O conteúdo só é salvo/editado quando a equipe está completa e dentro do prazo.
- Após **Enviar ao Professor**, o trabalho é marcado como `finished`, o editor é travado e o e-mail é enviado ao professor.
- O prazo (início/entrega) é exibido no topo da página da disciplina; fora da janela o conteúdo fica apenas leitura.
- A senha do professor: 6 a 8 caracteres, com letra maiúscula, letra minúscula, número e caractere especial.
- Séries disponíveis no cadastro/login do aluno: 6º a 9º Ano do Ensino Fundamental e 1º a 3º Ano do Ensino Médio.
