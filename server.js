// Jornada de Trabalhos Colaborativa — Backend (Express + Socket.io + PostgreSQL)
// Alunos (equipes e trabalhos por disciplina), Professores (cadastro/login e
// criação de trabalho com 3 exemplos gerados por IA) e Administrador (visão geral).

const express = require('express');
const http = require('http');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const { Server } = require('socket.io');

const { store, hashPassword, verifyPassword, normalizeName } = require('./lib/store');
const { DISCIPLINES, generateProposals, tryRemoteAI } = require('./lib/proposals');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

const PORT = process.env.PORT || 3000;
const SUPPORT_KEY = process.env.SUPPORT_KEY || '';

app.use(express.json({ limit: '5mb' }));
// Aceita tanto a pasta padronizada `public/` quanto `Public/` (uploads feitos
// pelo navegador podem manter a letra maiúscula; o Render usa Linux, sensível
// a maiúsculas, por isso servimos a pasta que existir).
['public', 'Public']
  .map((dirName) => path.join(__dirname, dirName))
  .filter((dirPath) => fs.existsSync(dirPath))
  .forEach((dirPath) => app.use(express.static(dirPath)));

// ---------- Sessões e recuperação (em memória por processo) ----------
const profSessions = new Map();
const admSessions = new Map();
const recoveryCodes = new Map();

const SESSION_MS = 24 * 60 * 60 * 1000;

function readCookie(req, name) {
  const match = (req.headers.cookie || '').match(new RegExp(`(?:^|;\\s*)${name}=([a-f0-9]+)`));
  return match ? match[1] : null;
}

function setSessionCookie(res, name, token) {
  res.setHeader('Set-Cookie', `${name}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=86400`);
}

function clearCookie(res, name) {
  res.setHeader('Set-Cookie', `${name}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`);
}

function requireProfessor(req, res, next) {
  const token = readCookie(req, 'prof_token');
  const session = token && profSessions.get(token);
  if (!session || session.exp < Date.now()) {
    if (token) profSessions.delete(token);
    return res.status(401).json({ ok: false, error: 'Faça login como professor.' });
  }
  req.professor = session;
  next();
}

function requireAdmin(req, res, next) {
  const token = readCookie(req, 'adm_token');
  const session = token && admSessions.get(token);
  if (!session || session.exp < Date.now()) {
    if (token) admSessions.delete(token);
    return res.status(401).json({ ok: false, error: 'Faça login como administrador.' });
  }
  req.admin = session;
  next();
}

// Senha do professor: 6 a 8 caracteres, com maiúscula, minúscula, número e símbolo.
function validProfessorPassword(pw) {
  return typeof pw === 'string' &&
    /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9\s]).{6,8}$/.test(pw);
}

function passwordPolicyError(pw) {
  if (typeof pw !== 'string' || pw.length < 6 || pw.length > 8) return 'A senha deve ter de 6 a 8 caracteres.';
  if (!/[a-z]/.test(pw)) return 'A senha deve conter pelo menos uma letra minúscula.';
  if (!/[A-Z]/.test(pw)) return 'A senha deve conter pelo menos uma letra maiúscula.';
  if (!/\d/.test(pw)) return 'A senha deve conter pelo menos um número.';
  if (!/[^A-Za-z0-9\s]/.test(pw)) return 'A senha deve conter pelo menos um caractere especial (!@#$%&*...).';
  return null;
}

function htmlToText(html) {
  return String(html || '')
    .replace(/<\s*(script|style)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|li|tr)>/gi, '\n')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>').replace(/&quot;/gi, '"').replace(/&#39;/g, "'")
    .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

async function sendEmail(toEmail, payload) {
  try {
    const response = await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(toEmail)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await response.json().catch(() => ({}));
    const accepted = response.ok && (
      data.success === true || data.success === 'true' ||
      String(data.message || '').toLowerCase().includes('success')
    );
    return { ok: accepted, message: accepted ? 'E-mail enviado.' : (data.message || 'Serviço de e-mail não confirmou.') };
  } catch (err) {
    return { ok: false, message: 'Falha de conexão com o serviço de e-mail.' };
  }
}

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

// ---------- Orientador de pesquisa dos alunos ----------
// Se AI_API_KEY estiver configurada, a pergunta vai para a IA compatível
// com OpenAI; sem chave, usam-se as orientações locais por fase.
function localAssistantReply(work, question) {
  const meta = DISCIPLINES[work.discipline] || {};
  const fases = (work.proposal && work.proposal.fases) || [];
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
  return `${fase} Escrevam com as palavras da equipe, sem copiar e colar, e anotem as fontes que consultaram sobre ${meta.label || 'o tema'} — "${work.subject}".`;
}

