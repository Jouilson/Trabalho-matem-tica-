// Camada de dados: PostgreSQL (produção no Render) com fallback em memória
// para desenvolvimento local sem DATABASE_URL. A mesma interface é usada pelo
// server.js nos dois modos.

const crypto = require('crypto');

let pool = null;
let usingPg = false;

if (process.env.DATABASE_URL) {
  try {
    const { Pool } = require('pg');
    const localDb = /postgres:\/\/[^@/]*@(localhost|127\.0\.0\.1|::1)(:|\/|$)/.test(process.env.DATABASE_URL);
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: localDb ? false : { rejectUnauthorized: false },
      max: 5,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000
    });
    usingPg = true;
  } catch (_) {
    pool = null;
    usingPg = false;
  }
}

// ---------- Persistência local em arquivo (modo desktop/offline) ----------
// Quando FILE_DB_PATH existe (e não há DATABASE_URL), o mesmo estado em memória
// é salvo em um JSON atômico, para os dados sobreviverem ao fechamento do app
// (Electron local). Não substitui o PostgreSQL para uso entre vários aparelhos.
const FILE_DB_PATH = process.env.FILE_DB_PATH || '';
let usingFile = Boolean(FILE_DB_PATH) && !usingPg;
let saveTimer = null;

function serializeMem() {
  return {
    professors: mem.professors,
    admins: mem.admins,
    students: mem.students,
    works: mem.works,
    teams: mem.teams,
    memberships: Array.from(mem.memberships.values()),
    settings: mem.settings,
    seq: mem.seq
  };
}

