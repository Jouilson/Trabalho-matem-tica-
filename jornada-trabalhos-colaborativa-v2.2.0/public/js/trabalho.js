// Workspace compartilhado de cada disciplina: editor da equipe, bate-papo,
// IA de apoio, salvamento, PDF, prazo no topo e envio ao professor com aviso
// de bloqueio definitivo. Usado por todas as páginas /trabalhos/<disciplina>.html.

const params = new URLSearchParams(location.search);
const workId = Number(params.get('work'));
const teamId = Number(params.get('team'));
const me = getStoredStudent();

let state = null;
let socket = null;
let editable = false;
let finished = false;
let autoSaveTimer = null;
let docEmitTimer = null;
let aiHistory = [];

if (!me?.student || !workId || !teamId) {
  document.getElementById('app').innerHTML = `
    <main class="max-w-lg mx-auto glass-card rounded-3xl p-8 text-center space-y-4 mt-10">
      <span class="text-5xl">🔒</span>
      <h2 class="text-xl font-black text-purple-800 font-comic">Sessão não encontrada</h2>
      <p class="text-sm font-semibold text-gray-600">Faça login na área do aluno para abrir o trabalho da sua equipe.</p>
      <a href="../index.html" class="btn btn-primary">Ir para o login do aluno</a>
    </main>`;
  setTimeout(() => { location.href = '../index.html'; }, 1500);
} else {
  load();
}

const DISCIPLINA_FALLBACK = { label: window.DISCIPLINA_ID || 'Trabalho', emoji: '📚' };