async function askRemoteAssistant(context) {
  const apiKey = process.env.AI_API_KEY;
  if (!apiKey) return null;
  const base = (process.env.AI_API_BASE || 'https://api.openai.com/v1').replace(/\/$/, '');
  const faseText = (context.fases || [])
    .map((f) => `Fase ${f.numero} ${f.titulo}: ${f.pergunta} (dica: ${f.dica || ''})`).join('\n');
  const system = 'Você é um orientador pedagógico de uma turma brasileira do ensino fundamental ou médio. Responda em português simples, em 2 a 4 frases curtas, incentivando a pesquisa com as próprias palavras (nunca copiar e colar) e indicando em qual fase do trabalho a resposta se encaixa. Não invente números, dados ou fontes; oriente onde pesquisar quando faltar informação.';
  const prompt = `Disciplina: ${context.disciplineLabel}
Assunto do trabalho: ${context.subject}
Equipe: ${context.teamName}
Tema da equipe: ${context.theme || '-'}
Subtema da equipe: ${context.subtheme || '-'}

Fases do trabalho:
${faseText}

Pergunta dos alunos: ${context.question}`;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    const response = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: process.env.AI_MODEL || 'gpt-4o-mini',
        messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }],
        temperature: 0.5,
        max_tokens: 350
      }),
      signal: controller.signal
    });
    clearTimeout(timer);
    if (!response.ok) return null;
    const data = await response.json();
    const text = String(data?.choices?.[0]?.message?.content || '').trim();
    return text || null;
  } catch (_) {
    return null;
  }
}

function lockReasons(work, team) {
  const reasons = [];
  const today = todayISO();
  if (work.startDate && today < work.startDate) reasons.push('nao_iniciado');
  if (work.dueDate && today > work.dueDate) reasons.push('prazo_encerrado');
  if (team.members.length < work.membersPerTeam) reasons.push('equipe_incompleta');
  if (team.finished) reasons.push('concluido');
  return reasons;
}

function teamProgress(team, work) {
  const docChars = htmlToText(team.docContent).length;
  const full = team.members.length >= work.membersPerTeam;
  let progress = 0;
  if (team.members.length > 0) progress += 25;
  if (team.selectedTitle) progress += 20;
  if (docChars > 0) progress += 35;
  if (team.finished) progress += 20;
  return {
    members: team.members.length,
    max: work.membersPerTeam,
    full,
    finished: team.finished,
    docChars,
    progress,
    status: team.finished ? 'concluida' : team.members.length ? 'andamento' : 'vazia'
  };
}

function publicWork(work, teams, professor) {
  const meta = DISCIPLINES[work.discipline] || { label: work.discipline, emoji: '📚' };
  return {
    id: work.id,
    discipline: work.discipline,
    disciplineLabel: meta.label,
    emoji: meta.emoji,
    subject: work.subject,
    criteria: work.criteria,
    teamCount: work.teamCount,
    membersPerTeam: work.membersPerTeam,
    startDate: work.startDate,
    dueDate: work.dueDate,
    status: work.status,
    proposal: work.proposal || {},
    professor: professor ? {
      name: professor.fullName,
      school: professor.school,
      email: professor.email,
      discipline: professor.discipline
    } : null,
    professorEmail: work.professorEmail,
    teams: (teams || []).map(t => ({
      id: t.id, name: t.name, theme: t.theme, subtheme: t.subtheme,
      members: t.members, selectedTitle: t.selectedTitle,
      finished: t.finished, progress: teamProgress(t, work)
    }))
  };
}

// ---------- Meta de disciplinas ----------
app.get('/api/meta/disciplinas', (req, res) => {
  res.json({
    disciplinas: Object.entries(DISCIPLINES).map(([id, d]) => ({ id, label: d.label, emoji: d.emoji }))
  });
});

app.get('/api/health', async (req, res) => {
  res.json({ ok: true, mode: store.usingPg ? 'postgres' : 'memoria-desenvolvimento' });
});

// ================= ALUNOS =================

