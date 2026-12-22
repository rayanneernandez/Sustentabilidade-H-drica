-- Execute no Supabase: SQL Editor > New query > colar > Run
create table if not exists public.consumo (
  id            text primary key,                         -- ano-MM-UNIDADE
  ano           int  not null check (ano between 2000 and 2100),
  mes           int  not null check (mes between 1 and 12),
  unidade       text not null,
  consumo       numeric(12,2) not null check (consumo >= 0),
  colaboradores int,
  obs           text default '',
  atualizado_em timestamptz default now()
);
create index if not exists consumo_ano_idx on public.consumo (ano);

create table if not exists public.config (
  chave text primary key,                                 -- metas | unidades | seeded
  valor jsonb not null default '{}'::jsonb
);

-- O servidor usa a chave service_role (que ignora RLS). Com RLS ligada e sem políticas,
-- ninguém consegue ler/escrever direto pela chave pública (anon).
alter table public.consumo enable row level security;
alter table public.config  enable row level security;

-- energia, impressões e reciclagem
create table if not exists temas (id text primary key, tema text not null, dados jsonb not null);
create index if not exists temas_tema on temas (tema);
-- usuários (a senha é guardada como hash) e log de atividades
create table if not exists usuarios (id text primary key, email text unique not null, dados jsonb not null);
create table if not exists log (seq bigint generated always as identity primary key, em timestamptz not null, usuario text, dados jsonb not null);
alter table temas enable row level security;
alter table usuarios enable row level security;
alter table log enable row level security;