function appTemplate() {
  return `
  <header class="text-center max-w-3xl w-full mb-5">
    <div class="inline-block bg-purple-600 text-white font-black px-4 py-1 rounded-full text-sm uppercase tracking-wide shadow-md mb-2" id="hd-badge">
      📘 Trabalho em Equipe
    </div>
    <h1 class="text-3xl md:text-4xl font-black text-purple-800 font-comic drop-shadow-md" id="hd-title">Carregando trabalho...</h1>
    <p class="text-gray-700 font-bold text-sm mt-1" id="hd-sub">Escrevam juntos, salvem automaticamente e entreguem ao professor com segurança.</p>
  </header>

  <main class="max-w-5xl w-full glass-card rounded-3xl p-4 md:p-6 space-y-4">
    <div id="lock-banners"></div>

    <section class="bg-purple-50 border-2 border-purple-200 rounded-2xl p-4 space-y-3">
      <div id="deadline-banner" class="banner-deadline"></div>
      <div class="grid md:grid-cols-2 gap-3 text-sm">
        <div>
          <p class="font-black text-purple-900"><i class="fa-solid fa-book"></i> <span id="meta-discipline"></span></p>
          <p class="font-bold text-purple-700 text-xs mt-1"><i class="fa-solid fa-pen-to-square"></i> Assunto: <span id="meta-subject"></span></p>
          <p class="text-xs font-bold text-purple-600">Tema: <span id="meta-theme"></span></p>
          <p class="text-xs text-gray-600">Subtema: <span id="meta-subtheme"></span></p>
        </div>
        <div>
          <p class="font-black text-indigo-900"><i class="fa-solid fa-flag"></i> Equipe: <span id="meta-team"></span></p>
          <div id="members-chips" class="flex flex-wrap gap-1 mt-1"></div>
          <p class="text-[11px] font-bold text-gray-500 mt-1">Professor(a): <span id="meta-professor"></span></p>
          <label class="text-[11px] font-bold text-purple-800 mt-1 block">Título do trabalho da equipe:</label>
          <input id="team-title-input" class="input-field" style="padding:.35rem .7rem;font-size:.8rem" placeholder="Definam um título criado pela equipe">
        </div>
      </div>
      <details class="text-xs text-gray-700">
        <summary class="font-bold cursor-pointer text-purple-800"><i class="fa-solid fa-clipboard-check"></i> Critérios de avaliação do professor</summary>
        <p id="meta-criteria" class="mt-2 bg-white p-3 rounded-xl border border-purple-100 whitespace-pre-line"></p>
      </details>
    </section>

    <div id="work-block" class="hidden space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2 bg-purple-100 p-3 rounded-2xl border border-purple-300">
        <span id="save-status" class="text-xs font-bold text-gray-500 bg-white px-3 py-1 rounded-full"><i class="fa-solid fa-cloud"></i> Aguardando...</span>
        <div class="flex flex-wrap items-center gap-2">
          <span id="online-count" class="text-[11px] font-bold text-green-700"><span class="pulse-dot"></span><span id="online-num">1</span> online</span>
          <button id="btn-salvar" data-feature="saveWork" class="btn btn-green btn-sm"><i class="fa-solid fa-save"></i> Salvar</button>
          <button id="btn-pdf" class="btn btn-red btn-sm"><i class="fa-solid fa-file-pdf"></i> Baixar PDF</button>
          <button id="btn-enviar" data-feature="submitWork" class="btn btn-pink btn-sm"><i class="fa-solid fa-paper-plane"></i> Enviar ao Professor</button>
          <button id="btn-sair" class="btn btn-gray btn-sm hidden"><i class="fa-solid fa-right-from-bracket"></i> Sair</button>
        </div>
      </div>

      <div id="finished-banner" class="hidden lock-banner lock-info text-center"></div>

      <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div class="lg:col-span-2 bg-white rounded-2xl border-4 border-purple-200 flex flex-col shadow-inner overflow-hidden">
          <div class="bg-gray-50 border-b border-gray-200 p-2 flex flex-wrap gap-1 items-center" id="format-toolbar">
            <button data-cmd="bold" class="toolbar-btn" title="Negrito"><i class="fa-solid fa-bold"></i></button>
            <button data-cmd="italic" class="toolbar-btn" title="Itálico"><i class="fa-solid fa-italic"></i></button>
            <button data-cmd="underline" class="toolbar-btn" title="Sublinhado"><i class="fa-solid fa-underline"></i></button>
            <span class="text-gray-300">|</span>
            <button data-cmd="justifyLeft" class="toolbar-btn" title="Alinhar à esquerda"><i class="fa-solid fa-align-left"></i></button>
            <button data-cmd="justifyCenter" class="toolbar-btn" title="Centralizar"><i class="fa-solid fa-align-center"></i></button>
            <span class="text-gray-300">|</span>
            <span class="text-[10px] font-bold text-gray-500">Dicas das fases:</span>
          </div>
          <div id="docs-editor" contenteditable="true"
               class="p-5 min-h-[380px] max-h-[520px] overflow-y-auto focus:outline-none font-medium text-gray-800 space-y-3"></div>
        </div>

        <div class="flex flex-col gap-4">
          <div class="bg-indigo-50 rounded-2xl border-4 border-indigo-200 flex flex-col h-[230px] shadow-sm">
            <div class="bg-indigo-200 p-2.5 rounded-t-xl font-bold text-indigo-900 text-xs flex items-center gap-2">
              <i class="fa-solid fa-comments"></i> Bate-Papo da Equipe <span class="ml-auto text-[10px] text-indigo-700">(tempo real)</span>
            </div>
            <div id="chat-messages" class="flex-1 p-2 overflow-y-auto space-y-2 text-xs"></div>
            <div class="p-2 bg-indigo-100 rounded-b-xl flex gap-1">
              <input type="text" id="chat-input" class="w-full p-2 rounded-lg border border-indigo-300 text-xs outline-none" placeholder="Mensagem pra equipe...">
              <button id="chat-send" data-feature="teamChat" class="bg-indigo-600 text-white px-2.5 py-1.5 rounded-lg text-xs font-bold"><i class="fa-solid fa-paper-plane"></i></button>
            </div>
          </div>
          <div class="bg-pink-50 rounded-2xl border-4 border-pink-200 flex flex-col h-[230px] shadow-sm">
            <div class="bg-pink-200 p-2.5 rounded-t-xl font-bold text-pink-900 text-xs flex items-center gap-2">
              <i class="fa-solid fa-robot"></i> IA de Pesquisa &amp; Dicas 🤖
            </div>
            <div id="ai-messages" class="flex-1 p-2 overflow-y-auto space-y-2 text-xs"></div>
            <div class="p-2 bg-pink-100 rounded-b-xl flex gap-1">
              <input type="text" id="ai-input" class="w-full p-2 rounded-lg border border-pink-300 text-xs outline-none" placeholder="Pergunte sobre o tema...">
              <button id="ai-send" data-feature="assistantAI" class="bg-pink-600 text-white px-2.5 py-1.5 rounded-lg text-xs font-bold"><i class="fa-solid fa-sparkles"></i></button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div id="block-panel" class="hidden text-center py-8 space-y-4"></div>
  </main>

  <div id="modal-root"></div>
  `;
}