app.post('/api/student/register', async (req, res) => {
  try {
    const fullName = String(req.body?.fullName || '').trim().slice(0, 120);
    const school = String(req.body?.school || '').trim().slice(0, 120);
    const series = String(req.body?.series || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();

    if (!fullName || !school || !series || !email) {
      return res.status(400).json({ ok: false, error: 'Preencha nome completo, escola, série e e-mail.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ ok: false, error: 'Informe um e-mail válido.' });
    }
    if (await store.getStudentByEmail(email)) {
      return res.status(400).json({ ok: false, error: 'Este e-mail já está cadastrado. Use a tela de login.' });
    }
    const student = await store.createStudent({ fullName, school, series, email });
    res.json({ ok: true, student: { id: student.id, fullName: student.fullName, school: student.school, series: student.series, email: student.email } });
  } catch (err) {
    console.error('register student:', err);
    res.status(500).json({ ok: false, error: 'Não foi possível cadastrar o aluno.' });
  }
});

app.post('/api/student/login', async (req, res) => {
  try {
    const name = String(req.body?.name || '').trim();
    const series = String(req.body?.series || '').trim();
    if (!name || !series) return res.status(400).json({ ok: false, registered: false, error: 'Informe o nome e a série.' });

    const student = await store.findStudentByNameSeries(name, series);
    if (!student) return res.json({ ok: true, registered: false });

    const membership = await store.getMembership(student.id);
    res.json({ ok: true, registered: true, student: { id: student.id, fullName: student.fullName, school: student.school, series: student.series, email: student.email }, membership });
  } catch (err) {
    console.error('login student:', err);
    res.status(500).json({ ok: false, error: 'Erro ao fazer login.' });
  }
});

app.get('/api/works/open', async (req, res) => {
  try {
    const works = await store.listWorks();
    const result = [];
    for (const work of works) {
      const teams = await store.listTeams(work.id);
      const professor = await store.getProfessor(work.professorEmail);
      result.push(publicWork(work, teams, professor));
    }
    res.json({ works: result });
  } catch (err) {
    console.error('works open:', err);
    res.status(500).json({ ok: false, error: 'Não foi possível carregar os trabalhos.' });
  }
});

app.get('/api/works/:id', async (req, res) => {
  try {
    const work = await store.getWork(Number(req.params.id));
    if (!work) return res.status(404).json({ ok: false, error: 'Trabalho não encontrado.' });
    const teams = await store.listTeams(work.id);
    const professor = await store.getProfessor(work.professorEmail);
    res.json({ work: publicWork(work, teams, professor) });
  } catch (err) {
    console.error('work detail:', err);
    res.status(500).json({ ok: false, error: 'Não foi possível carregar o trabalho.' });
  }
});

app.post('/api/teams/join', async (req, res) => {
  try {
    const studentId = Number(req.body?.studentId);
    const workId = Number(req.body?.workId);
    const teamId = Number(req.body?.teamId);

    const student = await store.getStudent(studentId);
    const work = await store.getWork(workId);
    const team = await store.getTeam(teamId);

    if (!student || !work || !team || team.workId !== workId) {
      return res.status(404).json({ ok: false, error: 'Dados inválidos.' });
    }

    const existing = await store.getMembership(studentId);
    if (existing && Number(existing.teamId) !== teamId) {
      return res.status(400).json({ ok: false, error: 'Você já escolheu uma equipe e não pode trocar de equipe.' });
    }
    if (existing && Number(existing.teamId) === teamId) {
      const professor = await store.getProfessor(work.professorEmail);
      return res.json({ ok: true, rejoined: true, team, work: publicWork(work, await store.listTeams(workId), professor) });
    }
    if (team.finished) return res.status(400).json({ ok: false, error: 'Esta equipe já concluiu o trabalho.' });
    if (team.members.some(m => Number(m.studentId) === studentId)) {
      await store.setMembership(studentId, workId, teamId);
      return res.json({ ok: true, rejoined: true, team, work: publicWork(work, await store.listTeams(workId)) });
    }
    if (team.members.length >= work.membersPerTeam) {
      return res.status(400).json({ ok: false, error: `Esta equipe já tem ${work.membersPerTeam} integrantes (lotada).` });
    }

    team.members.push({ studentId: student.id, name: student.fullName });
    const updated = await store.updateTeam(teamId, { members: team.members });
    await store.setMembership(studentId, workId, teamId);
    const professor = await store.getProfessor(work.professorEmail);
    io.to(`team:${teamId}`).emit('members-update', { members: updated.members, progress: teamProgress(updated, work) });

    res.json({ ok: true, team: updated, work: publicWork(work, await store.listTeams(workId), professor) });
  } catch (err) {
    console.error('team join:', err);
    res.status(500).json({ ok: false, error: 'Não foi possível entrar na equipe.' });
  }
});

app.get('/api/teams/:id/state', async (req, res) => {
  try {
    const team = await store.getTeam(Number(req.params.id));
    if (!team) return res.status(404).json({ ok: false, error: 'Equipe não encontrada.' });
    const work = await store.getWork(team.workId);
    const studentId = Number(req.query.studentId || req.query.student_id || 0);
    const member = team.members.some(m => Number(m.studentId) === studentId);
    const reasons = lockReasons(work, team);
    const professor = await store.getProfessor(work.professorEmail);

    const payload = {
      work: {
        id: work.id, discipline: work.discipline,
        disciplineLabel: (DISCIPLINES[work.discipline] || {}).label || work.discipline,
        emoji: (DISCIPLINES[work.discipline] || {}).emoji || '📚',
        subject: work.subject, criteria: work.criteria,
        startDate: work.startDate, dueDate: work.dueDate, membersPerTeam: work.membersPerTeam,
        proposal: work.proposal || {},
        professor: professor ? { name: professor.fullName, school: professor.school, email: professor.email, discipline: professor.discipline } : null
      },
      team: {
        id: team.id, name: team.name, theme: team.theme, subtheme: team.subtheme,
        members: team.members, selectedTitle: team.selectedTitle,
        finished: team.finished, submittedAt: team.submittedAt
      },
      reasons,
      member,
      progress: teamProgress(team, work)
    };

    if (member) {
      payload.team.docContent = team.docContent;
      payload.team.chat = team.chat;
      payload.team.aiChat = team.aiChat;
    }
    res.json(payload);
  } catch (err) {
    console.error('team state:', err);
    res.status(500).json({ ok: false, error: 'Não foi possível carregar a equipe.' });
  }
});

async function requireTeamMember(req, res) {
  const team = await store.getTeam(Number(req.params.id));
  if (!team) { res.status(404).json({ ok: false, error: 'Equipe não encontrada.' }); return null; }
  const studentId = Number(req.body?.studentId || 0);
  if (!team.members.some(m => Number(m.studentId) === studentId)) {
    res.status(403).json({ ok: false, error: 'Apenas os integrantes da equipe podem editar o trabalho.' }); return null;
  }
  const work = await store.getWork(team.workId);
  return { team, work };
}

app.post('/api/teams/:id/save', async (req, res) => {
  try {
    const found = await requireTeamMember(req, res);
    if (!found) return;
    const { team, work } = found;
    if (team.finished) return res.status(403).json({ ok: false, error: 'Este trabalho já foi enviado e não pode mais ser editado.' });
    if (team.members.length < work.membersPerTeam) return res.status(403).json({ ok: false, error: 'A equipe ainda não está completa.' });

    const docContent = String(req.body?.docContent || '').slice(0, 2000000);
    await store.updateTeam(team.id, { docContent });
    res.json({ ok: true, savedAt: new Date().toISOString() });
  } catch (err) {
    console.error('save team:', err);
    res.status(500).json({ ok: false, error: 'Falha ao salvar o trabalho.' });
  }
});

app.post('/api/teams/:id/title', async (req, res) => {
  try {
    const found = await requireTeamMember(req, res);
    if (!found) return;
    if (found.team.finished) return res.status(403).json({ ok: false, error: 'Trabalho concluído; título não pode mais ser alterado.' });
    const title = String(req.body?.title || '').slice(0, 200);
    const updated = await store.updateTeam(found.team.id, { selectedTitle: title });
    io.to(`team:${found.team.id}`).emit('title-update', { title });
    res.json({ ok: true, team: updated });
  } catch (err) {
    console.error('team title:', err);
    res.status(500).json({ ok: false, error: 'Não foi possível salvar o título.' });
  }
});

app.post('/api/teams/:id/ai', async (req, res) => {
  try {
    const found = await requireTeamMember(req, res);
    if (!found) return;
    const entries = Array.isArray(req.body?.entries) ? req.body.entries.slice(-200) : [];
    await store.updateTeam(found.team.id, { aiChat: entries });
    res.json({ ok: true });
  } catch (err) {
    console.error('ai save:', err);
    res.status(500).json({ ok: false, error: 'Não foi possível salvar a conversa com a IA.' });
  }
});

app.post('/api/teams/:id/ai/ask', async (req, res) => {
  try {
    const found = await requireTeamMember(req, res);
    if (!found) return;
    const { team, work } = found;
    const question = String(req.body?.question || '').trim().slice(0, 500);
    if (!question) return res.status(400).json({ ok: false, error: 'Escreva a pergunta antes de enviar.' });

    const meta = DISCIPLINES[work.discipline] || {};
    const fases = (work.proposal && work.proposal.fases) || [];
    let reply = await askRemoteAssistant({
      disciplineLabel: meta.label || work.discipline,
      subject: work.subject,
      teamName: team.name,
      theme: team.theme,
      subtheme: team.subtheme,
      fases,
      question
    });
    const remote = Boolean(reply);
    if (!reply) reply = localAssistantReply(work, question);
    res.json({ ok: true, remote, reply });
  } catch (err) {
    console.error('ai ask:', err);
    res.status(500).json({ ok: false, error: 'Não foi possível responder à pergunta.' });
  }
});

app.post('/api/teams/:id/submit', async (req, res) => {
  try {
    const found = await requireTeamMember(req, res);
    if (!found) return;
    const { team, work } = found;
    const professor = await store.getProfessor(work.professorEmail);

    if (team.finished) return res.json({ ok: true, already: true, message: 'O trabalho já foi enviado anteriormente.' });
    if (team.members.length < work.membersPerTeam) {
      return res.status(400).json({ ok: false, error: 'A equipe ainda não está completa; só é possível enviar quando todos os integrantes entraram.' });
    }
    const reasons = lockReasons(work, team);
    if (reasons.includes('prazo_encerrado')) return res.status(400).json({ ok: false, error: 'O prazo de entrega já encerrou.' });

    const meta = DISCIPLINES[work.discipline] || {};
    const emailResult = await sendEmail(professor?.email || '', {
      _subject: `Trabalho enviado — ${meta.label || work.discipline} — ${work.subject} — ${team.name}`,
      _template: 'table',
      _captcha: 'false',
      'Disciplina': meta.label || work.discipline,
      'Assunto': work.subject,
      'Tema': team.theme || '-',
      'Subtema': team.subtheme || '-',
      'Equipe': team.name,
      'Integrantes': team.members.map(m => m.name).join(', ') || '-',
      'Título da equipe': team.selectedTitle || '-',
      'Critérios de avaliação': work.criteria || '-',
      'Data de início': work.startDate || '-',
      'Data de entrega': work.dueDate || '-',
      'Conteúdo do trabalho': htmlToText(team.docContent) || '(conteúdo vazio)'
    });

    if (!emailResult.ok && !process.env.ALLOW_SUBMIT_WITHOUT_EMAIL) {
      return res.status(502).json({ ok: false, error: 'O e-mail ao professor não foi confirmado: ' + emailResult.message });
    }

    await store.updateTeam(team.id, { finished: true, submittedAt: new Date().toISOString() });
    io.to(`team:${team.id}`).emit('team-finished', { teamId: team.id });
    res.json({ ok: true, email: emailResult.ok, message: 'Trabalho concluído e enviado ao professor.' });
  } catch (err) {
    console.error('submit team:', err);
    res.status(500).json({ ok: false, error: 'Não foi possível enviar o trabalho.' });
  }
});

// ================= PROFESSORES =================

app.post('/api/professor/register', async (req, res) => {
  try {
    const fullName = String(req.body?.fullName || '').trim().slice(0, 120);
    const school = String(req.body?.school || '').trim().slice(0, 120);
    const discipline = String(req.body?.discipline || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!fullName || !school || !discipline || !email) {
      return res.status(400).json({ ok: false, error: 'Preencha nome completo, escola, disciplina e e-mail.' });
    }
    if (!DISCIPLINES[discipline]) return res.status(400).json({ ok: false, error: 'Selecione uma disciplina válida.' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ ok: false, error: 'Informe um e-mail válido.' });

    const policyError = passwordPolicyError(password);
    if (policyError) return res.status(400).json({ ok: false, error: policyError });

    if (await store.getProfessor(email)) {
      return res.status(400).json({ ok: false, error: 'Este e-mail já possui cadastro. Use a tela de login.' });
    }

    const professor = await store.upsertProfessor(email, {
      fullName, school, discipline, passwordHash: hashPassword(password)
    });

    const token = crypto.randomBytes(32).toString('hex');
    profSessions.set(token, { email, exp: Date.now() + SESSION_MS });
    setSessionCookie(res, 'prof_token', token);

    res.json({ ok: true, professor: { email: professor.email, fullName: professor.fullName, school: professor.school, discipline: professor.discipline } });
  } catch (err) {
    console.error('professor register:', err);
    res.status(500).json({ ok: false, error: 'Não foi possível cadastrar o professor.' });
  }
});

app.post('/api/professor/login', async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (!email || !password) return res.status(400).json({ ok: false, error: 'Informe e-mail e senha.' });

    const professor = await store.getProfessor(email);
    if (!professor || !verifyPassword(password, professor.passwordHash)) {
      return res.status(401).json({ ok: false, error: 'E-mail ou senha incorretos. Se ainda não tem cadastro, use "Cadastrar professor".' });
    }
    const token = crypto.randomBytes(32).toString('hex');
    profSessions.set(token, { email, exp: Date.now() + SESSION_MS });
    setSessionCookie(res, 'prof_token', token);
    res.json({ ok: true, professor: { email: professor.email, fullName: professor.fullName, school: professor.school, discipline: professor.discipline } });
  } catch (err) {
    console.error('professor login:', err);
    res.status(500).json({ ok: false, error: 'Erro ao verificar acesso.' });
  }
});

app.post('/api/professor/recovery', async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const professor = await store.getProfessor(email);
    if (!professor) return res.status(404).json({ ok: false, error: 'E-mail não cadastrado para professor.' });

    const previous = recoveryCodes.get(email);
    if (previous && Date.now() - previous.createdAt < 60000) {
      return res.status(429).json({ ok: false, error: 'Aguarde um minuto antes de solicitar outro código.' });
    }
    const code = String(crypto.randomInt(100000, 1000000));
    recoveryCodes.set(email, { code, createdAt: Date.now(), expiresAt: Date.now() + 15 * 60 * 1000, attempts: 0 });

    const result = await sendEmail(email, {
      _subject: 'Código de recuperação — Painel do Professor',
      _template: 'table',
      _captcha: 'false',
      'Código de recuperação': code,
      'Validade': '15 minutos',
      'Orientação': 'Use este código na tela de recuperação do painel do professor.'
    });
    if (!result.ok) {
      recoveryCodes.delete(email);
      return res.status(502).json({ ok: false, error: 'O serviço de e-mail recusou o envio. Tente novamente mais tarde.' });
    }
    res.json({ ok: true, message: 'Código enviado para o seu e-mail (verifique também o spam).' });
  } catch (err) {
    console.error('professor recovery:', err);
    res.status(500).json({ ok: false, error: 'Falha ao enviar o código.' });
  }
});

