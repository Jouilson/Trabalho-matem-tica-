// Painel do professor: login/recuperação, cadastro com política de senha,
// criador de trabalho com 3 exemplos da IA, acompanhamento das equipes.

const SCREENS = ['#screen-login', '#screen-register', '#screen-dashboard', '#screen-designer', '#screen-workdetail'];
let profile = null;
let disciplines = [];
let chosenProposal = null;
let currentWork = null;

const PW_RULES = [
  { key: 'len', label: '6 a 8 caracteres', test: v => v.length >= 6 && v.length <= 8 },
  { key: 'lower', label: 'Letra minúscula (a-z)', test: v => /[a-z]/.test(v) },
  { key: 'upper', label: 'Letra maiúscula (A-Z)', test: v => /[A-Z]/.test(v) },
  { key: 'digit', label: 'Número (0-9)', test: v => /\d/.test(v) },
  { key: 'special', label: 'Caractere especial (!@#$%)', test: v => /[^A-Za-z0-9\s]/.test(v) }
];

function show(id) { showScreen(SCREENS, id); }
function fieldError(el, msg) { el.textContent = msg; el.classList.remove('hidden'); }
function clearError(el) { el.classList.add('hidden'); }

async function loadDisciplinas(selects) {
  try {
    const data = await api('/api/meta/disciplinas');
    disciplines = data.disciplinas;
    selects.forEach(sel => {
      sel.innerHTML = '<option value="">-- Selecione --</option>' + disciplines
        .map(d => `<option value="${d.id}">${d.emoji} ${escapeHtml(d.label)}</option>`).join('');
    });
  } catch (_) {
    disciplines = [];
  }
}

// ---------- Checklist da senha ----------
function renderChecklist(password) {
  const box = document.getElementById('pw-checklist');
  box.innerHTML = PW_RULES.map(r => {
    const ok = r.test(password);
    return `<span class="check-item ${ok ? 'ok' : 'no'}"><i class="fa-solid ${ok ? 'fa-check-circle' : 'fa-circle'}"></i> ${r.label}</span>`;
  }).join('');
}
document.getElementById('rg-password').addEventListener('input', e => renderChecklist(e.target.value));

// ---------- Navegação simples ----------
document.getElementById('to-register').addEventListener('click', () => show('#screen-register'));
document.getElementById('to-login').addEventListener('click', () => show('#screen-login'));

// ---------- Login ----------
document.getElementById('lg-btn').addEventListener('click', doLogin);
document.getElementById('lg-password').addEventListener('keydown', e => { if (e.key === 'Enter') doLogin(); });

async function doLogin() {
  clearError(document.getElementById('lg-error'));
  const email = document.getElementById('lg-email').value.trim().toLowerCase();
  const password = document.getElementById('lg-password').value;
  if (!email || !password) return fieldError(document.getElementById('lg-error'), 'Informe o e-mail e a senha.');
  const btn = document.getElementById('lg-btn');
  btn.disabled = true; btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Verificando...';
  try {
    const data = await api('/api/professor/login', { method: 'POST', body: JSON.stringify({ email, password }) });
    profile = data.professor;
    enterDashboard();
  } catch (err) {
    fieldError(document.getElementById('lg-error'), err.message);
  } finally {
    btn.disabled = false; btn.innerHTML = '<i class="fa-solid fa-right-to-bracket"></i> Entrar no Painel';
  }
}

// ---------- Recuperação de senha ----------
document.getElementById('show-recovery').addEventListener('click', () => {
  document.getElementById('recovery-panel').classList.toggle('hidden');
});
document.getElementById('rc-send').addEventListener('click', async () => {
  const email = document.getElementById('lg-email').value.trim().toLowerCase();
  const msg = document.getElementById('rc-message');
  if (featureOff('professorRecovery')) { msg.textContent = 'A recuperação de senha está temporariamente desativada pela equipe de gestão.'; msg.className = 'text-xs font-bold text-red-600'; return; }
  if (!email) { msg.textContent = 'Preencha seu e-mail no login antes de pedir o código.'; msg.className = 'text-xs font-bold text-red-600'; return; }
  msg.textContent = 'Enviando código...'; msg.className = 'text-xs font-bold text-indigo-700';
  try {
    const data = await api('/api/professor/recovery', { method: 'POST', body: JSON.stringify({ email }) });
    document.getElementById('rc-fields').classList.remove('hidden');
    msg.textContent = data.message; msg.className = 'text-xs font-bold text-green-700';
  } catch (err) {
    msg.textContent = err.message; msg.className = 'text-xs font-bold text-red-600';
  }
});
document.getElementById('rc-confirm').addEventListener('click', async () => {
  const email = document.getElementById('lg-email').value.trim().toLowerCase();
  const code = document.getElementById('rc-code').value.trim();
  const newPassword = document.getElementById('rc-new-password').value;
  const msg = document.getElementById('rc-message');
  try {
    const data = await api('/api/professor/recovery/confirm', { method: 'POST', body: JSON.stringify({ email, code, newPassword }) });
    msg.textContent = data.message; msg.className = 'text-xs font-bold text-green-700';
    document.getElementById('rc-fields').classList.add('hidden');
    document.getElementById('lg-password').value = '';
  } catch (err) {
    msg.textContent = err.message; msg.className = 'text-xs font-bold text-red-600';
  }
});

