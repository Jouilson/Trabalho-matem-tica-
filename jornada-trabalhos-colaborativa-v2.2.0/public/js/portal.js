// Portal do aluno: login, cadastro, escolha de trabalho/disciplina, escolha única
// de equipe e tela de aguardo enquanto a equipe não fica completa.

const SCREENS = ['#screen-login', '#screen-register', '#screen-works', '#screen-teams', '#screen-wait'];
let me = getStoredStudent();
let currentWork = null;
let currentState = null;

fillSeriesSelect($('#login-series'));
fillSeriesSelect($('#reg-series'));

// ---------- Navegação básica ----------
function show(id) { showScreen(SCREENS, id); }

$('#to-register').addEventListener('click', () => {
  $('#reg-name').value = $('#login-name').value;
  $('#reg-series').value = $('#login-series').value;
  $('#reg-error').classList.add('hidden');
  show('#screen-register');
});
$('#to-login').addEventListener('click', () => show('#screen-login'));

function showError(el, message) {
  el.textContent = message;
  el.classList.remove('hidden');
}
function hideError(el) { el.classList.add('hidden'); }

// ---------- Login ----------
$('#login-btn').addEventListener('click', doLogin);
$('#login-name').addEventListener('keydown', e => { if (e.key === 'Enter') doLogin(); });
$('#login-series').addEventListener('keydown', e => { if (e.key === 'Enter') doLogin(); });

async function doLogin() {
  hideError($('#login-error'));
  if (featureOff('studentLogin')) {
    return showError($('#login-error'), 'O login de alunos está temporariamente desativado pela equipe de gestão.');
  }
  const name = $('#login-name').value.trim();
  const series = $('#login-series').value;
  if (!name || !series) return showError($('#login-error'), 'Preencha o nome e escolha a série.');

  const btn = $('#login-btn');
  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Verificando...';
  try {
    const data = await api('/api/student/login', { method: 'POST', body: JSON.stringify({ name, series }) });
    if (!data.registered) {
      $('#reg-name').value = name;
      $('#reg-series').value = series;
      showError($('#reg-error'), 'Você ainda não está cadastrado. Complete o cadastro abaixo.');
      show('#screen-register');
      return;
    }
    me = { student: data.student, membership: data.membership };
    saveStudent(data.student, data.membership);
    await enterAfterLogin();
  } catch (err) {
    showError($('#login-error'), err.message);
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-right-to-bracket"></i> Entrar';
  }
}

async function enterAfterLogin() {
  if (!me.membership) {
    show('#screen-works');
    await loadWorks();
    return;
  }
  await openMembership();
}

async function openMembership() {
  try {
    const state = await api(`/api/teams/${me.membership.teamId}/state?studentId=${me.student.id}`);
    currentState = state;
    if (state.reasons.includes('equipe_incompleta')) {
      showWait(state);
    } else {
      goWorkspace(state);
    }
  } catch (_) {
    show('#screen-works');
    await loadWorks();
  }
}

// ---------- Cadastro ----------
$('#reg-btn').addEventListener('click', doRegister);

async function doRegister() {
  hideError($('#reg-error'));
  if (featureOff('studentRegister')) {
    return showError($('#reg-error'), 'O cadastro de alunos está temporariamente desativado pela equipe de gestão.');
  }
  const payload = {
    fullName: $('#reg-name').value.trim(),
    school: $('#reg-school').value.trim(),
    series: $('#reg-series').value,
    email: $('#reg-email').value.trim()
  };
  if (!payload.fullName || !payload.school || !payload.series || !payload.email) {
    return showError($('#reg-error'), 'Preencha todos os campos: nome completo, escola, série e e-mail.');
  }
  const btn = $('#reg-btn');
  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Cadastrando...';
  try {
    const data = await api('/api/student/register', { method: 'POST', body: JSON.stringify(payload) });
    me = { student: data.student, membership: null };
    saveStudent(data.student, null);
    show('#screen-works');
    await loadWorks();
  } catch (err) {
    showError($('#reg-error'), err.message);
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fa-solid fa-user-plus"></i> Cadastrar e entrar';
  }
}