app.post('/api/professor/recovery/confirm', async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const code = String(req.body?.code || '').trim();
    const newPassword = String(req.body?.newPassword || '');
    const record = recoveryCodes.get(email);

    if (!record) return res.status(400).json({ ok: false, error: 'Solicite primeiro um código de recuperação.' });
    if (Date.now() > record.expiresAt) {
      recoveryCodes.delete(email);
      return res.status(400).json({ ok: false, error: 'Código expirado. Solicite outro.' });
    }
    record.attempts++;
    if (record.attempts > 5) {
      recoveryCodes.delete(email);
      return res.status(429).json({ ok: false, error: 'Limite de tentativas atingido. Solicite outro código.' });
    }
    if (code !== record.code) return res.status(400).json({ ok: false, error: 'Código incorreto.' });

    const policyError = passwordPolicyError(newPassword);
    if (policyError) return res.status(400).json({ ok: false, error: policyError });

    const professor = await store.getProfessor(email);
    if (!professor) return res.status(404).json({ ok: false, error: 'Professor não cadastrado.' });

    await store.upsertProfessor(email, {
      fullName: professor.fullName, school: professor.school,
      discipline: professor.discipline, passwordHash: hashPassword(newPassword)
    });
    recoveryCodes.delete(email);
    for (const [token, sess] of profSessions) if (sess.email === email) profSessions.delete(token);
    res.json({ ok: true, message: 'Senha redefinida. Entre com a nova senha.' });
  } catch (err) {
    console.error('recovery confirm:', err);
    res.status(500).json({ ok: false, error: 'Não foi possível redefinir a senha.' });
  }
});