document.getElementById('app').innerHTML = appTemplate();

function setSaveStatus(html, cls) {
  const el = document.getElementById('save-status');
  if (!el) return;
  el.className = `text-xs font-bold px-3 py-1 rounded-full ${cls || 'bg-gray-100 text-gray-500'}`;
  el.innerHTML = html;
}

function blockPanel(title, emoji, message, showBack) {
  document.getElementById('work-block').classList.add('hidden');
  const panel = document.getElementById('block-panel');
  panel.classList.remove('hidden');
  panel.innerHTML = `
    <span class="text-6xl inline-block">${emoji}</span>
    <h2 class="text-2xl font-black text-purple-800 font-comic">${title}</h2>
    <p class="text-gray-700 font-semibold text-sm max-w-lg mx-auto">${message}</p>
    ${showBack ? '<a href="../index.html" class="btn btn-primary"><i class="fa-solid fa-arrow-left"></i> Voltar à página inicial</a>' : ''}`;
}

function addBanner(kind, icon, message) {
  const box = document.getElementById('lock-banners');
  const cls = kind === 'danger' ? 'lock-banner lock-danger' : kind === 'warning' ? 'lock-banner lock-warning' : 'lock-banner lock-info';
  const div = document.createElement('div');
  div.className = cls;
  div.innerHTML = `<i class="fa-solid ${icon}"></i> ${message}`;
  box.appendChild(div);
}

async function load() {
  try {
    await loadPublicSettings();
    state = await api(`/api/teams/${teamId}/state?studentId=${me.student.id}`);
    render();
  } catch (err) {
    blockPanel('Erro ao carregar', '⚠️', escapeHtml(err.message), true);
  }
}

