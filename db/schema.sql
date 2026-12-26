-- Schema da versão 2.0 — Plataforma de Trabalhos em Equipe
-- Execute no PostgreSQL do Render (ou local). As tabelas são criadas automaticamente
-- pelo servidor na inicialização; este arquivo serve como referência e migração manual.
-- A tabela antiga teams(grade, name...) da versão 1 pode ser mantida sem uso.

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
  student_id INT PRIMARY KEY REFERENCES students(id) ON DELETE CASCADE,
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