app.post('/api/professor/change-password', requireProfessor, async (req, res) => {
  try {
    const currentPassword = String(req.body?.currentPassword || '');
    const newPassword = String(req.body?.newPassword || '');
    const professor = await store.getProfessor(req.professor.email);
    if (!professor || !verifyPassword(currentPassword, professor.passwordHash)) {
      return res.status(401).json({ ok: false, error: 'A senha atual está incorreta.' });
    }
    const policyError = passwordPolicyError(newPassword);
    if (policyError) return res.status(400).json({ ok: false, error: policyError });

    await store.upsertProfessor(professor.email, {
      fullName: professor.fullName, school: professor.school,
      discipline: professor.discipline, passwordHash: hashPassword(newPassword)
    });
    res.json({ ok: true, message: 'Senha alterada com sucesso.' });
  } catch (err) {
    console.error('change password:', err);
    res.status(500).json({ ok: false, error: 'Não foi possível alterar a senha.' });
  }
});

app.post('/api/professor/logout', (req, res) => {
  const token = readCookie(req, 'prof_token');
  if (token) profSessions.delete(token);
  clearCookie(res, 'prof_token');
  res.json({ ok: true });
});

app.get('/api/professor/me', requireProfessor, async (req, res) => {
  const professor = await store.getProfessor(req.professor.email);
  res.json({ professor: professor ? { email: professor.email, fullName: professor.fullName, school: professor.school, discipline: professor.discipline } : null });
});

