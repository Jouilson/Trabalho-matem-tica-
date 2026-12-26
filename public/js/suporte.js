// Painel reservado da equipe de suporte (somente leitura + cadastro de admin).
// Isolado dos logins de aluno, professor e administrador.

const SCREENS = ['#screen-login', '#screen-dash'];
let overview = null;
let settingsData = { schoolName: '', logo: '', features: {}, defs: [] };
let logoData = '';

const DISC_EMOJI = {
  portugues: '📖', matematica: '📐', geografia: '🌍', historia: '🏛️', etica: '🤝',
  'educacao-fisica': '🏃', ingles: '🔤', espanhol: '🌞', ciencias: '🔬', fisica: '⚡',
  biologia: '🧬', quimica: '⚗️', 'oficina-negocios': '💼', artes: '🎨'
};

function showError(msg) {
  const el = $('sp-error');
  el.textContent = msg;
  el.classList.remove('hidden');
}
function clearError() { $('sp-error').classList.add('hidden'); }

$('sp-btn').addEventListener('click', doLogin);
$('sp-password').addEventListener('keydown', (e) => { if (e.key === 'Enter') doLogin(); });
$('sp-user').addEventListener('keydown', (e) => { if (e.key === 'Enter') doLogin(); });
$('sp-logout').addEventListener('click', doLogout);
$('na-btn').addEventListener('click', createAdmin);
$('set-brand-save').addEventListener('click', saveBrand);
$('set-flags-save').addEventListener('click', saveFlags);
$('set-logo-file').addEventListener('change', onLogoFile);
$('set-logo-clear').addEventListener('click', () => {
  logoData = '';
  $('set-logo-file').value = '';
  renderBrandLogo();
});
$('reset-btn').addEventListener('click', doReset);

async function doLogin() {
  clearError();
  const user = $('sp-user').value.trim();
  const password = $('sp-password').value;
  if (!user || !password) return showError('Informe o usuário e a senha de suporte.');
  const btn = $('sp-btn');
  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Verificando...';
  try {
    await api('/api/support/login', { method: 'POST', body: JSON.stringify({ user, password }) });
    await loadOverview();
  } catch (err) {
    showError(err.message);
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-key"></i> Entrar na área reservada';
  }
}

async function doLogout() {
  try { await api('/api/support/logout', { method: 'POST', body: '{}' }); } catch (_) {}
  location.reload();
}

async function loadOverview() {
  overview = await api('/api/support/overview');
  $('sp-user-name').textContent = overview.user;
  renderCards(overview.counts);
  renderProfessors(overview.professors);
  renderAdmins(overview.admins);
  renderStudents(overview.students);
  renderWorks(overview.works);
  await loadSettings();
  showScreen(SCREENS, '#screen-dash');
}

function renderCards(c) {
  const items = [
    ['👨‍🏫', 'Professores', c.professors, 'bg-purple-100 text-purple-900'],
    ['🛡️', 'Administradores', c.admins, 'bg-slate-200 text-slate-900'],
    ['🧑‍🎓', 'Alunos', c.students, 'bg-pink-100 text-pink-900'],
    ['📚', 'Trabalhos', c.works, 'bg-indigo-100 text-indigo-900'],
    ['👥', 'Equipes', c.teams, 'bg-amber-100 text-amber-900'],
    ['✅', 'Enviados', c.finished, 'bg-green-100 text-green-900']
  ];
  $('sp-cards').innerHTML = items.map(([icon, label, value, tone]) => `
    <div class="rounded-2xl p-3 ${tone}">
      <div class="text-2xl">${icon}</div>
      <div class="text-2xl font-black">${value}</div>
      <div class="text-xs font-bold opacity-80">${label}</div>
    </div>`).join('');
}

function renderProfessors(list) {
  $('sp-professors').innerHTML = list.length ? list.map(p => `
    <div class="bg-purple-50 rounded-xl p-2 border border-purple-100">
      <b>${escapeHtml(p.fullName)}</b>
      <div class="text-xs text-gray-600">${escapeHtml(p.discipline || '')} · ${escapeHtml(p.school || '')}</div>
      <div class="text-xs text-purple-700">${escapeHtml(p.email)}</div>
    </div>`).join('')
    : '<p class="text-gray-500 text-xs">Nenhum professor cadastrado.</p>';
}

