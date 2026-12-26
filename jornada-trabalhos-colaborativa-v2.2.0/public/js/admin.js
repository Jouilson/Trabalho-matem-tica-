// Administração geral: login restrito, resumo do sistema, lista de professores
// e trabalhos com detalhe de cada equipe (texto, bate-papo e conversas da IA).

const $ad = (id) => document.getElementById(id);

loadPublicSettings();

function fieldError(el, msg) { el.textContent = msg; el.classList.remove('hidden'); }

$ad('ad-btn').addEventListener('click', doLogin);
$ad('ad-password').addEventListener('keydown', e => { if (e.key === 'Enter') doLogin(); });

async function doLogin() {
  fieldError($ad('ad-error'), ''); $ad('ad-error').classList.add('hidden');
  const email = $ad('ad-email').value.trim().toLowerCase();
  const password = $ad('ad-password').value;
  if (!email || !password) return fieldError($ad('ad-error'), 'Informe o e-mail e a senha provisória.');
  const btn = $ad('ad-btn');
  btn.disabled = true; btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Verificando...';
  try {
    await api('/api/admin/login', { method: 'POST', body: JSON.stringify({ email, password }) });
    $ad('screen-login').classList.add('hidden');
    $ad('screen-overview').classList.remove('hidden');
    await loadOverview();
  } catch (err) {
    fieldError($ad('ad-error'), err.message);
  } finally {
    btn.disabled = false; btn.innerHTML = '<i class="fa-solid fa-right-to-bracket"></i> Entrar na Administração';
  }
}

$ad('ad-logout').addEventListener('click', async () => {
  try { await api('/api/admin/logout', { method: 'POST', body: '{}' }); } catch (_) {}
  location.reload();
});

async function loadOverview() {
  const data = await api('/api/admin/overview');
  const s = data.summary;
  const cards = [
    { label: 'Professores', value: s.professors, icon: 'fa-chalkboard-user', bg: 'bg-purple-100', fg: 'text-purple-800' },
    { label: 'Trabalhos', value: s.works, icon: 'fa-file-lines', bg: 'bg-blue-100', fg: 'text-blue-800' },
    { label: 'Equipes', value: s.teams, icon: 'fa-users', bg: 'bg-indigo-100', fg: 'text-indigo-800' },
    { label: 'Integrantes', value: s.members, icon: 'fa-user-group', bg: 'bg-amber-100', fg: 'text-amber-800' },
    { label: 'Enviadas', value: s.finished, icon: 'fa-flag-checkered', bg: 'bg-green-100', fg: 'text-green-800' }
  ];
  $ad('summary-cards').innerHTML = cards.map(c => `
    <div class="${c.bg} rounded-2xl p-3 border border-white shadow-sm">
      <div class="flex items-center gap-2 ${c.fg}"><i class="fa-solid ${c.icon}"></i><span class="text-xl font-black">${c.value}</span></div>
      <p class="text-[11px] font-bold ${c.fg} mt-1">${c.label}</p>
    </div>`).join('');

  $ad('professors-list').innerHTML = data.professors.length ? data.professors.map(p => `
    <div class="bg-white rounded-xl border border-gray-200 p-3 text-sm flex items-center gap-2">
      <i class="fa-solid fa-user-tie text-purple-600"></i>
      <div>
        <p class="font-bold text-gray-800">${escapeHtml(p.fullName)}</p>
        <p class="text-[11px] text-gray-500">${escapeHtml(p.discipline)} · ${escapeHtml(p.school)} · ${escapeHtml(p.email)}</p>
      </div>
    </div>`).join('') : '<p class="text-sm text-gray-500 italic col-span-2">Nenhum professor cadastrado.</p>';

  $ad('works-list').innerHTML = data.works.length ? data.works.map(w => `
    <div class="work-card bg-white rounded-2xl border-2 border-gray-200 p-4 space-y-3">
      <div class="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p class="font-black text-gray-900">${w.emoji} ${escapeHtml(w.disciplineLabel)} — ${escapeHtml(w.subject)}</p>
          <p class="text-xs font-bold text-purple-700">Professor(a): ${escapeHtml(w.professor?.name || '-')} · ${escapeHtml(w.professor?.email || '')}</p>
          <p class="text-[11px] text-gray-500">Início: ${fmtDate(w.startDate)} · Entrega: ${fmtDate(w.dueDate)} · Status: ${escapeHtml(w.status)}</p>
          <p class="text-[11px] text-gray-600 mt-1"><b>Critérios:</b> ${escapeHtml(w.criteria || 'Não informados.')}</p>
        </div>
        <span class="chip bg-gray-100 text-gray-700">${w.teams.length} equipes</span>
      </div>
      <div class="grid md:grid-cols-2 gap-2">
        ${w.teams.map(t => `
          <div class="bg-gray-50 rounded-xl border border-gray-200 p-3 space-y-1.5">
            <div class="flex justify-between items-center gap-2">
              <p class="font-bold text-sm text-gray-800">${escapeHtml(t.name)}</p>
              <span class="chip ${t.finished ? 'bg-green-100 text-green-800' : t.progress.full ? 'bg-blue-100 text-blue-800' : 'bg-amber-100 text-amber-800'}">
                ${t.finished ? '✅ Enviada' : t.progress.full ? '✔ Completa' : '🚧 Incompleta'}
              </span>
            </div>
            <div class="flex flex-wrap gap-1">
              ${t.members.map(m => `<span class="chip bg-indigo-50 text-indigo-700">${escapeHtml(m.name)}</span>`).join('') || '<span class="text-[11px] text-gray-400 italic">Sem integrantes</span>'}
            </div>
            <p class="text-[11px] text-gray-500">${t.progress.members}/${t.progress.max} integrantes · ${t.progress.progress}% · ${t.progress.docChars} caracteres</p>
            <button class="btn btn-gray btn-sm w-full" onclick="openAdminTeam(${t.id})"><i class="fa-solid fa-eye"></i> Conteúdo da equipe</button>
          </div>`).join('')}
      </div>
    </div>`).join('') : '<p class="text-sm text-gray-500 italic bg-gray-50 rounded-xl p-4 text-center">Nenhum trabalho criado ainda.</p>';
}