app.post('/api/ai/proposals', async (req, res) => {
  try {
    const discipline = String(req.body?.discipline || '').trim();
    const subject = String(req.body?.subject || '').trim();
    if (!DISCIPLINES[discipline]) return res.status(400).json({ ok: false, error: 'Selecione uma disciplina.' });
    if (subject.length < 3) return res.status(400).json({ ok: false, error: 'Descreva o assunto do trabalho (pelo menos 3 caracteres).' });

    const remoteKey = Boolean(process.env.AI_API_KEY);
    let proposals = null;
    if (remoteKey) proposals = await tryRemoteAI(discipline, subject);
    const usedLocal = !proposals;
    if (usedLocal) proposals = generateProposals(discipline, subject);
    res.json({ ok: true, usedLocal, proposals });
  } catch (err) {
    console.error('proposals:', err);
    res.status(500).json({ ok: false, error: 'Não foi possível gerar os exemplos.' });
  }
});

app.post('/api/works', requireProfessor, async (req, res) => {
  try {
    const discipline = String(req.body?.discipline || '').trim();
    const subject = String(req.body?.subject || '').trim();
    const teamCount = Number(req.body?.teamCount);
    const membersPerTeam = Number(req.body?.membersPerTeam);
    const criteria = String(req.body?.criteria || '').trim();
    const startDate = String(req.body?.startDate || '');
    const dueDate = String(req.body?.dueDate || '');
    const proposal = req.body?.proposal || null;

    if (!DISCIPLINES[discipline]) return res.status(400).json({ ok: false, error: 'Disciplina inválida.' });
    if (subject.length < 3) return res.status(400).json({ ok: false, error: 'Informe o assunto do trabalho.' });
    if (!Number.isInteger(teamCount) || teamCount < 1 || teamCount > 20) return res.status(400).json({ ok: false, error: 'Quantidade de equipes inválida (1 a 20).' });
    if (!Number.isInteger(membersPerTeam) || membersPerTeam < 1 || membersPerTeam > 10) return res.status(400).json({ ok: false, error: 'Quantidade de integrantes por equipe inválida (1 a 10).' });
    if (!startDate || !dueDate) return res.status(400).json({ ok: false, error: 'Defina a data de início e a data de entrega.' });
    if (dueDate < startDate) return res.status(400).json({ ok: false, error: 'A data de entrega deve ser posterior à data de início.' });
    if (!proposal || !proposal.tema) return res.status(400).json({ ok: false, error: 'Escolha um dos 3 exemplos gerados pela IA.' });

    const work = await store.createWork({
      professorEmail: req.professor.email, discipline, subject, teamCount, membersPerTeam,
      criteria, startDate, dueDate, proposal
    });

    const names = Array.isArray(proposal.nomesEquipes) && proposal.nomesEquipes.length
      ? proposal.nomesEquipes
      : Array.from({ length: teamCount }, (_, i) => `Equipe ${i + 1}`);

    const teamRows = await store.createTeams(work.id, Array.from({ length: teamCount }, (_, i) => ({
      name: names[i % names.length],
      theme: proposal.tema || proposal.titulo || '',
      subtheme: proposal.subtema || ''
    })));

    const professor = await store.getProfessor(req.professor.email);
    res.json({ ok: true, work: publicWork(work, teamRows, professor), teams: teamRows });
  } catch (err) {
    console.error('create work:', err);
    res.status(500).json({ ok: false, error: 'Não foi possível criar o trabalho.' });
  }
});

