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