window.openAdminTeam = async function (teamId) {
  try {
    const data = await api(`/api/admin/teams/${teamId}`);
    const box = $ad('team-detail');
    box.classList.remove('hidden');
    const doc = data.team.docContent || '<p class="text-gray-400 italic">A equipe ainda não escreveu nada.</p>';
    const ai = data.team.aiChat || [];
    const chat = data.team.chat || [];
    box.innerHTML = `
      <div class="flex items-center justify-between gap-2 flex-wrap">
        <p class="font-black text-gray-900">${escapeHtml(data.team.name)} — ${escapeHtml(data.work.disciplineLabel)} · ${escapeHtml(data.work.subject)}</p>
        <span class="chip ${data.team.finished ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'}">${data.team.finished ? '✅ Enviada' : '🚧 Em andamento'}</span>
      </div>
      <p class="text-xs text-gray-600">Integrantes: ${data.team.members.map(m => escapeHtml(m.name)).join(', ') || '-'}</p>
      <div class="grid md:grid-cols-2 gap-3">
        <div class="doc-view bg-purple-50 rounded-xl p-3 max-h-[360px] overflow-y-auto border border-purple-100"><h3>Conteúdo do trabalho</h3>${doc}</div>
        <div class="space-y-3">
          <div class="bg-pink-50 rounded-xl p-3 border border-pink-100 max-h-[170px] overflow-y-auto">
            <p class="font-bold text-pink-900 text-xs mb-1"><i class="fa-solid fa-robot"></i> Conversas com a IA</p>
            ${ai.length ? ai.map(a => `<div class="text-xs bg-white rounded-lg p-1.5 mb-1 border border-pink-100"><b>${escapeHtml(a.sender)}:</b> ${escapeHtml(a.text)}</div>`).join('') : '<p class="text-xs text-gray-400 italic">Nenhuma conversa ainda.</p>'}
          </div>
          <div class="bg-indigo-50 rounded-xl p-3 border border-indigo-100 max-h-[170px] overflow-y-auto">
            <p class="font-bold text-indigo-900 text-xs mb-1"><i class="fa-solid fa-comments"></i> Bate-papo</p>
            ${chat.length ? chat.map(c => `<div class="text-xs bg-white rounded-lg p-1.5 mb-1 border border-indigo-100"><b>${escapeHtml(c.sender)}</b> <span class="text-gray-400">${escapeHtml(c.time || '')}</span><p>${escapeHtml(c.text)}</p></div>`).join('') : '<p class="text-xs text-gray-400 italic">Nenhuma mensagem ainda.</p>'}
          </div>
        </div>
      </div>`;
    box.scrollIntoView({ behavior: 'smooth' });
  } catch (err) { alert(err.message); }
};