// ---------- Cadastro ----------
document.getElementById('rg-btn').addEventListener('click', doRegister);

async function doRegister() {
  clearError(document.getElementById('rg-error'));
  if (featureOff('professorRegister')) {
    return fieldError(document.getElementById('rg-error'), 'O cadastro de professores está temporariamente desativado pela equipe de gestão.');
  }
  const payload = {
    fullName: document.getElementById('rg-name').value.trim(),
    school: document.getElementById('rg-school').value.trim(),
    discipline: document.getElementById('rg-discipline').value,
    email: document.getElementById('rg-email').value.trim().toLowerCase(),
    password: document.getElementById('rg-password').value,
    password2: document.getElementById('rg-password2').value
  };
  if (!payload.fullName || !payload.school || !payload.discipline || !payload.email) {
    return fieldError(document.getElementById('rg-error'), 'Preencha nome completo, escola, disciplina e e-mail.');
  }
  if (PW_RULES.some(r => !r.test(payload.password))) {
    return fieldError(document.getElementById('rg-error'), 'A senha não atende a todos os requisitos da lista.');
  }
  if (payload.password !== payload.password2) {
    return fieldError(document.getElementById('rg-error'), 'As senhas digitadas não coincidem.');
  }
  const btn = document.getElementById('rg-btn');
  btn.disabled = true; btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Cadastrando...';
  try {
    const data = await api('/api/professor/register', { method: 'POST', body: JSON.stringify(payload) });
    profile = data.professor;
    enterDashboard();
  } catch (err) {
    fieldError(document.getElementById('rg-error'), err.message);
  } finally {
    btn.disabled = false; btn.innerHTML = '<i class="fa-solid fa-user-check"></i> Cadastrar e entrar';
  }
}

// ---------- Dashboard ----------
function enterDashboard() {
  document.getElementById('dash-name').textContent = profile?.fullName?.split(' ')[0] || 'professor(a)';
  show('#screen-dashboard');
  loadWorks();
}

document.getElementById('prof-logout').addEventListener('click', async () => {
  try { await api('/api/professor/logout', { method: 'POST', body: '{}' }); } catch (_) {}
  location.reload();
});

document.getElementById('btn-change-pw').addEventListener('click', () => {
  document.getElementById('box-pw').classList.toggle('hidden');
});
document.getElementById('pw-save').addEventListener('click', async () => {
  const msg = document.getElementById('pw-msg');
  msg.classList.remove('hidden'); msg.className = 'text-xs font-bold text-indigo-700'; msg.textContent = 'Salvando...';
  try {
    const data = await api('/api/professor/change-password', {
      method: 'POST',
      body: JSON.stringify({
        currentPassword: document.getElementById('pw-current').value,
        newPassword: document.getElementById('pw-new').value
      })
    });
    msg.className = 'text-xs font-bold text-green-700'; msg.textContent = data.message;
    document.getElementById('pw-current').value = ''; document.getElementById('pw-new').value = '';
  } catch (err) {
    msg.className = 'text-xs font-bold text-red-600'; msg.textContent = err.message;
  }
});