app.get('/api/professor/works', requireProfessor, async (req, res) => {
  try {
    const works = await store.listWorks(req.professor.email);
    const result = [];
    for (const work of works) {
      const teams = await store.listTeams(work.id);
      const professor = await store.getProfessor(work.professorEmail);
      const publicW = publicWork(work, teams, professor);
      publicW.teams = teams.map(t => {
        const base = publicW.teams.find(p => p.id === t.id) || {};
        return { ...base, progress: teamProgress(t, work) };
      });
      result.push(publicW);
    }
    res.json({ works: result });
  } catch (err) {
    console.error('professor works:', err);
    res.status(500).json({ ok: false, error: 'Não foi possível carregar seus trabalhos.' });
  }
});

app.get('/api/professor/works/:id', requireProfessor, async (req, res) => {
  try {
    const work = await store.getWork(Number(req.params.id));
    if (!work || work.professorEmail !== req.professor.email) return res.status(403).json({ ok: false, error: 'Acesso negado.' });
    const teams = await store.listTeams(work.id);
    const professor = await store.getProfessor(work.professorEmail);
    res.json({ work: publicWork(work, teams, professor) });
  } catch (err) {
    console.error('professor work detail:', err);
    res.status(500).json({ ok: false, error: 'Não foi possível carregar o trabalho.' });
  }
});

app.get('/api/professor/teams/:id', requireProfessor, async (req, res) => {
  try {
    const team = await store.getTeam(Number(req.params.id));
    if (!team) return res.status(404).json({ ok: false, error: 'Equipe não encontrada.' });
    const work = await store.getWork(team.workId);
    if (work.professorEmail !== req.professor.email) return res.status(403).json({ ok: false, error: 'Acesso negado.' });
    const professor = await store.getProfessor(work.professorEmail);
    res.json({ team, work: publicWork(work, [], professor), progress: teamProgress(team, work) });
  } catch (err) {
    console.error('professor team detail:', err);
    res.status(500).json({ ok: false, error: 'Não foi possível carregar a equipe.' });
  }
});

// ================= ADMINISTRADOR =================

app.post('/api/admin/login', async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (!email || !password) return res.status(400).json({ ok: false, error: 'Informe e-mail e senha.' });
    const admin = await store.getAdmin(email);
    if (!admin || !verifyPassword(password, admin.passwordHash)) {
      return res.status(401).json({ ok: false, error: 'E-mail ou senha incorretos.' });
    }
    const token = crypto.randomBytes(32).toString('hex');
    admSessions.set(token, { email, exp: Date.now() + SESSION_MS });
    setSessionCookie(res, 'adm_token', token);
    res.json({ ok: true });
  } catch (err) {
    console.error('admin login:', err);
    res.status(500).json({ ok: false, error: 'Erro ao verificar acesso do administrador.' });
  }
});

app.post('/api/admin/logout', (req, res) => {
  const token = readCookie(req, 'adm_token');
  if (token) admSessions.delete(token);
  clearCookie(res, 'adm_token');
  res.json({ ok: true });
});

// Cadastro de administrador exclusivo da equipe de suporte (protegido por SUPPORT_KEY).
app.post('/api/support/admins', async (req, res) => {
  if (!SUPPORT_KEY) return res.status(501).json({ ok: false, error: 'SUPPORT_KEY não configurado no servidor.' });
  if (req.headers['x-support-key'] !== SUPPORT_KEY) {
    return res.status(403).json({ ok: false, error: 'Chave de suporte inválida.' });
  }
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ ok: false, error: 'E-mail inválido.' });
    if (password.length < 6) return res.status(400).json({ ok: false, error: 'A senha provisória deve ter pelo menos 6 caracteres.' });
    await store.upsertAdmin(email, hashPassword(password), true);
    res.json({ ok: true, message: 'Administrador cadastrado pela equipe de suporte.' });
  } catch (err) {
    console.error('support admin:', err);
    res.status(500).json({ ok: false, error: 'Não foi possível cadastrar o administrador.' });
  }
});