function render() {
  const { work, team, reasons, progress } = state;
  const meta = { label: work.disciplineLabel, emoji: work.emoji };

  document.getElementById('hd-badge').textContent = `${meta.emoji} ${meta.label} · Trabalho em Equipe`;
  document.getElementById('hd-title').textContent = `${meta.emoji} ${work.subject}`;
  document.title = `${meta.label} — ${work.subject}`;

  // Prazo no topo
  const days = daysUntil(work.dueDate);
  const started = !work.startDate || todayISO() >= work.startDate;
  let deadlineHtml = `<span><i class="fa-solid fa-calendar-start"></i> <b>Início:</b> ${fmtDate(work.startDate)}</span>
    <span><i class="fa-solid fa-calendar-check"></i> <b>Entrega:</b> ${fmtDate(work.dueDate)}</span>`;
  if (!started) deadlineHtml += `<span class="text-blue-700"><i class="fa-solid fa-hourglass-start"></i> Aguardando início: ${fmtDate(work.startDate)}</span>`;
  else if (days < 0) deadlineHtml += `<span class="text-red-700 font-black"><i class="fa-solid fa-flag-checkered"></i> Prazo encerrado</span>`;
  else deadlineHtml += `<span class="text-green-700 font-black"><i class="fa-solid fa-hourglass-half"></i> ${days} dia(s) restante(s)</span>`;
  document.getElementById('deadline-banner').innerHTML = deadlineHtml;

  document.getElementById('meta-discipline').textContent = `${meta.emoji} ${work.disciplineLabel}`;
  document.getElementById('meta-subject').textContent = work.subject;
  document.getElementById('meta-theme').textContent = team.theme || work.proposal?.tema || '-';
  document.getElementById('meta-subtheme').textContent = team.subtheme || work.proposal?.subtema || '-';
  document.getElementById('meta-team').textContent = team.name;
  document.getElementById('meta-criteria').textContent = work.criteria || 'O professor não adicionou critérios extras além das fases sugeridas.';
  document.getElementById('meta-professor').textContent = work.professor
    ? `${work.professor.name} (${work.professor.school})` : 'Professor(a) da escola';
  document.getElementById('members-chips').innerHTML = team.members
    .map(m => `<span class="chip bg-indigo-50 text-indigo-700"><i class="fa-solid fa-user"></i> ${escapeHtml(m.name)}</span>`).join('');
  const titleInput = document.getElementById('team-title-input');
  titleInput.value = team.selectedTitle || '';

  if (!state.member) {
    blockPanel('Acesso restrito', '🔒', 'Você não é integrante desta equipe. Entre pela página inicial e escolha uma equipe com vagas.', true);
    return;
  }

  if (reasons.includes('equipe_incompleta')) {
    addBanner('warning', 'fa-hourglass-half', `Sua equipe tem ${progress.members} de ${progress.max} integrantes. O editor abre quando a equipe estiver completa.`);
    blockPanel('Equipe incompleta', '⏳', `Aguarde os colegas entrarem na equipe <b>${escapeHtml(team.name)}</b> (${progress.members}/${progress.max}). Quando a equipe completar, o trabalho será liberado para edição. Você não pode trocar de equipe.`, true);
    return;
  }

  finished = reasons.includes('concluido');
  editable = !finished && !reasons.includes('prazo_encerrado') && !reasons.includes('nao_iniciado');

  if (!started && reasons.includes('nao_iniciado')) {
    addBanner('info', 'fa-hourglass-start', `O trabalho só abre em <b>${fmtDate(work.startDate)}</b>. Você pode acompanhar a equipe, mas a edição está bloqueada até o início.`);
  }
  if (reasons.includes('prazo_encerrado')) {
    addBanner('danger', 'fa-flag-checkered', 'O prazo de entrega encerrou. O conteúdo está apenas leitura.');
  }

  document.getElementById('work-block').classList.remove('hidden');
  buildPhaseButtons();
  renderContent();
  bindUI();
  connectSocket();
  applyWorkFlags();

  if (finished) {
    lockEditor(true, '✅ Trabalho enviado ao professor! O conteúdo está salvo e não pode mais ser editado.');
    document.getElementById('btn-enviar').classList.add('hidden');
    document.getElementById('btn-sair').classList.remove('hidden');
  } else if (!editable) {
    lockEditor(true, 'A edição está temporariamente bloqueada por prazo. O conteúdo permanece salvo.');
    document.getElementById('btn-enviar').classList.add('hidden');
    document.getElementById('btn-sair').classList.remove('hidden');
  } else {
    lockEditor(false);
    document.getElementById('btn-sair').classList.add('hidden');
  }
}

function buildPhaseButtons() {
  const bar = document.getElementById('format-toolbar');
  bar.querySelectorAll('.phase-btn').forEach(b => b.remove());
  const phases = state.work.proposal?.fases || [];
  phases.forEach((f, i) => {
    const btn = document.createElement('button');
    btn.className = 'toolbar-btn phase-btn';
    btn.style.background = ['#fef3c7', '#dbeafe', '#d1fae5'][i] || '#f3f4f6';
    btn.style.color = ['#92400e', '#1e40af', '#065f46'][i] || '#374151';
    btn.textContent = `${['💡', '🌍', '🛠️'][i] || '📌'} ${f.titulo.replace(/^Fase \d+ — /, '')}`;
    btn.title = `${f.titulo}: ${f.pergunta}`;
    btn.addEventListener('click', () => insertPhase(f));
    bar.appendChild(btn);
  });
}

function renderContent() {
  const editor = document.getElementById('docs-editor');
  if (state.team.docContent) {
    editor.innerHTML = state.team.docContent;
  } else {
    editor.innerHTML = `
      <h3 class="text-purple-800 font-bold text-lg">${escapeHtml(teamSelectedTitle() || state.work.proposal?.tema || state.work.subject)}</h3>
      <p class="text-gray-500 italic">Comecem organizando o trabalho pelas fases (botões na barra acima). A Fase 1 pede a pesquisa, a Fase 2 traz exemplos do cotidiano e a Fase 3 constrói o projeto da equipe.</p>`;
  }
  renderChat(state.team.chat || []);
  aiHistory = state.team.aiChat || [];
  renderAI();
}

function teamSelectedTitle() { return state.team.selectedTitle; }