async function loadWorks() {
  const data = await api('/api/professor/works');
  const works = data.works || [];
  let teams = 0, members = 0, finished = 0;
  works.forEach(w => w.teams.forEach(t => {
    teams++; members += t.members.length; if (t.finished) finished++;
  }));
  const cards = [
    { label: 'Trabalhos', value: works.length, icon: 'fa-file-lines', bg: 'bg-purple-100', fg: 'text-purple-800' },
    { label: 'Equipes', value: teams, icon: 'fa-users', bg: 'bg-blue-100', fg: 'text-blue-800' },
    { label: 'Integrantes', value: members, icon: 'fa-user-group', bg: 'bg-amber-100', fg: 'text-amber-800' },
    { label: 'Trabalhos enviados', value: finished, icon: 'fa-flag-checkered', bg: 'bg-green-100', fg: 'text-green-800' }
  ];
  document.getElementById('dash-cards').innerHTML = cards.map(c => `
    <div class="${c.bg} rounded-2xl p-4 border border-white shadow-sm">
      <div class="flex items-center gap-2 ${c.fg}"><i class="fa-solid ${c.icon}"></i><span class="text-2xl font-black">${c.value}</span></div>
      <p class="text-xs font-bold ${c.fg} mt-1">${c.label}</p>
    </div>`).join('');

  const box = document.getElementById('dash-works');
  if (!works.length) {
    box.innerHTML = '<p class="text-sm text-gray-500 italic bg-gray-50 rounded-xl p-4 text-center">Você ainda não criou trabalhos. Clique em "Novo Trabalho" para começar.</p>';
    return;
  }
  box.innerHTML = works.map(w => {
    const done = w.teams.filter(t => t.finished).length;
    const allDone = w.teams.length > 0 && done === w.teams.length;
    return `
    <div class="work-card bg-white rounded-2xl border-2 border-purple-100 p-4 space-y-2">
      <div class="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p class="font-black text-purple-900">${w.emoji} ${escapeHtml(w.disciplineLabel)} — ${escapeHtml(w.subject)}</p>
          <p class="text-xs font-bold text-purple-600">${escapeHtml(w.proposal?.tema || '')}</p>
          <p class="text-[11px] text-gray-500 font-semibold">Início: ${fmtDate(w.startDate)} · Entrega: ${fmtDate(w.dueDate)} · ${w.teams.length} equipes · ${w.membersPerTeam} integrantes/equipe</p>
        </div>
        <span class="chip ${allDone ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'}">${allDone ? '✅ Todas enviadas' : `🚧 ${done}/${w.teams.length} enviadas`}</span>
      </div>
      <button class="btn btn-primary btn-sm" onclick="openWork(${w.id})"><i class="fa-solid fa-eye"></i> Ver equipes e trabalhos</button>
    </div>`;
  }).join('');
}

// ---------- Designer / IA ----------
document.getElementById('btn-new-work').addEventListener('click', () => {
  chosenProposal = null;
  document.getElementById('f-chosen-label').textContent = '';
  document.getElementById('f-create').disabled = true;
  document.getElementById('proposals-area').innerHTML = '';
  document.getElementById('f-discipline').value = profile?.discipline || '';
  if (!document.getElementById('f-start').value) document.getElementById('f-start').value = todayISO();
  if (!document.getElementById('f-due').value) {
    const d = new Date(); d.setDate(d.getDate() + 14);
    document.getElementById('f-due').value = d.toISOString().slice(0, 10);
  }
  show('#screen-designer');
});
document.getElementById('designer-back').addEventListener('click', () => show('#screen-dashboard'));

document.getElementById('f-generate').addEventListener('click', generateProposals);

async function generateProposals() {
  if (featureOff('workCreation')) {
    const note = document.getElementById('f-gen-note');
    note.textContent = 'A criação de trabalhos está temporariamente desativada pela equipe de gestão.';
    note.className = 'text-[11px] font-bold text-red-600';
    return;
  }
  const discipline = document.getElementById('f-discipline').value;
  const subject = document.getElementById('f-subject').value.trim();
  const note = document.getElementById('f-gen-note');
  if (!discipline || subject.length < 3) {
    note.textContent = 'Escolha a disciplina e descreva o assunto (pelo menos 3 caracteres).';
    note.className = 'text-[11px] font-bold text-red-600';
    return;
  }
  const btn = document.getElementById('f-generate');
  btn.disabled = true; btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> A IA está montando os exemplos...';
  try {
    const data = await api('/api/ai/proposals', { method: 'POST', body: JSON.stringify({ discipline, subject }) });
    note.textContent = data.usedLocal
      ? 'Exemplos gerados pelo modelo local da plataforma (configure AI_API_KEY para usar uma IA externa).'
      : 'Exemplos gerados pela IA externa configurada no servidor.';
    note.className = 'text-[11px] text-gray-500 mt-1';
    renderProposals(data.proposals);
  } catch (err) {
    note.textContent = err.message; note.className = 'text-[11px] font-bold text-red-600';
  } finally {
    btn.disabled = false; btn.innerHTML = '<i class="fa-solid fa-wand-magic-sparkles"></i> Gerar 3 exemplos com a IA';
  }
}