function scheduleSave() {
  if (!usingFile) return;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      const fs = require('fs');
      const path = require('path');
      fs.mkdirSync(path.dirname(FILE_DB_PATH), { recursive: true });
      const tmp = `${FILE_DB_PATH}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(serializeMem(), null, 2));
      fs.renameSync(tmp, FILE_DB_PATH);
    } catch (err) {
      console.error('Falha ao salvar banco local:', err.message);
    }
  }, 400);
}

function loadFile() {
  try {
    const fs = require('fs');
    if (!fs.existsSync(FILE_DB_PATH)) return;
    const raw = JSON.parse(fs.readFileSync(FILE_DB_PATH, 'utf8'));
    mem.professors = Array.isArray(raw.professors) ? raw.professors : [];
    mem.admins = Array.isArray(raw.admins) ? raw.admins : [];
    mem.students = Array.isArray(raw.students) ? raw.students : [];
    mem.works = Array.isArray(raw.works) ? raw.works : [];
    mem.teams = Array.isArray(raw.teams) ? raw.teams : [];
    mem.memberships = new Map((Array.isArray(raw.memberships) ? raw.memberships : [])
      .map((m) => [Number(m.studentId), m]));
    mem.settings = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
    mem.seq = raw.seq && typeof raw.seq === 'object'
      ? { student: raw.seq.student || 1, work: raw.seq.work || 1, team: raw.seq.team || 1 }
      : { student: 1, work: 1, team: 1 };
    console.log(`Banco local carregado: ${FILE_DB_PATH}`);
  } catch (err) {
    console.error('Falha ao ler banco local:', err.message);
  }
}

// ---------- Estado em memória (desenvolvimento) ----------
const mem = {
  professors: [],
  admins: [],
  students: [],
  memberships: new Map(),
  works: [],
  teams: [],
  settings: {},
  seq: { student: 1, work: 1, team: 1 }
};

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  return `${salt}:${crypto.scryptSync(String(password), salt, 64).toString('hex')}`;
}

function verifyPassword(password, storedValue) {
  try {
    const [salt, storedHash] = String(storedValue || '').split(':');
    if (!salt || !storedHash) return false;
    const candidate = crypto.scryptSync(String(password), salt, 64);
    const stored = Buffer.from(storedHash, 'hex');
    return candidate.length === stored.length && crypto.timingSafeEqual(candidate, stored);
  } catch (_) {
    return false;
  }
}

function normalizeName(value) {
  return String(value || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .trim().replace(/\s+/g, ' ').toLowerCase();
}

function parseSettingValue(raw, fallback) {
  if (raw == null) return fallback;
  try {
    if (raw.startsWith('{') || raw.startsWith('[')) return JSON.parse(raw);
    return raw;
  } catch (_) {
    return fallback;
  }
}

// ---------- Mappers (Postgres -> objeto JS) ----------
function professorRow(r) {
  return {
    email: r.email,
    fullName: r.full_name,
    school: r.school,
    discipline: r.discipline,
    passwordHash: r.password_hash,
    createdAt: r.created_at
  };
}
function adminRow(r) {
  return { email: r.email, passwordHash: r.password_hash, provisional: Boolean(r.provisional), createdAt: r.created_at };
}
function studentRow(r) {
  return { id: r.id, fullName: r.full_name, school: r.school, series: r.series, email: r.email, createdAt: r.created_at };
}
function workRow(r) {
  return {
    id: r.id,
    professorEmail: r.professor_email,
    discipline: r.discipline,
    subject: r.subject,
    teamCount: r.team_count,
    membersPerTeam: r.members_per_team,
    criteria: r.criteria || '',
    startDate: r.start_date,
    dueDate: r.due_date,
    proposal: r.proposal || {},
    status: r.status,
    createdAt: r.created_at
  };
}
function teamRow(r) {
  return {
    id: r.id,
    workId: r.work_id,
    name: r.name,
    theme: r.theme || '',
    subtheme: r.subtheme || '',
    members: r.members || [],
    selectedTitle: r.selected_title || '',
    docContent: r.doc_content || '',
    chat: r.chat || [],
    aiChat: r.ai_chat || [],
    finished: Boolean(r.finished),
    submittedAt: r.submitted_at,
    updatedAt: r.updated_at
  };
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS professors (
  email TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  school TEXT NOT NULL,
  discipline TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS admins (
  email TEXT PRIMARY KEY,
  password_hash TEXT NOT NULL,
  provisional BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS students (
  id SERIAL PRIMARY KEY,
  full_name TEXT NOT NULL,
  school TEXT NOT NULL,
  series TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS memberships (
  student_id INT PRIMARY KEY,
  work_id INT NOT NULL,
  team_id INT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS works (
  id SERIAL PRIMARY KEY,
  professor_email TEXT NOT NULL,
  discipline TEXT NOT NULL,
  subject TEXT NOT NULL,
  team_count INT NOT NULL,
  members_per_team INT NOT NULL,
  criteria TEXT NOT NULL DEFAULT '',
  start_date DATE NOT NULL,
  due_date DATE NOT NULL,
  proposal JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'aberto',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS teams_v2 (
  id SERIAL PRIMARY KEY,
  work_id INT NOT NULL REFERENCES works(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  theme TEXT NOT NULL DEFAULT '',
  subtheme TEXT NOT NULL DEFAULT '',
  members JSONB NOT NULL DEFAULT '[]'::jsonb,
  selected_title TEXT NOT NULL DEFAULT '',
  doc_content TEXT NOT NULL DEFAULT '',
  chat JSONB NOT NULL DEFAULT '[]'::jsonb,
  ai_chat JSONB NOT NULL DEFAULT '[]'::jsonb,
  finished BOOLEAN NOT NULL DEFAULT FALSE,
  submitted_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
`;

const store = {
  usingPg,
  usingFile,

  async init() {
    if (usingPg) {
      await pool.query(SCHEMA);
      return;
    }
    if (usingFile) loadFile();
  },

  // ---------- Professores ----------
  async upsertProfessor(email, data) {
    if (usingPg) {
      await pool.query(
        `INSERT INTO professors (email, full_name, school, discipline, password_hash)
         VALUES ($1,$2,$3,$4,$5)
         ON CONFLICT (email) DO UPDATE SET
           full_name=EXCLUDED.full_name, school=EXCLUDED.school,
           discipline=EXCLUDED.discipline, password_hash=EXCLUDED.password_hash`,
        [email, data.fullName, data.school, data.discipline, data.passwordHash]
      );
      return this.getProfessor(email);
    }
    const existing = mem.professors.find(p => p.email === email);
    const row = { ...(existing || {}), ...data, email, createdAt: existing?.createdAt || new Date().toISOString() };
    mem.professors = mem.professors.filter(p => p.email !== email);
    mem.professors.push(row);
    scheduleSave();
    return row;
  },

  async getProfessor(email) {
    if (usingPg) {
      const r = await pool.query('SELECT * FROM professors WHERE email=$1', [email]);
      return r.rows[0] ? professorRow(r.rows[0]) : null;
    }
    return mem.professors.find(p => p.email === email) || null;
  },

  async listProfessors() {
    if (usingPg) {
      const r = await pool.query('SELECT * FROM professors ORDER BY full_name');
      return r.rows.map(professorRow);
    }
    return mem.professors;
  },

  async listAdmins() {
    if (usingPg) {
      const r = await pool.query('SELECT * FROM admins ORDER BY email');
      return r.rows.map(adminRow);
    }
    return mem.admins;
  },

  // ---------- Administradores ----------
  async upsertAdmin(email, passwordHash, provisional = true) {
    if (usingPg) {
      await pool.query(
        `INSERT INTO admins (email, password_hash, provisional)
         VALUES ($1,$2,$3)
         ON CONFLICT (email) DO UPDATE SET password_hash=EXCLUDED.password_hash, provisional=EXCLUDED.provisional`,
        [email, passwordHash, provisional]
      );
      return this.getAdmin(email);
    }
    mem.admins = mem.admins.filter(a => a.email !== email);
    mem.admins.push({ email, passwordHash, provisional, createdAt: new Date().toISOString() });
    scheduleSave();
  },

  async getAdmin(email) {
    if (usingPg) {
      const r = await pool.query('SELECT * FROM admins WHERE email=$1', [email]);
      return r.rows[0] ? adminRow(r.rows[0]) : null;
    }
    return mem.admins.find(a => a.email === email) || null;
  },

  async removeAdmin(email) {
    if (usingPg) {
      const r = await pool.query('DELETE FROM admins WHERE email=$1 RETURNING email', [email]);
      return r.rowCount > 0;
    }
    const before = mem.admins.length;
    mem.admins = mem.admins.filter(a => a.email !== email);
    scheduleSave();
    return mem.admins.length < before;
  },

  // ---------- Configurações globais (marca da escola e funções do app) ----------
  async getSetting(key, fallback = null) {
    if (usingPg) {
      const r = await pool.query('SELECT value FROM settings WHERE key=$1', [key]);
      if (!r.rows[0]) return fallback;
      return parseSettingValue(r.rows[0].value, fallback);
    }
    return Object.prototype.hasOwnProperty.call(mem.settings, key) ? mem.settings[key] : fallback;
  },

  async setSetting(key, value) {
    const raw = typeof value === 'string' ? value : JSON.stringify(value);
    if (usingPg) {
      await pool.query(
        `INSERT INTO settings (key, value) VALUES ($1,$2)
         ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_at=NOW()`,
        [key, raw]
      );
      return this.getSetting(key);
    }
    mem.settings[key] = typeof value === 'string' ? value : value;
    scheduleSave();
    return mem.settings[key];
  },

  async getAllSettings() {
    if (usingPg) {
      const r = await pool.query('SELECT key, value FROM settings ORDER BY key');
      const out = {};
      for (const row of r.rows) out[row.key] = parseSettingValue(row.value, null);
      return out;
    }
    return { ...mem.settings };
  },

  // ---------- Zona de perigo: apagar todos os dados do app ----------
  // Mantém administradores e configurações de marca/funções.
  async resetAppData() {
    if (usingPg) {
      await pool.query(
        'TRUNCATE TABLE teams_v2, works, memberships, students, professors RESTART IDENTITY'
      );
      return true;
    }
    mem.professors = [];
    mem.students = [];
    mem.works = [];
    mem.teams = [];
    mem.memberships = new Map();
    mem.seq = { student: 1, work: 1, team: 1 };
    scheduleSave();
    return true;
  },

  // ---------- Alunos ----------
  async createStudent({ fullName, school, series, email }) {
    if (usingPg) {
      const r = await pool.query(
        `INSERT INTO students (full_name, school, series, email)
         VALUES ($1,$2,$3,$4) RETURNING *`,
        [fullName, school, series, email]
      );
      return studentRow(r.rows[0]);
    }
    const row = { id: mem.seq.student++, fullName, school, series, email, createdAt: new Date().toISOString() };
    mem.students.push(row);
    scheduleSave();
    return row;
  },

  async findStudentByNameSeries(name, series) {
    const target = normalizeName(name);
    if (usingPg) {
      const r = await pool.query('SELECT * FROM students WHERE series=$1 ORDER BY id', [series]);
      return r.rows.map(studentRow).find(s => normalizeName(s.fullName) === target) || null;
    }
    return mem.students.find(s => s.series === series && normalizeName(s.fullName) === target) || null;
  },

  async getStudentByEmail(email) {
    if (usingPg) {
      const r = await pool.query('SELECT * FROM students WHERE email=$1', [String(email).toLowerCase()]);
      return r.rows[0] ? studentRow(r.rows[0]) : null;
    }
    return mem.students.find(s => s.email === String(email).toLowerCase()) || null;
  },

  async getStudent(id) {
    if (usingPg) {
      const r = await pool.query('SELECT * FROM students WHERE id=$1', [id]);
      return r.rows[0] ? studentRow(r.rows[0]) : null;
    }
    return mem.students.find(s => s.id === Number(id)) || null;
  },

  async listStudents() {
    if (usingPg) {
      const r = await pool.query('SELECT * FROM students ORDER BY id');
      return r.rows.map(studentRow);
    }
    return mem.students;
  },

  // ---------- Vínculo aluno -> equipe (uma única vez) ----------
  async setMembership(studentId, workId, teamId) {
    if (usingPg) {
      await pool.query(
        `INSERT INTO memberships (student_id, work_id, team_id)
         VALUES ($1,$2,$3)
         ON CONFLICT (student_id) DO UPDATE SET work_id=EXCLUDED.work_id, team_id=EXCLUDED.team_id, created_at=NOW()`,
        [studentId, workId, teamId]
      );
      return this.getMembership(studentId);
    }
    const row = { studentId: Number(studentId), workId, teamId, createdAt: new Date().toISOString() };
    mem.memberships.set(Number(studentId), row);
    scheduleSave();
    return row;
  },

  async getMembership(studentId) {
    if (usingPg) {
      const r = await pool.query('SELECT * FROM memberships WHERE student_id=$1', [studentId]);
      if (!r.rows[0]) return null;
      return { studentId: r.rows[0].student_id, workId: r.rows[0].work_id, teamId: r.rows[0].team_id, createdAt: r.rows[0].created_at };
    }
    return mem.memberships.get(Number(studentId)) || null;
  },

  async listMemberships() {
    if (usingPg) {
      const r = await pool.query('SELECT * FROM memberships ORDER BY student_id');
      return r.rows.map(row => ({
        studentId: row.student_id, workId: row.work_id, teamId: row.team_id, createdAt: row.created_at
      }));
    }
    return Array.from(mem.memberships.values());
  },

  // ---------- Trabalhos ----------
  async createWork(data) {
    if (usingPg) {
      const r = await pool.query(
        `INSERT INTO works (professor_email, discipline, subject, team_count, members_per_team, criteria, start_date, due_date, proposal)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb) RETURNING *`,
        [data.professorEmail, data.discipline, data.subject, data.teamCount, data.membersPerTeam,
         data.criteria, data.startDate, data.dueDate, JSON.stringify(data.proposal || {})]
      );
      return workRow(r.rows[0]);
    }
    const row = {
      id: mem.seq.work++,
      professorEmail: data.professorEmail, discipline: data.discipline, subject: data.subject,
      teamCount: data.teamCount, membersPerTeam: data.membersPerTeam, criteria: data.criteria || '',
      startDate: data.startDate, dueDate: data.dueDate, proposal: data.proposal || {},
      status: 'aberto', createdAt: new Date().toISOString()
    };
    mem.works.push(row);
    scheduleSave();
    return row;
  },

  async getWork(id) {
    if (usingPg) {
      const r = await pool.query('SELECT * FROM works WHERE id=$1', [id]);
      return r.rows[0] ? workRow(r.rows[0]) : null;
    }
    return mem.works.find(w => w.id === Number(id)) || null;
  },

  async listWorks(professorEmail) {
    if (usingPg) {
      const sql = professorEmail
        ? 'SELECT * FROM works WHERE professor_email=$1 ORDER BY id DESC'
        : 'SELECT * FROM works ORDER BY id DESC';
      const r = await pool.query(sql, professorEmail ? [professorEmail] : []);
      return r.rows.map(workRow);
    }
    return mem.works.filter(w => !professorEmail || w.professorEmail === professorEmail);
  },

  async updateWork(id, fields) {
    if (usingPg) {
      const map = { status: 'status' };
      const sets = []; const values = [id];
      for (const [k, v] of Object.entries(fields)) {
        if (!map[k]) continue;
        values.push(v); sets.push(`${map[k]}=$${values.length}`);
      }
      if (sets.length) await pool.query(`UPDATE works SET ${sets.join(', ')} WHERE id=$1`, values);
      return this.getWork(id);
    }
    const w = await this.getWork(id);
    if (w) { Object.assign(w, fields); scheduleSave(); }
    return w;
  },

  // ---------- Equipes ----------
  async createTeams(workId, list) {
    const created = [];
    for (const t of list) {
      if (usingPg) {
        const r = await pool.query(
          `INSERT INTO teams_v2 (work_id, name, theme, subtheme) VALUES ($1,$2,$3,$4) RETURNING *`,
          [workId, t.name, t.theme || '', t.subtheme || '']
        );
        created.push(teamRow(r.rows[0]));
      } else {
        const row = {
          id: mem.seq.team++, workId, name: t.name, theme: t.theme || '', subtheme: t.subtheme || '',
          members: [], selectedTitle: '', docContent: '', chat: [], aiChat: [],
          finished: false, submittedAt: null, updatedAt: new Date().toISOString()
        };
        mem.teams.push(row);
        created.push(row);
      }
    }
    if (!usingPg) scheduleSave();
    return created;
  },

  async listTeams(workId) {
    if (usingPg) {
      const r = await pool.query('SELECT * FROM teams_v2 WHERE work_id=$1 ORDER BY id', [workId]);
      return r.rows.map(teamRow);
    }
    return mem.teams.filter(t => t.workId === Number(workId));
  },

  async getTeam(id) {
    if (usingPg) {
      const r = await pool.query('SELECT * FROM teams_v2 WHERE id=$1', [id]);
      return r.rows[0] ? teamRow(r.rows[0]) : null;
    }
    return mem.teams.find(t => t.id === Number(id)) || null;
  },

  async updateTeam(id, fields) {
    if (usingPg) {
      const cols = {
        members: ['members', 'jsonb'], theme: ['theme', 'text'], subtheme: ['subtheme', 'text'],
        selectedTitle: ['selected_title', 'text'], docContent: ['doc_content', 'text'],
        chat: ['chat', 'jsonb'], aiChat: ['ai_chat', 'jsonb'],
        finished: ['finished', 'boolean'], submittedAt: ['submitted_at', 'timestamptz']
      };
      const sets = []; const values = [id];
      for (const [key, value] of Object.entries(fields)) {
        const col = cols[key];
        if (!col) continue;
        values.push(col[1] === 'jsonb' ? JSON.stringify(value) : value);
        sets.push(`${col[0]}=$${values.length}${col[1] === 'jsonb' ? '::jsonb' : ''}`);
      }
      if (sets.length) {
        sets.push('updated_at=NOW()');
        await pool.query(`UPDATE teams_v2 SET ${sets.join(', ')} WHERE id=$1`, values);
      }
      return this.getTeam(id);
    }
    const t = await this.getTeam(id);
    if (t) {
      Object.assign(t, fields);
      t.updatedAt = new Date().toISOString();
      scheduleSave();
    }
    return t;
  }
};

module.exports = { store, hashPassword, verifyPassword, normalizeName };