// Funções ligadas/desligadas pela equipe de suporte (master).
function applyWorkFlags() {
  if (featureOff('saveWork')) {
    lockEditor(true, '✏️ A edição e o salvamento do trabalho estão desativados pela equipe de gestão. O conteúdo continua visível.');
    const saveBtn = document.getElementById('btn-salvar');
    if (saveBtn) saveBtn.classList.add('hidden');
    if (autoSaveTimer) { clearInterval(autoSaveTimer); autoSaveTimer = null; }
  }
  if (featureOff('submitWork')) {
    const sendBtn = document.getElementById('btn-enviar');
    if (sendBtn) sendBtn.classList.add('hidden');
  }
  const aiPanel = document.getElementById('ai-messages')?.closest('.bg-pink-50');
  if (aiPanel) aiPanel.classList.toggle('hidden', featureOff('assistantAI'));
  const chatPanel = document.getElementById('chat-messages')?.closest('.bg-indigo-50');
  if (chatPanel) chatPanel.classList.toggle('hidden', featureOff('teamChat'));
}

function lockEditor(locked, message) {
  const editor = document.getElementById('docs-editor');
  editor.contenteditable = locked ? 'false' : 'true';
  document.getElementById('btn-salvar').style.display = locked ? 'none' : '';
  const banner = document.getElementById('finished-banner');
  if (locked && message) {
    banner.classList.remove('hidden');
    banner.innerHTML = `<i class="fa-solid fa-circle-check"></i> ${message}`;
  } else {
    banner.classList.add('hidden');
  }
}

function insertPhase(fase) {
  if (!editable) return;
  const editor = document.getElementById('docs-editor');
  editor.innerHTML += `
    <br><div class="phase-tip">
      <b>${escapeHtml(fase.titulo)}:</b> ${escapeHtml(fase.pergunta)}<br>
      <i>💡 Dica: ${escapeHtml(fase.dica)}</i><br>
      <b>Resposta da equipe:</b><br><br>
    </div>`;
  editor.scrollTop = editor.scrollHeight;
  editor.focus();
}

// ---------- Editor ----------
function docCommand(command) { document.execCommand(command, false, null); }

function bindUI() {
  document.querySelectorAll('#format-toolbar [data-cmd]').forEach(btn => {
    btn.onclick = () => docCommand(btn.dataset.cmd);
  });

  const editor = document.getElementById('docs-editor');
  if (editable && !featureOff('saveWork')) {
    editor.oninput = () => {
      if (docEmitTimer) clearTimeout(docEmitTimer);
      docEmitTimer = setTimeout(() => {
        if (socket) socket.emit('doc-update', { teamId, docContent: editor.innerHTML, by: me.student.fullName });
      }, 600);
    };
  }

  document.getElementById('btn-salvar').onclick = saveManual;
  document.getElementById('btn-pdf').onclick = () => downloadPDF(document.getElementById('btn-pdf'));
  document.getElementById('btn-enviar').onclick = openSubmitModal;
  document.getElementById('btn-sair').onclick = () => { clearStoredStudent(); location.href = '../index.html'; };

  const titleInput = document.getElementById('team-title-input');
  titleInput.addEventListener('change', async () => {
    if (!editable) return;
    try {
      await api(`/api/teams/${teamId}/title`, { method: 'POST', body: JSON.stringify({ studentId: me.student.id, title: titleInput.value.trim() }) });
      setSaveStatus('<i class="fa-solid fa-check"></i> Título salvo', 'bg-green-100 text-green-700');
    } catch (err) { alert(err.message); }
  });

  document.getElementById('chat-send').onclick = sendChatMessage;
  document.getElementById('chat-input').addEventListener('keydown', e => { if (e.key === 'Enter') sendChatMessage(); });
  document.getElementById('ai-send').onclick = askAI;
  document.getElementById('ai-input').addEventListener('keydown', e => { if (e.key === 'Enter') askAI(); });

  if (autoSaveTimer) clearInterval(autoSaveTimer);
  if (editable && !featureOff('saveWork')) autoSaveTimer = setInterval(saveSilent, 2000);
}

async function saveSilent() {
  if (!editable || featureOff('saveWork')) return;
  const docContent = document.getElementById('docs-editor').innerHTML;
  try {
    await api(`/api/teams/${teamId}/save`, { method: 'POST', body: JSON.stringify({ studentId: me.student.id, docContent }) });
    setSaveStatus('<i class="fa-solid fa-cloud"></i> Salvo no banco', 'bg-green-100 text-green-700');
  } catch (err) {
    setSaveStatus('<i class="fa-solid fa-triangle-exclamation"></i> Erro ao salvar', 'bg-red-100 text-red-700');
  }
}