function renderProposals(proposals) {
  const area = document.getElementById('proposals-area');
  area.innerHTML = proposals.map((p, i) => `
    <div class="work-card bg-white rounded-2xl border-2 border-pink-100 p-4 space-y-3 proposal-card" data-idx="${i}">
      <div class="flex items-start justify-between gap-2">
        <div>
          <p class="font-black text-pink-700">Exemplo ${i + 1}: ${escapeHtml(p.titulo || p.tema)}</p>
          <p class="text-xs font-bold text-purple-700">Tema: ${escapeHtml(p.tema)}</p>
          <p class="text-xs text-gray-600">Subtema: ${escapeHtml(p.subtema)}</p>
        </div>
        <button class="btn btn-green btn-sm proposal-pick" data-idx="${i}">Escolher este</button>
      </div>
      <div class="grid md:grid-cols-3 gap-2">
        ${(p.fases || []).map(f => `
          <div class="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs space-y-1">
            <p class="font-black text-amber-800">${escapeHtml(f.titulo)}</p>
            <p class="text-gray-700"><b>Pergunta:</b> ${escapeHtml(f.pergunta)}</p>
            <p class="text-pink-700 italic"><b>Dica:</b> ${escapeHtml(f.dica)}</p>
          </div>`).join('')}
      </div>
    </div>`).join('');

  area.querySelectorAll('.proposal-pick').forEach(btn => {
    btn.addEventListener('click', () => chooseProposal(Number(btn.dataset.idx), proposals[Number(btn.dataset.idx)]));
  });
}

function chooseProposal(idx, proposal) {
  chosenProposal = proposal;
  document.querySelectorAll('.proposal-card').forEach(c => c.classList.remove('border-green-400', 'ring-2', 'ring-green-300'));
  document.querySelector(`.proposal-card[data-idx="${idx}"]`).classList.add('border-green-400', 'ring-2', 'ring-green-300');
  document.getElementById('f-chosen-label').textContent = `✔ Exemplo ${idx + 1} escolhido: ${proposal.tema}`;
  document.getElementById('f-create').disabled = false;
}

document.getElementById('f-create').addEventListener('click', createWork);

async function createWork() {
  if (!chosenProposal) return;
  if (featureOff('workCreation')) { alert('A criação de trabalhos está temporariamente desativada pela equipe de gestão.'); return; }
  const payload = {
    discipline: document.getElementById('f-discipline').value,
    subject: document.getElementById('f-subject').value.trim(),
    teamCount: Number(document.getElementById('f-teams').value),
    membersPerTeam: Number(document.getElementById('f-members').value),
    criteria: document.getElementById('f-criteria').value.trim(),
    startDate: document.getElementById('f-start').value,
    dueDate: document.getElementById('f-due').value,
    proposal: chosenProposal
  };
  const btn = document.getElementById('f-create');
  btn.disabled = true; btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Criando trabalho e equipes...';
  try {
    await api('/api/works', { method: 'POST', body: JSON.stringify(payload) });
    show('#screen-dashboard');
    await loadWorks();
  } catch (err) {
    alert(err.message);
  } finally {
    btn.disabled = false; btn.innerHTML = '<i class="fa-solid fa-check"></i> Criar trabalho com o exemplo escolhido';
  }
}

// ---------- Detalhe do trabalho e da equipe ----------
window.openWork = async function (workId) {
  try {
    const data = await api(`/api/professor/works/${workId}`);
    currentWork = data.work;
    renderWorkDetail(currentWork);
    show('#screen-workdetail');
  } catch (err) { alert(err.message); }
};

document.getElementById('wd-back').addEventListener('click', () => { show('#screen-dashboard'); loadWorks(); });