// ---------- Lista de trabalhos ----------
async function loadWorks() {
  const list = $('#works-list');
  list.innerHTML = '<p class="text-sm text-gray-500 italic">Carregando trabalhos...</p>';
  const data = await api('/api/works/open');
  const works = data.works || [];
  $('#works-empty').classList.toggle('hidden', works.length > 0);
  $('#works-student-name').textContent = me?.student?.fullName?.split(' ')[0] || 'aluno';

  list.innerHTML = works.map(w => {
    const days = daysUntil(w.dueDate);
    const totalTeams = w.teams.length;
    const fullTeams = w.teams.filter(t => t.progress.full).length;
    const closed = days !== null && days < 0;
    return `
    <div class="work-card bg-white rounded-2xl border-2 border-purple-100 p-4 space-y-2">
      <div class="flex items-center gap-2">
        <span class="text-3xl">${w.emoji}</span>
        <div>
          <p class="font-black text-purple-900 leading-tight">${escapeHtml(w.disciplineLabel)}</p>
          <p class="text-xs font-bold text-purple-600">${escapeHtml(w.subject)}</p>
        </div>
      </div>
      <div class="text-xs text-gray-600 font-semibold space-y-0.5">
        <p><i class="fa-solid fa-user-tie"></i> ${escapeHtml(w.professor?.name || 'Professor(a) da escola')}</p>
        <p><i class="fa-solid fa-calendar-start"></i> Início: ${fmtDate(w.startDate)} · <i class="fa-solid fa-calendar-check"></i> Entrega: ${fmtDate(w.dueDate)}</p>
        <p class="${closed ? 'text-red-600' : 'text-green-700'}">${closed ? 'Prazo encerrado' : `Faltam ${Math.max(0, days)} dia(s) para a entrega`}</p>
        <p><i class="fa-solid fa-users"></i> ${fullTeams}/${totalTeams} equipes completas · ${w.membersPerTeam} integrantes por equipe</p>
      </div>
      <button class="btn btn-primary btn-sm w-full" onclick="openWork(${w.id})">
        <i class="fa-solid fa-people-group"></i> Ver equipes
      </button>
    </div>`;
  }).join('');

  await renderMyTeamBanner();
}