function renderAdmins(list) {
  $('sp-admins').innerHTML = list.length ? list.map(a => `
    <div class="bg-slate-50 rounded-xl p-2 border border-slate-200 flex flex-wrap items-center justify-between gap-2">
      <div>
        <b>${escapeHtml(a.email)}</b>
        <div class="text-xs text-gray-600">${a.provisional ? 'Senha provisória' : 'Administrador'} · desde ${fmtDate(a.createdAt)}</div>
      </div>
      <button class="btn btn-red btn-sm admin-remove" data-email="${escapeHtml(a.email)}"><i class="fa-solid fa-trash-can"></i> Remover</button>
    </div>`).join('')
    : '<p class="text-gray-500 text-xs">Nenhum administrador cadastrado.</p>';
  document.querySelectorAll('.admin-remove').forEach(b =>
    b.addEventListener('click', () => removeAdmin(b.dataset.email)));
}

async function removeAdmin(email) {
  if (!email) return;
  if (!confirm(`Remover o administrador ${email}? O acesso dessa conta será encerrado na hora.`)) return;
  try {
    await api(`/api/support/admins/${encodeURIComponent(email)}`, { method: 'DELETE' });
    overview = await api('/api/support/overview');
    renderCards(overview.counts);
    renderAdmins(overview.admins);
  } catch (err) {
    alert(err.message);
  }
}

// ---------- Identidade da escola ----------
async function loadSettings() {
  settingsData = await api('/api/support/settings');
  logoData = settingsData.logo || '';
  $('set-school-name').value = settingsData.schoolName || '';
  renderBrandLogo();
  renderFlags();
}

function renderBrandLogo() {
  const img = $('set-logo-preview');
  if (logoData) { img.src = logoData; img.classList.remove('hidden'); }
  else { img.removeAttribute('src'); img.classList.add('hidden'); }
}

function onLogoFile(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  if (file.size > 1024 * 1024) { alert('Escolha uma imagem de até 1 MB.'); event.target.value = ''; return; }
  if (file.type === 'image/svg+xml') {
    const reader = new FileReader();
    reader.onload = () => { logoData = String(reader.result); renderBrandLogo(); };
    reader.readAsDataURL(file);
    return;
  }
  const img = new Image();
  const url = URL.createObjectURL(file);
  img.onload = () => {
    const max = 180;
    const scale = Math.min(1, max / Math.max(img.width || max, img.height || max));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round((img.width || max) * scale));
    canvas.height = Math.max(1, Math.round((img.height || max) * scale));
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    URL.revokeObjectURL(url);
    logoData = canvas.toDataURL('image/png');
    renderBrandLogo();
  };
  img.onerror = () => { URL.revokeObjectURL(url); alert('Não foi possível ler essa imagem.'); event.target.value = ''; };
  img.src = url;
}

function brandMessage(msg, ok) {
  const el = $('set-brand-msg');
  el.textContent = msg;
  el.classList.remove('hidden');
  el.className = `text-xs font-bold mt-2 ${ok ? 'text-green-700' : 'text-red-600'}`;
}

async function saveBrand() {
  const msg = $('set-brand-msg');
  msg.classList.remove('hidden'); msg.textContent = 'Salvando...'; msg.className = 'text-xs font-bold mt-2 text-indigo-700';
  try {
    const data = await api('/api/support/settings', {
      method: 'PUT',
      body: JSON.stringify({ schoolName: $('set-school-name').value.trim(), logo: logoData })
    });
    settingsData.schoolName = data.schoolName;
    settingsData.logo = data.logo;
    logoData = data.logo;
    renderBrandLogo();
    brandMessage('✔ Identidade da escola salva e aplicada nas páginas públicas.', true);
  } catch (err) {
    brandMessage('✖ ' + err.message, false);
  }
}

// ---------- Funções ligadas/desligadas ----------
function renderFlags() {
  const defs = settingsData.defs || [];
  $('set-flags').innerHTML = defs.map(d => `
    <label class="flex items-start gap-2 bg-gray-50 rounded-xl p-2 border border-gray-100 cursor-pointer">
      <input type="checkbox" class="flag-cb mt-0.5" data-key="${d.key}" ${settingsData.features[d.key] === false ? '' : 'checked'}>
      <span><b class="text-xs text-gray-800">${escapeHtml(d.label)}</b><br>
      <span class="text-[11px] text-gray-500">${escapeHtml(d.hint || '')}</span></span>
    </label>`).join('');
}