function renderWorkDetail(w) {
  const done = w.teams.filter(t => t.finished).length;
  document.getElementById('wd-header').innerHTML = `
    <p class="font-black text-purple-900 text-lg">${w.emoji} ${escapeHtml(w.disciplineLabel)} — ${escapeHtml(w.subject)}</p>
    <p class="text-sm font-bold text-purple-700">Tema: ${escapeHtml(w.proposal?.tema || '-')} · Subtema: ${escapeHtml(w.proposal?.subtema || '-')}</p>
    <p class="text-xs font-semibold text-gray-600">Início: ${fmtDate(w.startDate)} · Entrega: ${fmtDate(w.dueDate)} · ${done}/${w.teams.length} equipes enviadas</p>
    <p class="text-xs text-gray-700 bg-white p-2 rounded-lg border border-purple-100"><b>Critérios:</b> ${escapeHtml(w.criteria || 'Não informados.')}</p>`;

  document.getElementById('wd-teams').innerHTML = w.teams.map(t => `
    <div class="bg-white rounded-2xl border-2 border-purple-100 p-4 space-y-2">
      <div class="flex justify-between items-start gap-2">
        <div>
          <p class="font-black text-purple-900 text-sm">${escapeHtml(t.name)}</p>
          <p class="text-[11px] text-gray-500">${escapeHtml(t.theme || '')}</p>
        </div>
        <span class="chip ${t.finished ? 'bg-green-100 text-green-800' : t.progress.full ? 'bg-blue-100 text-blue-800' : 'bg-amber-100 text-amber-800'}">
          ${t.finished ? '✅ Enviada' : t.progress.full ? '✔ Completa' : '🚧 Incompleta'}
        </span>
      </div>
      <div class="flex flex-wrap gap-1">
        ${t.members.map(m => `<span class="chip bg-indigo-50 text-indigo-700">${escapeHtml(m.name)}</span>`).join('') || '<span class="text-xs text-gray-400 italic">Sem integrantes</span>'}
      </div>
      <div class="flex justify-between text-[11px] font-bold text-gray-500"><span>Andamento</span><span>${t.progress.progress}%</span></div>
      <div class="w-full h-2 bg-gray-100 rounded-full overflow-hidden"><div class="h-2 ${t.progress.progress >= 100 ? 'bg-green-500' : 'bg-purple-500'}" style="width:${t.progress.progress}%"></div></div>
      <button class="btn btn-primary btn-sm w-full" onclick="openTeam(${t.id})"><i class="fa-solid fa-eye"></i> Ver trabalho da equipe</button>
    </div>`).join('');
  document.getElementById('wd-team-detail').classList.add('hidden');
}

window.openTeam = async function (teamId) {
  try {
    const data = await api(`/api/professor/teams/${teamId}`);
    const box = document.getElementById('wd-team-detail');
    box.classList.remove('hidden');
    const doc = data.team.docContent || '<p class="text-gray-400 italic">A equipe ainda não escreveu nada.</p>';
    const ai = data.team.aiChat || [];
    const chat = data.team.chat || [];
    box.innerHTML = `
      <div class="flex items-center justify-between gap-2">
        <p class="font-black text-purple-900">${escapeHtml(data.team.name)} — ${data.progress.members}/${data.progress.max} integrantes</p>
        <span class="chip ${data.team.finished ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'}">${data.team.finished ? '✅ Enviada ao professor' : '🚧 Em andamento'}</span>
      </div>
      <div class="grid md:grid-cols-2 gap-3">
        <div class="doc-view bg-purple-50 rounded-xl p-3 max-h-[360px] overflow-y-auto border border-purple-100"><h3>Trabalho da equipe</h3>${doc}</div>
        <div class="space-y-3">
          <div class="bg-pink-50 rounded-xl p-3 border border-pink-100 max-h-[170px] overflow-y-auto">
            <p class="font-bold text-pink-900 text-xs mb-1"><i class="fa-solid fa-robot"></i> Dúvidas com a IA</p>
            ${ai.length ? ai.map(a => `<div class="text-xs bg-white rounded-lg p-1.5 mb-1 border border-pink-100"><b>${escapeHtml(a.sender)}:</b> ${escapeHtml(a.text)}</div>`).join('') : '<p class="text-xs text-gray-400 italic">Nenhuma dúvida ainda.</p>'}
          </div>
          <div class="bg-indigo-50 rounded-xl p-3 border border-indigo-100 max-h-[170px] overflow-y-auto">
            <p class="font-bold text-indigo-900 text-xs mb-1"><i class="fa-solid fa-comments"></i> Bate-papo da equipe</p>
            ${chat.length ? chat.map(c => `<div class="text-xs bg-white rounded-lg p-1.5 mb-1 border border-indigo-100"><b>${escapeHtml(c.sender)}</b> <span class="text-gray-400">${escapeHtml(c.time || '')}</span><p>${escapeHtml(c.text)}</p></div>`).join('') : '<p class="text-xs text-gray-400 italic">Nenhuma mensagem ainda.</p>'}
          </div>
        </div>
      </div>`;
    box.scrollIntoView({ behavior: 'smooth' });
  } catch (err) { alert(err.message); }
};

// ---------- Início ----------
(async function init() {
  await loadPublicSettings();
  await loadDisciplinas([document.getElementById('rg-discipline'), document.getElementById('f-discipline')]);
  try {
    const data = await api('/api/professor/me');
    if (data.professor) {
      profile = data.professor;
      enterDashboard();
    } else {
      show('#screen-login');
    }
  } catch (_) {
    show('#screen-login');
  }
})();