async function renderMyTeamBanner() {
  const banner = $('#my-team-banner');
  if (!me?.membership) { banner.classList.add('hidden'); return; }
  try {
    const state = await api(`/api/teams/${me.membership.teamId}/state?studentId=${me.student.id}`);
    currentState = state;
    const p = state.progress;
    banner.classList.remove('hidden');
    banner.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p class="font-black text-indigo-900"><i class="fa-solid fa-flag"></i> Minha equipe: ${escapeHtml(state.team.name)}</p>
          <p class="text-xs font-bold text-indigo-600">${escapeHtml(state.work.disciplineLabel)} · ${escapeHtml(state.work.subject)} · ${p.members}/${p.max} integrantes</p>
        </div>
        <div class="flex gap-2">
          ${state.reasons.includes('equipe_incompleta')
            ? '<button class="btn btn-amber btn-sm" style="background:#f59e0b;color:#fff" onclick="showCurrentWait()"><i class="fa-solid fa-hourglass-half"></i> Aguardar equipe completa</button>'
            : `<button class="btn btn-green btn-sm" onclick="goCurrentWorkspace()"><i class="fa-solid fa-file-pen"></i> Abrir meu trabalho</button>`}
        </div>
      </div>`;
  } catch (_) { banner.classList.add('hidden'); }
}

window.showCurrentWait = () => { if (currentState) showWait(currentState); };
window.goCurrentWorkspace = () => { if (currentState) goWorkspace(currentState); };

window.openWork = async function (workId) {
  try {
    const data = await api(`/api/works/${workId}`);
    currentWork = data.work;
    renderTeamsScreen(currentWork);
    show('#screen-teams');
  } catch (err) { alert(err.message); }
};

function renderTeamsScreen(work) {
  $('#work-title').textContent = `${work.emoji} ${work.disciplineLabel} — ${work.subject}`;
  $('#work-subject').textContent = work.proposal?.tema || work.subject;
  $('#work-criteria').textContent = work.criteria || 'O professor ainda não descreveu critérios adicionais.';
  const days = daysUntil(work.dueDate);
  $('#work-deadline').innerHTML = `
    <span><i class="fa-solid fa-calendar-start"></i> <b>Início:</b> ${fmtDate(work.startDate)}</span>
    <span><i class="fa-solid fa-calendar-check"></i> <b>Entrega:</b> ${fmtDate(work.dueDate)}</span>
    <span class="${days < 0 ? 'text-red-600' : 'text-green-700'}"><b>${days < 0 ? 'Prazo encerrado' : `Prazo: ${Math.max(0, days)} dia(s) restante(s)`}</b></span>`;
  $('#teams-count').textContent = `${work.teams.length} equipe(s) · ${work.membersPerTeam} integrantes por equipe`;

  const list = $('#teams-list');
  list.innerHTML = work.teams.map(t => {
    const p = t.progress;
    const mine = me?.membership && Number(me.membership.teamId) === t.id;
    const statusBadge = p.finished
      ? '<span class="chip bg-green-100 text-green-800">✅ Concluída</span>'
      : p.full
        ? '<span class="chip bg-blue-100 text-blue-800">✔ Completa</span>'
        : p.members > 0
          ? '<span class="chip bg-amber-100 text-amber-800">🚧 Incompleta</span>'
          : '<span class="chip bg-gray-100 text-gray-600">⚪ Vazia</span>';
    let action;
    if (mine) {
      action = `<button class="btn btn-indigo btn-sm" style="background:#4f46e5;color:#fff" onclick="enterTeam(${work.id}, ${t.id}, true)"><i class="fa-solid fa-rotate"></i> Voltar à minha equipe</button>`;
    } else if (me?.membership) {
      action = `<button disabled class="btn btn-gray btn-sm" title="Você já escolheu uma equipe">Equipe bloqueada (já escolheu a sua)</button>`;
    } else if (p.full && !p.finished) {
      action = `<button disabled class="btn btn-gray btn-sm">Equipe lotada</button>`;
    } else if (p.finished) {
      action = `<button disabled class="btn btn-gray btn-sm">Trabalho já enviado</button>`;
    } else {
      action = `<button class="btn btn-green btn-sm" onclick="enterTeam(${work.id}, ${t.id}, false)"><i class="fa-solid fa-user-plus"></i> Entrar na equipe</button>`;
    }
    const names = t.members.map(m => `<span class="chip bg-indigo-50 text-indigo-700"><i class="fa-solid fa-user"></i> ${escapeHtml(m.name)}</span>`).join('');
    return `
    <div class="work-card bg-white rounded-2xl border-2 ${mine ? 'border-indigo-400' : 'border-purple-100'} p-4 space-y-2">
      <div class="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p class="font-black text-purple-900">${escapeHtml(t.name)}</p>
          <p class="text-xs font-bold text-purple-600">Tema: ${escapeHtml(t.theme || work.proposal?.tema || '-')}</p>
          <p class="text-xs text-gray-500">Subtema: ${escapeHtml(t.subtheme || work.proposal?.subtema || '-')}</p>
        </div>
        ${statusBadge}
      </div>
      <div class="flex flex-wrap gap-1">${names || '<span class="text-xs text-gray-400 italic">Ninguém entrou ainda</span>'}</div>
      <div class="flex items-center justify-between gap-3">
        <span class="text-[11px] font-bold text-gray-500"><i class="fa-solid fa-users"></i> ${p.members}/${p.max} integrantes</span>
        ${action}
      </div>
    </div>`;
  }).join('');
}

window.enterTeam = async function (workId, teamId, rejoin) {
  if (!me?.student) { alert('Faça login primeiro.'); location.reload(); return; }
  if (featureOff('teamJoin')) { alert('A entrada em equipes está temporariamente desativada pela equipe de gestão.'); return; }
  try {
    const data = await api('/api/teams/join', {
      method: 'POST',
      body: JSON.stringify({ studentId: me.student.id, workId, teamId })
    });
    me.membership = { workId, teamId };
    saveStudent(me.student, me.membership);
    const state = await api(`/api/teams/${teamId}/state?studentId=${me.student.id}`);
    currentState = state;
    if (state.reasons.includes('equipe_incompleta')) showWait(state);
    else goWorkspace(state);
  } catch (err) {
    alert(err.message);
    if (!rejoin) window.openWork(workId);
  }
};

// ---------- Tela de aguardo ----------
function showWait(state) {
  currentState = state;
  const p = state.progress;
  $('#wait-team-name').textContent = `${state.team.name} — ${state.work.disciplineLabel}: ${state.work.subject}`;
  $('#wait-members').innerHTML = state.team.members
    .map(m => `<span class="chip bg-indigo-50 text-indigo-700"><i class="fa-solid fa-user"></i> ${escapeHtml(m.name)}</span>`).join('');
  $('#wait-count').textContent = `${p.members}/${p.max}`;
  $('#wait-bar').style.width = `${Math.min(100, (p.members / p.max) * 100)}%`;
  $('#wait-open').classList.toggle('hidden', !p.full);
  show('#screen-wait');
}

$('#wait-refresh').addEventListener('click', async () => {
  if (!me?.membership) return;
  try {
    const state = await api(`/api/teams/${me.membership.teamId}/state?studentId=${me.student.id}`);
    currentState = state;
    if (state.progress.full && !state.reasons.includes('equipe_incompleta')) goWorkspace(state);
    else showWait(state);
  } catch (err) { alert(err.message); }
});

$('#wait-open').addEventListener('click', () => { if (currentState) goWorkspace(currentState); });
$('#wait-logout').addEventListener('click', () => location.reload());
$('#student-logout').addEventListener('click', () => { clearStoredStudent(); location.reload(); });

// ---------- Redirecionamento para a página da disciplina ----------
function goWorkspace(state) {
  const discipline = state.work.discipline;
  location.href = `trabalhos/${encodeURIComponent(discipline)}.html?work=${state.work.id}&team=${state.team.id}`;
}

// ---------- Início ----------
(async function init() {
  await loadPublicSettings();
  if (me?.student) {
    $('#works-student-name').textContent = me.student.fullName.split(' ')[0];
    await enterAfterLogin();
  } else {
    show('#screen-login');
  }
})();