async function saveManual() {
  setSaveStatus('<i class="fa-solid fa-spinner fa-spin"></i> Salvando...', 'bg-yellow-100 text-yellow-700');
  await saveSilent();
}

// ---------- Chat ----------
function sendChatMessage() {
  const input = document.getElementById('chat-input');
  const text = input.value.trim();
  if (!text || !socket || featureOff('teamChat')) return;
  socket.emit('chat', { teamId, sender: me.student.fullName, text, time: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) });
  input.value = '';
}
function renderChat(list) {
  const box = document.getElementById('chat-messages');
  if (!list.length) { box.innerHTML = '<p class="text-gray-500 italic text-center">Troquem ideias aqui!</p>'; return; }
  box.innerHTML = list.map(chatBubble).join('');
  box.scrollTop = box.scrollHeight;
}
function renderChatAppend(msg) {
  const box = document.getElementById('chat-messages');
  if (box.querySelector('.italic')) box.innerHTML = '';
  box.insertAdjacentHTML('beforeend', chatBubble(msg));
  box.scrollTop = box.scrollHeight;
}
function chatBubble(c) {
  const mine = c.sender === me.student.fullName;
  return `<div class="p-2 rounded-xl border ${mine ? 'bg-indigo-600 text-white border-indigo-700 ml-6' : 'bg-white border-indigo-100'}">
    <span class="font-bold ${mine ? 'text-indigo-100' : 'text-indigo-700'}">${escapeHtml(c.sender)}</span>
    <span class="text-[10px] ${mine ? 'text-indigo-200' : 'text-gray-400'}"> ${escapeHtml(c.time || '')}</span>
    <p class="${mine ? 'text-white' : 'text-gray-800'} mt-0.5">${escapeHtml(c.text)}</p>
  </div>`;
}

// ---------- Orientador de pesquisa (IA externa quando configurada; senão, dicas locais) ----------
async function askAI() {
  const input = document.getElementById('ai-input');
  const question = input.value.trim();
  if (!question) return;
  if (featureOff('assistantAI')) { alert('O assistente de pesquisa está desativado pela equipe de gestão.'); return; }
  aiHistory.push({ sender: me.student.fullName, text: question });
  let reply = '';
  let remote = false;
  try {
    const data = await api(`/api/teams/${teamId}/ai/ask`, {
      method: 'POST',
      body: JSON.stringify({ studentId: me.student.id, question })
    });
    reply = data.reply;
    remote = Boolean(data.remote);
  } catch (_) {
    return;
  }
  aiHistory.push({ sender: remote ? 'Assistente de IA 🤖' : 'Orientador de pesquisa 🧭', text: reply });
  input.value = '';
  renderAI();
  try { await api(`/api/teams/${teamId}/ai`, { method: 'POST', body: JSON.stringify({ studentId: me.student.id, entries: aiHistory }) }); } catch (_) {}
}

function localAIReply(question) {
  const w = state.work;
  const fases = (w.proposal && w.proposal.fases) || [];
  const q = String(question || '').toLowerCase();
  const clean = (txt) => String(txt || '').replace(/\s+/g, ' ').trim().replace(/\.$/, '') + '.';
  let fase;
  if (q.includes('fase 1') || q.includes('investiga') || q.includes('pesquisa') || q.includes('conceit') || q.includes('defini')) {
    fase = `Na Fase 1 (Investigação): ${clean(fases[0] && fases[0].pergunta) || 'pesquise o tema em fontes confiáveis e explique com as próprias palavras.'}`;
  } else if (q.includes('fase 2') || q.includes('cotidiano') || q.includes('exemplo') || q.includes('pratico') || q.includes('prática') || q.includes('dia a dia')) {
    fase = `Na Fase 2 (Cotidiano): ${clean(fases[1] && fases[1].pergunta) || 'levante exemplos reais do dia a dia e registre onde foram encontrados.'}`;
  } else if (q.includes('fase 3') || q.includes('projeto') || q.includes('solucao') || q.includes('solução') || q.includes('produto') || q.includes('campanha')) {
    fase = `Na Fase 3 (Solução/Projeto): ${clean(fases[2] && fases[2].pergunta) || 'monte um projeto aplicado com objetivo, etapas, materiais e conclusão.'}`;
  } else {
    fase = 'Sugestão de organização: primeiro investiguem o conceito (Fase 1), depois coletem exemplos do cotidiano (Fase 2) e por fim montem o projeto da equipe (Fase 3).';
  }
  return `${fase} Escrevam com as palavras da equipe, sem copiar e colar, e anotem as fontes que consultaram.`;
}