app.get('/api/admin/overview', requireAdmin, async (req, res) => {
  try {
    const professors = await store.listProfessors();
    const works = await store.listWorks();
    const worksOut = [];
    let teamsTotal = 0, membersTotal = 0, finishedTotal = 0;
    for (const work of works) {
      const teams = await store.listTeams(work.id);
      const prof = await store.getProfessor(work.professorEmail);
      const teamsOut = teams.map(t => {
        const p = teamProgress(t, work);
        teamsTotal++; membersTotal += t.members.length;
        if (t.finished) finishedTotal++;
        return {
          id: t.id, name: t.name, theme: t.theme, subtheme: t.subtheme,
          members: t.members, selectedTitle: t.selectedTitle, finished: t.finished,
          progress: p
        };
      });
      worksOut.push({
        id: work.id, discipline: work.discipline,
        disciplineLabel: (DISCIPLINES[work.discipline] || {}).label || work.discipline,
        emoji: (DISCIPLINES[work.discipline] || {}).emoji || '📚',
        subject: work.subject, criteria: work.criteria,
        startDate: work.startDate, dueDate: work.dueDate, status: work.status,
        professor: prof ? { name: prof.fullName, email: prof.email, school: prof.school, discipline: prof.discipline } : null,
        teams: teamsOut
      });
    }
    res.json({
      summary: { professors: professors.length, works: works.length, teams: teamsTotal, members: membersTotal, finished: finishedTotal },
      professors: professors.map(p => ({ email: p.email, fullName: p.fullName, school: p.school, discipline: p.discipline })),
      works: worksOut
    });
  } catch (err) {
    console.error('admin overview:', err);
    res.status(500).json({ ok: false, error: 'Não foi possível carregar a visão geral.' });
  }
});

app.get('/api/admin/teams/:id', requireAdmin, async (req, res) => {
  try {
    const team = await store.getTeam(Number(req.params.id));
    if (!team) return res.status(404).json({ ok: false, error: 'Equipe não encontrada.' });
    const work = await store.getWork(team.workId);
    const prof = await store.getProfessor(work.professorEmail);
    res.json({ team, work: publicWork(work, [], prof), progress: teamProgress(team, work) });
  } catch (err) {
    console.error('admin team:', err);
    res.status(500).json({ ok: false, error: 'Não foi possível carregar a equipe.' });
  }
});

// ---------- Socket.io em tempo real ----------
io.on('connection', (socket) => {
  socket.on('join-team', async ({ teamId, userName } = {}) => {
    const room = `team:${teamId}`;
    if (socket.data.room && socket.data.room !== room) socket.leave(socket.data.room);
    socket.join(room);
    socket.data.room = room;
    socket.data.userName = userName;
    io.to(room).emit('user-joined', { userName, online: countOnline(room) });
  });

  socket.on('chat', async ({ teamId, sender, text, time } = {}) => {
    try {
      const team = await store.getTeam(Number(teamId));
      if (!team || !String(text || '').trim()) return;
      const msg = {
        sender: String(sender || 'Aluno').slice(0, 100),
        text: String(text).trim().slice(0, 2000),
        time: time || new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
      };
      team.chat.push(msg);
      if (team.chat.length > 200) team.chat = team.chat.slice(-200);
      await store.updateTeam(teamId, { chat: team.chat });
      io.to(`team:${teamId}`).emit('chat', msg);
    } catch (err) { console.error('socket chat:', err); }
  });

  socket.on('doc-update', async ({ teamId, docContent, by } = {}) => {
    try {
      if (typeof docContent !== 'string' || docContent.length > 2000000) return;
      const team = await store.getTeam(Number(teamId));
      if (!team || team.finished) return;
      await store.updateTeam(teamId, { docContent });
      socket.to(`team:${teamId}`).emit('doc-update', { docContent, by });
    } catch (err) { console.error('socket doc-update:', err); }
  });

  socket.on('disconnect', () => {
    if (socket.data.room) {
      io.to(socket.data.room).emit('user-left', { userName: socket.data.userName, online: Math.max(0, countOnline(socket.data.room)) });
    }
  });
});

function countOnline(room) {
  const r = io.sockets.adapter.rooms.get(room);
  return r ? r.size : 0;
}

// ---------- Inicialização ----------
(async () => {
  await store.init();

  if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
    const existing = await store.getAdmin(process.env.ADMIN_EMAIL.toLowerCase());
    if (!existing) {
      await store.upsertAdmin(process.env.ADMIN_EMAIL.toLowerCase(), hashPassword(process.env.ADMIN_PASSWORD), true);
      console.log(`Administrador provisório criado: ${process.env.ADMIN_EMAIL}`);
    }
  }

  server.listen(PORT, () => {
    console.log(`Jornada de Trabalhos Colaborativa rodando na porta ${PORT} (${store.usingPg ? 'PostgreSQL' : 'memória local'})`);
  });
})().catch((err) => {
  console.error('Falha ao inicializar o servidor:', err);
  process.exit(1);
});

process.on('SIGTERM', async () => {
  process.exit(0);
});