async function saveFlags() {
  const features = {};
  $$('.flag-cb').forEach(cb => { features[cb.dataset.key] = cb.checked; });
  const msg = $('set-flags-msg');
  msg.classList.remove('hidden'); msg.textContent = 'Salvando funções...'; msg.className = 'text-xs font-bold mt-2 text-indigo-700';
  try {
    const data = await api('/api/support/settings', { method: 'PUT', body: JSON.stringify({ features }) });
    settingsData.features = data.features;
    msg.textContent = '✔ Funções atualizadas. As páginas públicas aplicam as mudanças no próximo carregamento.';
    msg.className = 'text-xs font-bold mt-2 text-green-700';
  } catch (err) {
    msg.textContent = '✖ ' + err.message;
    msg.className = 'text-xs font-bold mt-2 text-red-600';
  }
}

// ---------- Zona de perigo: limpar todos os dados ----------
async function doReset() {
  const msg = $('reset-msg');
  const value = $('reset-confirm').value.trim().toUpperCase();
  if (value !== 'APAGAR') {
    msg.classList.remove('hidden');
    msg.textContent = 'Digite APAGAR (em maiúsculas) no campo para confirmar a limpeza.';
    msg.className = 'text-xs font-bold text-red-600';
    return;
  }
  if (!confirm('ATENÇÃO: todos os alunos, professores, trabalhos, equipes, textos, bate-papos e conversas serão apagados. Administradores e configurações serão mantidos. Continuar?')) return;
  msg.classList.remove('hidden'); msg.textContent = 'Apagando dados...'; msg.className = 'text-xs font-bold text-indigo-700';
  try {
    await api('/api/support/reset', { method: 'POST', body: JSON.stringify({ confirm: 'APAGAR' }) });
    $('reset-confirm').value = '';
    overview = await api('/api/support/overview');
    renderCards(overview.counts);
    renderProfessors(overview.professors);
    renderAdmins(overview.admins);
    renderStudents(overview.students);
    renderWorks(overview.works);
    msg.textContent = '✔ Dados apagados: alunos, professores, trabalhos e equipes removidos. Administradores e configurações mantidos.';
    msg.className = 'text-xs font-bold text-green-700';
  } catch (err) {
    msg.textContent = '✖ ' + err.message;
    msg.className = 'text-xs font-bold text-red-600';
  }
}

function renderStudents(list) {
  $('sp-students').innerHTML = list.length ? list.map(s => `
    <div class="bg-pink-50 rounded-xl p-2 border border-pink-100">
      <b>${escapeHtml(s.fullName)}</b>
      <div class="text-xs text-gray-600">${escapeHtml(s.series || '')} · ${escapeHtml(s.school || '')}</div>
      <div class="text-xs text-pink-700">${escapeHtml(s.email)}</div>
    </div>`).join('')
    : '<p class="text-gray-500 text-xs">Nenhum aluno cadastrado.</p>';
}

function renderWorks(works) {
  if (!works.length) {
    $('sp-works').innerHTML = '<p class="text-gray-500 text-sm">Nenhum trabalho criado.</p>';
    return;
  }
  $('sp-works').innerHTML = works.map(w => {
    const emoji = DISC_EMOJI[w.discipline] || '📚';
    const teams = (w.teams || []).map(t => `
      <div class="flex flex-wrap items-center justify-between gap-2 bg-white rounded-xl border border-gray-200 p-2">
        <div class="text-xs">
          <b>${escapeHtml(t.name)}</b> · ${(t.members || []).length} integrante(s)
          ${t.finished
            ? '<span class="chip bg-green-100 text-green-800 ml-1">Enviado</span>'
            : '<span class="chip bg-amber-100 text-amber-800 ml-1">Em andamento</span>'}
        </div>
        <button class="btn btn-gray btn-sm team-btn" data-team="${t.id}">
          <i class="fa-solid fa-magnifying-glass"></i> Ver equipe
        </button>
      </div>`).join('');
    return `
    <div class="work-card bg-white rounded-2xl border border-purple-100 p-4 space-y-2">
      <div class="flex flex-wrap justify-between gap-2">
        <div>
          <p class="font-black text-purple-800">${emoji} ${escapeHtml(w.subject)}</p>
          <p class="text-xs text-gray-500">${escapeHtml(w.professor?.fullName || w.professor?.email || '')} · ${escapeHtml(w.professor?.discipline || w.discipline || '')}</p>
        </div>
        <div class="text-xs text-gray-600">📅 ${fmtDate(w.startDate)} → ${fmtDate(w.dueDate)}</div>
      </div>
      ${w.criteria ? `<p class="text-xs text-gray-700"><b>Critérios de avaliação:</b> ${escapeHtml(w.criteria)}</p>` : ''}
      <div class="space-y-1">${teams}</div>
    </div>`;
  }).join('');
  document.querySelectorAll('.team-btn').forEach(b =>
    b.addEventListener('click', () => showTeam(b.dataset.team)));
}