function renderAI() {
  const box = document.getElementById('ai-messages');
  if (!aiHistory.length) {
    box.innerHTML = '<div class="bg-white p-2 rounded-xl border border-pink-100 text-gray-800"><b>Orientador de pesquisa 🧭:</b> Olá! Pergunte sobre o tema ou sobre cada fase do trabalho para receber orientações.</div>';
    return;
  }
  box.innerHTML = aiHistory.map(a => `
    <div class="p-2 rounded-xl border ${a.sender.includes('IA') ? 'bg-pink-100 border-pink-200 text-pink-950 font-medium' : 'bg-white border-pink-100 text-gray-800'}">
      <b>${escapeHtml(a.sender)}:</b> ${escapeHtml(a.text)}
    </div>`).join('');
  box.scrollTop = box.scrollHeight;
}

// ---------- Socket.io ----------
function connectSocket() {
  if (socket) return;
  socket = io();
  socket.emit('join-team', { teamId, userName: me.student.fullName });
  socket.on('user-joined', ({ online }) => { document.getElementById('online-num').textContent = online; });
  socket.on('user-left', ({ online }) => { document.getElementById('online-num').textContent = Math.max(1, online); });
  socket.on('chat', renderChatAppend);
  socket.on('doc-update', ({ docContent, by }) => {
    const editor = document.getElementById('docs-editor');
    if (document.activeElement !== editor && editable && editor.innerHTML !== docContent) {
      editor.innerHTML = docContent;
      setSaveStatus(`<i class="fa-solid fa-sync"></i> Atualizado por ${escapeHtml(by)}`, 'bg-blue-100 text-blue-700');
    }
  });
  socket.on('title-update', ({ title }) => { document.getElementById('team-title-input').value = title; });
  socket.on('members-update', ({ members }) => {
    document.getElementById('members-chips').innerHTML = (members || [])
      .map(m => `<span class="chip bg-indigo-50 text-indigo-700"><i class="fa-solid fa-user"></i> ${escapeHtml(m.name)}</span>`).join('');
  });
  socket.on('team-finished', () => { location.reload(); });
}

