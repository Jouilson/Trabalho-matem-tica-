// Helpers compartilhados por todas as páginas.
const JORNADA = {
  studentKey: 'jornada_aluno'
};

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

async function api(url, opts = {}) {
  const response = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    credentials: opts.credentials || 'same-origin',
    ...opts
  });
  let data = {};
  try { data = await response.json(); } catch (_) { /* resposta sem JSON */ }
  if (!response.ok || data.error) {
    throw new Error(data.error || `Erro HTTP ${response.status}`);
  }
  return data;
}

function escapeHtml(s) {
  const d = document.createElement('div');
  d.textContent = s == null ? '' : String(s);
  return d.innerHTML;
}

function fmtDate(iso) {
  if (!iso) return '-';
  const d = new Date(String(iso).length === 10 ? `${iso}T12:00:00` : iso);
  if (isNaN(d)) return iso;
  return d.toLocaleDateString('pt-BR');
}

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function daysUntil(iso) {
  if (!iso) return null;
  const today = new Date(todayISO());
  const target = new Date(`${iso}T23:59:59`);
  return Math.ceil((target - today) / 86400000);
}

function saveStudent(student, membership) {
  localStorage.setItem(JORNADA.studentKey, JSON.stringify({ student, membership }));
}
function getStoredStudent() {
  try { return JSON.parse(localStorage.getItem(JORNADA.studentKey)) || null; }
  catch (_) { return null; }
}
function clearStoredStudent() { localStorage.removeItem(JORNADA.studentKey); }

const SERIES_OPTIONS = [
  ['', '-- Selecione a série / ano --'],
  ['6º Ano Fundamental', '6º Ano — Ensino Fundamental'],
  ['7º Ano Fundamental', '7º Ano — Ensino Fundamental'],
  ['8º Ano Fundamental', '8º Ano — Ensino Fundamental'],
  ['9º Ano Fundamental', '9º Ano — Ensino Fundamental'],
  ['1º Ano Ensino Médio', '1º Ano — Ensino Médio'],
  ['2º Ano Ensino Médio', '2º Ano — Ensino Médio'],
  ['3º Ano Ensino Médio', '3º Ano — Ensino Médio']
];

function fillSeriesSelect(selectEl, selected) {
  selectEl.innerHTML = SERIES_OPTIONS.map(([v, label]) =>
    `<option value="${escapeHtml(v)}" ${v === selected ? 'selected' : ''}>${escapeHtml(label)}</option>`
  ).join('');
}

function showScreen(screens, id) {
  screens.forEach(s => $(s).classList.add('hidden'));
  $(id).classList.remove('hidden');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ---------- Marca da escola + funções controladas pela equipe de suporte ----------
const APP_SETTINGS = { schoolName: '', logo: '', features: {} };

const FEATURE_LABELS = {
  studentRegister: 'Cadastro de alunos',
  studentLogin: 'Login de alunos',
  professorRegister: 'Cadastro de professores',
  professorRecovery: 'Recuperação de senha do professor',
  teamJoin: 'Entrada em equipes',
  saveWork: 'Edição do texto do trabalho',
  submitWork: 'Envio do trabalho',
  assistantAI: 'Assistente de pesquisa (IA)',
  teamChat: 'Bate-papo da equipe',
  workCreation: 'Criação de trabalhos'
};

function featureOff(key) {
  return APP_SETTINGS.features && APP_SETTINGS.features[key] === false;
}

async function loadPublicSettings() {
  try {
    const data = await api('/api/settings/public');
    APP_SETTINGS.schoolName = String(data.schoolName || '');
    APP_SETTINGS.logo = String(data.logo || '');
    APP_SETTINGS.features = data.features || {};
  } catch (_) {
    APP_SETTINGS.features = {};
  }
  applyBranding();
  applyFeatureFlags();
  return APP_SETTINGS;
}

function applyBranding() {
  if (!APP_SETTINGS.schoolName && !APP_SETTINGS.logo) return;
  let bar = $('#brand-bar');
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'brand-bar';
    bar.className = 'w-full max-w-3xl mx-auto text-center mb-3 flex flex-col items-center gap-1';
    document.body.insertBefore(bar, document.body.firstChild);
  }
  bar.innerHTML =
    (APP_SETTINGS.logo ? `<img src="${APP_SETTINGS.logo}" alt="Logotipo da escola" class="h-16 w-16 object-contain rounded-xl bg-white/95 p-1 shadow-md">` : '') +
    (APP_SETTINGS.schoolName ? `<p class="font-black text-lg md:text-xl text-purple-800 font-comic">${escapeHtml(APP_SETTINGS.schoolName)}</p>` : '');
  if (APP_SETTINGS.schoolName) {
    const suffix = document.title.split('—').pop().trim();
    document.title = `${APP_SETTINGS.schoolName} — ${suffix}`;
  }
}

function applyFeatureFlags() {
  const off = Object.entries(APP_SETTINGS.features).filter(([, v]) => v === false).map(([k]) => k);
  if (!off.length) return;
  let banner = $('#feature-banner');
  if (!banner) {
    banner = document.createElement('div');
    banner.id = 'feature-banner';
    banner.className = 'w-full max-w-5xl mx-auto bg-amber-100 border border-amber-300 text-amber-900 text-xs font-bold rounded-xl px-3 py-2 mb-2';
    document.body.insertBefore(banner, document.body.firstChild);
  }
  banner.innerHTML = '⏳ Funções temporariamente desativadas pela equipe de gestão: ' +
    off.map(k => FEATURE_LABELS[k] || k).join(', ') + '.';
  off.forEach(key => {
    document.querySelectorAll(`[data-feature="${key}"]`).forEach(el => {
      el.setAttribute('disabled', 'true');
      el.classList.add('opacity-50', 'pointer-events-none');
      el.title = 'Desativado pela equipe de gestão';
    });
  });
}

// Registro do Service Worker (PWA): permite "Instalar aplicativo" no
// Chrome/Android e "Adicionar à Tela de Início" no Safari/iOS. Só roda em
// contexto seguro (https ou localhost/127.0.0.1).
if ('serviceWorker' in navigator) {
  const seguro = location.protocol === 'https:' ||
    /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  if (seguro) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => { /* sem suporte: seguir normal */ });
    });
  }
}