function stripHtml(html) {
  const d = document.createElement('div');
  d.innerHTML = String(html || '');
  return d.textContent.replace(/\s+\n/g, '\n').trim();
}

async function showTeam(id) {
  const box = $('sp-team-detail');
  box.classList.remove('hidden');
  box.innerHTML = '<p class="text-sm font-bold">Carregando equipe…</p>';
  try {
    const data = await api(`/api/support/teams/${id}`);
    const t = data.team;
    const w = data.work || {};
    const members = (t.members || []).map(m => escapeHtml(m.name || ('Aluno #' + m.studentId))).join(', ');
    const doc = stripHtml(t.docContent) || '(sem conteúdo textual ainda)';
    const chat = (t.chat || []).map(m => `
      <div class="text-xs bg-white rounded-lg p-2 border border-gray-200">
        <b>${escapeHtml(m.sender)}</b> <span class="text-gray-400">${escapeHtml(m.time || '')}</span><br>${escapeHtml(m.text)}
      </div>`).join('');
    const ai = (t.aiChat || []).map(m => `
      <div class="text-xs bg-pink-50 rounded-lg p-2 border border-pink-100">
        <b>${escapeHtml(m.sender)}</b><br>${escapeHtml(m.text)}
      </div>`).join('');
    box.innerHTML = `
      <div class="flex flex-wrap justify-between gap-2">
        <div>
          <h4 class="font-black text-lg">${escapeHtml(t.name)}</h4>
          <p class="text-xs text-gray-600">${escapeHtml(w.subject || '')} · ${escapeHtml(t.theme || '')} / ${escapeHtml(t.subtheme || '')}</p>
        </div>
        <button class="btn btn-gray btn-sm" onclick="document.getElementById('sp-team-detail').classList.add('hidden')">Fechar</button>
      </div>
      <div class="grid md:grid-cols-2 gap-3 text-xs">
        <div class="bg-white rounded-xl p-2 border"><b>Integrantes:</b> ${members || '—'}</div>
        <div class="bg-white rounded-xl p-2 border"><b>Status:</b> ${t.finished ? '✅ Enviado em ' + fmtDate(t.submittedAt) : '🟡 Ainda não enviado'}</div>
        <div class="bg-white rounded-xl p-2 border"><b>Título da equipe:</b> ${escapeHtml(t.selectedTitle || '—')}</div>
        <div class="bg-white rounded-xl p-2 border"><b>Professor:</b> ${escapeHtml(data.professor?.fullName || data.professor?.email || '—')}</div>
      </div>
      <div class="bg-white rounded-xl p-3 border">
        <p class="font-black text-sm mb-1">📝 Conteúdo do trabalho</p>
        <pre class="whitespace-pre-wrap text-xs text-gray-800">${escapeHtml(doc)}</pre>
      </div>
      ${chat ? `<div><p class="font-black text-sm mb-1">💬 Bate-papo da equipe</p><div class="space-y-1 max-h-56 overflow-y-auto">${chat}</div></div>` : ''}
      ${ai ? `<div><p class="font-black text-sm mb-1">🤖 Conversas com o orientador</p><div class="space-y-1 max-h-56 overflow-y-auto">${ai}</div></div>` : ''}
    `;
    box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (err) {
    box.innerHTML = `<p class="text-red-600 text-sm font-bold">${escapeHtml(err.message)}</p>`;
  }
}

async function createAdmin() {
  const email = $('na-email').value.trim();
  const password = $('na-password').value;
  const msg = $('na-msg');
  msg.classList.remove('hidden');
  if (!email || !password) {
    msg.textContent = 'Preencha o e-mail e a senha do administrador.';
    msg.className = 'text-xs font-bold mt-2 text-red-600';
    return;
  }
  try {
    await api('/api/support/admins', { method: 'POST', body: JSON.stringify({ email, password }) });
    msg.textContent = '✔ Administrador cadastrado com sucesso.';
    msg.className = 'text-xs font-bold mt-2 text-green-700';
    $('na-password').value = '';
    overview = await api('/api/support/overview');
    renderAdmins(overview.admins);
  } catch (err) {
    msg.textContent = '✖ ' + err.message;
    msg.className = 'text-xs font-bold mt-2 text-red-600';
  }
}

// Ao abrir: se já houver sessão válida, vai direto ao painel; senão, mostra o login.
(async function init() {
  try {
    await loadOverview();
  } catch (_) {
    showScreen(SCREENS, '#screen-login');
  }
})();