// ---------- PDF ----------
async function downloadPDF(btn) {
  const original = btn ? btn.innerHTML : '';
  if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Gerando...'; }
  let printArea = null;
  try {
    if (!window.jspdf?.jsPDF || !window.html2canvas) throw new Error('Bibliotecas de PDF não carregaram. Atualize a página.');
    await saveSilent();
    const w = state.work, t = state.team;
    const editor = document.getElementById('docs-editor');
    const docContent = editor.innerHTML;
    printArea = document.createElement('div');
    printArea.style.cssText = 'position:fixed;left:0;top:0;width:760px;padding:36px;background:#fff;color:#1f2937;font-family:Arial,sans-serif;font-size:14px;line-height:1.55;z-index:999999;box-sizing:border-box;';
    printArea.innerHTML = `
      <div style="text-align:center;border-bottom:3px solid #6d28d9;padding-bottom:14px;margin-bottom:18px;">
        <h1 style="color:#6d28d9;font-size:22px;font-weight:bold;margin:0;">${escapeHtml(t.selectedTitle || w.subject)}</h1>
        <p style="color:#7c3aed;font-size:13px;font-weight:bold;margin:6px 0 0;">${escapeHtml(w.emoji + ' ' + w.disciplineLabel)} — ${escapeHtml(w.subject)}</p>
        <p style="color:#6d28d9;font-size:12px;margin:4px 0 0;">Início: ${fmtDate(w.startDate)} · Entrega: ${fmtDate(w.dueDate)}</p>
      </div>
      <p><b>Equipe:</b> ${escapeHtml(t.name)}</p>
      <p><b>Integrantes:</b> ${escapeHtml((t.members || []).map(m => m.name).join(', ') || '-')}</p>
      <p><b>Tema:</b> ${escapeHtml(t.theme || w.proposal?.tema || '-')}</p>
      <p><b>Subtema:</b> ${escapeHtml(t.subtheme || w.proposal?.subtema || '-')}</p>
      <p><b>Professor(a):</b> ${escapeHtml(w.professor?.name || '-')}</p>
      <p><b>Data do PDF:</b> ${new Date().toLocaleDateString('pt-BR')}</p>
      <hr style="border:0;border-top:1px solid #ddd;margin:16px 0;">
      <div>${docContent || '<p>Sem conteúdo registrado.</p>'}</div>`;
    document.body.appendChild(printArea);
    await new Promise(res => requestAnimationFrame(() => requestAnimationFrame(res)));
    const canvas = await html2canvas(printArea, { scale: 1.5, useCORS: true, backgroundColor: '#ffffff', logging: false, windowWidth: 900 });
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF('p', 'mm', 'a4');
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const imageHeight = canvas.height * pageWidth / canvas.width;
    const pageCount = Math.max(1, Math.ceil(imageHeight / pageHeight));
    const imageData = canvas.toDataURL('image/jpeg', 0.92);
    for (let page = 0; page < pageCount; page++) {
      if (page > 0) pdf.addPage();
      pdf.addImage(imageData, 'JPEG', 0, -(page * pageHeight), pageWidth, imageHeight, undefined, 'FAST');
    }
    const safe = v => String(v || 'trabalho').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '_').slice(0, 45) || 'trabalho';
    pdf.save(`${safe(w.disciplineLabel + '_' + t.name)}.pdf`);
  } catch (err) {
    alert('Não foi possível gerar o PDF: ' + err.message);
  } finally {
    if (printArea?.parentNode) printArea.parentNode.removeChild(printArea);
    if (btn) { btn.disabled = false; btn.innerHTML = original; }
  }
}

// ---------- Envio ao professor com aviso de bloqueio ----------
function openSubmitModal() {
  if (featureOff('submitWork')) { alert('O envio de trabalhos ao professor está desativado pela equipe de gestão.'); return; }
  const root = document.getElementById('modal-root');
  root.innerHTML = `
  <div class="modal-backdrop" id="submit-modal">
    <div class="modal-card space-y-4">
      <div class="text-center">
        <span class="text-4xl">🚨</span>
        <h3 class="text-xl font-black text-red-700 font-comic mt-2">Atenção antes de enviar!</h3>
      </div>
      <div class="lock-banner lock-danger text-sm">
        <i class="fa-solid fa-triangle-exclamation"></i>
        Se você enviar o trabalho para o professor, ele será <b>concluído e ficará salvo</b>, mas <b>não será possível mais editá-lo</b>.
        Confiram com todos os integrantes da equipe antes de confirmar.
      </div>
      <p class="text-sm font-bold text-gray-700 text-center">Deseja enviar seu trabalho para o professor?</p>
      <div class="flex justify-center gap-2 flex-wrap">
        <button id="modal-cancel" class="btn btn-gray"><i class="fa-solid fa-xmark"></i> Não, continuar editando</button>
        <button id="modal-confirm" class="btn btn-red"><i class="fa-solid fa-paper-plane"></i> Sim, enviar para o professor</button>
      </div>
    </div>
  </div>`;
  document.getElementById('modal-cancel').onclick = () => { root.innerHTML = ''; };
  document.getElementById('modal-confirm').onclick = confirmSubmit;
}

async function confirmSubmit() {
  const btn = document.getElementById('modal-confirm');
  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Enviando...';
  try {
    await saveSilent();
    const result = await api(`/api/teams/${teamId}/submit`, {
      method: 'POST',
      body: JSON.stringify({ studentId: me.student.id })
    });
    document.getElementById('modal-root').innerHTML = '';
    if (typeof confetti === 'function') confetti({ particleCount: 150, spread: 90, origin: { y: 0.6 } });
    await load();
    if (result.email === false) {
      alert('O trabalho foi salvo, mas o envio do e-mail ao professor não foi confirmado. O professor poderá acessar o conteúdo no painel.');
    }
  } catch (err) {
    alert('Não foi possível enviar: ' + err.message);
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-paper-plane"></i> Sim, enviar para o professor';
  }
}

// Inicialização
if (me?.student && workId && teamId) load();
