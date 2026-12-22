// Sustentabilidade SGB-CPRM — servidor sem dependências (Node >= 18). Dados em data/db.json (modo local) ou Supabase
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { build: buildXlsx } = require('./lib/xlsx');
const crypto = require('crypto');
const A = require('./lib/auth');

const PORT = process.env.PORT || 3000;
const PUB = path.join(__dirname, 'public');
const DB_FILE = path.join(__dirname, 'data', 'db.json');
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };

// ---------- seed: dados reais do painel SGB (consumo de água 2026, jan–out) ----------
function seed() {
  const registros = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'seed.json'), 'utf8')).map(([a, m, u, v]) => mk(a, m, u, v));
  return {
    registros,
    config: {
      metas: {},
      unidades: {
        'ERJ': { nome: 'Escritório Rio de Janeiro' },
        'SUREG-BE': { nome: 'Superintendência Regional de Belém' },
        'SUREG-BH': { nome: 'Superintendência Regional de Belo Horizonte' },
        'SUREG-GO': { nome: 'Superintendência Regional de Goiânia' },
        'SUREG-PA': { nome: 'Superintendência Regional de Porto Alegre' },
        'SUREG-SA': { nome: 'Superintendência Regional de Salvador' },
        'REPO': { nome: '', obs: 'Possui poço artesiano, não registra consumo.' },
      },
    },
  };
}
const mk = (ano, mes, unidade, consumo, colaboradores = null, obs = '') =>
  ({ id: `${ano}-${String(mes).padStart(2, '0')}-${unidade}`, ano, mes, unidade, consumo, colaboradores, obs, atualizadoEm: new Date().toISOString() });

// ---------- temas além da água: energia (kWh), impressões (und) e reciclagem (kg) ----------
const TEMAS = ['energia', 'impressoes', 'reciclagem'];
const mkT = (tema, ano, mes, unidade, tipo, quantidade, valor = null, obs = '') =>
  ({ id: [tema, ano, String(mes).padStart(2, '0'), unidade, tipo].join('|'), tema, ano, mes, unidade, tipo, quantidade, valor, obs, atualizadoEm: new Date().toISOString() });
const seedTemas = () => JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'temas.json'), 'utf8')).map(r => mkT(...r));

// ---------- armazenamento ----------
// Supabase (Postgres) quando SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY existem -> dados permanentes na nuvem.
// Sem elas: modo "mock" — arquivo data/db.json (local) ou /tmp (Vercel, some quando a função reinicia).
const SB_URL = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || '';
const USE_SB = !!(SB_URL && SB_KEY);
const TMP_FILE = path.join(os.tmpdir(), 'sgb-consumo-db.json');
const CFG0 = () => ({ metas: {}, unidades: {} });
const chunk = (a, n) => { const o = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o; };

// --- modo arquivo / mock ---
let db;
function fileLoad() {
  if (!db) {
    for (const f of [DB_FILE, TMP_FILE]) { try { db = JSON.parse(fs.readFileSync(f, 'utf8')); break; } catch {} }
    if (!db) { db = seed(); fileSave(); }
  }
  db.temas ||= seedTemas(); db.usuarios ||= []; db.log ||= [];
  db.config ||= CFG0(); db.config.metas ||= {}; db.config.unidades ||= {};
  return db;
}
function fileSave() {
  const txt = JSON.stringify(db, null, 2);
  for (const f of [DB_FILE, TMP_FILE]) {
    try { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + '.tmp', txt); fs.renameSync(f + '.tmp', f); return; } catch {}
  }
  console.error('Não foi possível gravar em disco; dados mantidos só na memória.');
}
const fileStore = {
  async list(ano) { const d = fileLoad(); return ano ? d.registros.filter(r => r.ano == ano) : d.registros; },
  async upsertMany(recs) {
    const d = fileLoad(); let novos = 0, atualizados = 0;
    for (const rec of recs) { const i = d.registros.findIndex(x => x.id === rec.id); if (i >= 0) { d.registros[i] = rec; atualizados++; } else { d.registros.push(rec); novos++; } }
    fileSave(); return { novos, atualizados };
  },
  async removeIds(ids) { const d = fileLoad(), set = new Set(ids), n = d.registros.length; d.registros = d.registros.filter(r => !set.has(r.id)); fileSave(); return n - d.registros.length; },
  async removeAno(ano) { const d = fileLoad(), n = d.registros.length; d.registros = d.registros.filter(r => r.ano != ano); fileSave(); return n - d.registros.length; },
  async temas(tema) { return fileLoad().temas.filter(r => r.tema === tema); },
  async temaUpsert(recs) {
    const d = fileLoad(), idx = new Map(d.temas.map((r, i) => [r.id, i])); let novos = 0, atualizados = 0;
    for (const r of recs) { if (idx.has(r.id)) { d.temas[idx.get(r.id)] = r; atualizados++; } else { idx.set(r.id, d.temas.push(r) - 1); novos++; } }
    fileSave(); return { novos, atualizados };
  },
  async temaRemove(id) { const d = fileLoad(), n = d.temas.length; d.temas = d.temas.filter(r => r.id !== id); fileSave(); return n - d.temas.length; },
  async usuarios() { return fileLoad().usuarios; },
  async salvarUsuario(u) { const d = fileLoad(), i = d.usuarios.findIndex(x => x.id === u.id); if (i >= 0) d.usuarios[i] = u; else d.usuarios.push(u); fileSave(); },
  async removerUsuario(id) { const d = fileLoad(); d.usuarios = d.usuarios.filter(u => u.id !== id); fileSave(); },
  async perfis() { return fileLoad().perfis || null; },
  async salvarPerfis(p) { fileLoad().perfis = p; fileSave(); },
  async addLog(e) { const d = fileLoad(); d.log.push(e); if (d.log.length > 3000) d.log.splice(0, d.log.length - 3000); fileSave(); },
  async lerLog() { return fileLoad().log.slice().reverse(); },
  async getConfig() { return fileLoad().config; },
  async setConfig(p) { const d = fileLoad(); if (p.metas) d.config.metas = p.metas; if (p.unidades) d.config.unidades = p.unidades; fileSave(); },
};

// --- modo Supabase (REST/PostgREST, sem dependências) ---
async function sb(pathq, { method = 'GET', body, prefer } = {}) {
  const r = await fetch(`${SB_URL}/rest/v1/${pathq}`, {
    method, body: body === undefined ? undefined : JSON.stringify(body),
    headers: { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY, 'Content-Type': 'application/json', ...(prefer ? { Prefer: prefer } : {}) },
  });
  const t = await r.text();
  if (!r.ok) throw new Error(`Supabase ${r.status}: ${t.slice(0, 200)}`);
  return t ? JSON.parse(t) : null;
}
const toRow = r => ({ id: r.id, ano: r.ano, mes: r.mes, unidade: r.unidade, consumo: r.consumo, colaboradores: r.colaboradores, obs: r.obs || '', atualizado_em: r.atualizadoEm });
const fromRow = r => ({ id: r.id, ano: r.ano, mes: r.mes, unidade: r.unidade, consumo: Number(r.consumo), colaboradores: r.colaboradores, obs: r.obs || '', atualizadoEm: r.atualizado_em });
async function sbSelect(cols, filter = '') {
  const out = [];
  for (let off = 0; ; off += 1000) {
    const rows = await sb(`consumo?select=${cols}${filter}&order=id&limit=1000&offset=${off}`);
    out.push(...rows); if (rows.length < 1000) break;
  }
  return out;
}
let sbReady = false;
async function sbInit() {          // primeira vez: carrega os dados iniciais (seed) se o banco estiver vazio
  if (sbReady) return;
  const mark = await sb('config?select=valor&chave=eq.seeded');
  if (!mark.length) {
    const has = await sb('consumo?select=id&limit=1');
    if (!has.length) for (const c of chunk(seed().registros.map(toRow), 500)) await sb('consumo?on_conflict=id', { method: 'POST', body: c, prefer: 'resolution=merge-duplicates,return=minimal' });
    await sb('config?on_conflict=chave', { method: 'POST', body: [{ chave: 'seeded', valor: true }], prefer: 'resolution=merge-duplicates,return=minimal' });
  }
  sbReady = true;
}
let sbTemasReady = false;
async function sbInitTemas() {
  if (sbTemasReady) return;
  if (!(await sb('config?select=valor&chave=eq.seeded_temas')).length) {
    if (!(await sb('temas?select=id&limit=1')).length) for (const c of chunk(seedTemas(), 500)) await sb('temas?on_conflict=id', { method: 'POST', body: c.map(r => ({ id: r.id, tema: r.tema, dados: r })), prefer: 'resolution=merge-duplicates,return=minimal' });
    await sb('config?on_conflict=chave', { method: 'POST', body: [{ chave: 'seeded_temas', valor: true }], prefer: 'resolution=merge-duplicates,return=minimal' });
  }
  sbTemasReady = true;
}
const sbStore = {
  async list(ano) { await sbInit(); return (ano ? await sbSelect('*', `&ano=eq.${parseInt(ano, 10)}`) : await sbSelect('*')).map(fromRow); },
  async upsertMany(recs) {
    await sbInit();
    const uniq = [...new Map(recs.map(r => [r.id, r])).values()];
    const have = new Set((await sbSelect('id')).map(r => r.id));
    let novos = 0, atualizados = 0; uniq.forEach(r => have.has(r.id) ? atualizados++ : novos++);
    for (const c of chunk(uniq.map(toRow), 500)) await sb('consumo?on_conflict=id', { method: 'POST', body: c, prefer: 'resolution=merge-duplicates,return=minimal' });
    return { novos, atualizados };
  },
  async removeIds(ids) {
    await sbInit(); let n = 0;
    for (const c of chunk(ids, 100)) { const del = await sb(`consumo?id=in.(${c.map(i => '"' + String(i).replace(/"/g, '') + '"').join(',')})&select=id`, { method: 'DELETE', prefer: 'return=representation' }); n += del.length; }
    return n;
  },
  async removeAno(ano) { await sbInit(); return (await sb(`consumo?ano=eq.${parseInt(ano, 10)}&select=id`, { method: 'DELETE', prefer: 'return=representation' })).length; },
  async temas(tema) {
    await sbInitTemas(); const out = [];
    for (let off = 0; ; off += 1000) {
      const rows = await sb(`temas?select=dados&tema=eq.${tema}&order=id&limit=1000&offset=${off}`);
      out.push(...rows.map(r => r.dados)); if (rows.length < 1000) break;
    }
    return out;
  },
  async temaUpsert(recs) {
    const uniq = [...new Map(recs.map(r => [r.id, r])).values()];
    const have = new Set();
    for (const t of new Set(uniq.map(r => r.tema))) (await this.temas(t)).forEach(r => have.add(r.id));
    for (const c of chunk(uniq, 500)) await sb('temas?on_conflict=id', { method: 'POST', body: c.map(r => ({ id: r.id, tema: r.tema, dados: r })), prefer: 'resolution=merge-duplicates,return=minimal' });
    const atualizados = uniq.filter(r => have.has(r.id)).length;
    return { novos: uniq.length - atualizados, atualizados };
  },
  async temaRemove(id) { await sbInitTemas(); return (await sb(`temas?id=eq.${encodeURIComponent(id)}&select=id`, { method: 'DELETE', prefer: 'return=representation' })).length; },
  async usuarios() { return (await sb('usuarios?select=dados')).map(r => r.dados); },
  async salvarUsuario(u) { await sb('usuarios?on_conflict=id', { method: 'POST', body: [{ id: u.id, email: u.email, dados: u }], prefer: 'resolution=merge-duplicates,return=minimal' }); },
  async removerUsuario(id) { await sb(`usuarios?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE', prefer: 'return=minimal' }); },
  async perfis() { return (await sb('config?select=valor&chave=eq.perfis'))[0]?.valor || null; },
  async salvarPerfis(p) { await sb('config?on_conflict=chave', { method: 'POST', body: [{ chave: 'perfis', valor: p }], prefer: 'resolution=merge-duplicates,return=minimal' }); },
  async addLog(e) { await sb('log', { method: 'POST', body: [{ em: e.em, usuario: e.usuarioId || null, dados: e }], prefer: 'return=minimal' }); },
  async lerLog() { return (await sb('log?select=dados&order=em.desc&limit=1000')).map(r => r.dados); },
  async getConfig() {
    await sbInit(); const cfg = CFG0();
    for (const r of await sb('config?select=chave,valor&chave=in.(metas,unidades)')) cfg[r.chave] = r.valor || {};
    return cfg;
  },
  async setConfig(p) {
    await sbInit(); const rows = [];
    if (p.metas) rows.push({ chave: 'metas', valor: p.metas });
    if (p.unidades) rows.push({ chave: 'unidades', valor: p.unidades });
    if (rows.length) await sb('config?on_conflict=chave', { method: 'POST', body: rows, prefer: 'resolution=merge-duplicates,return=minimal' });
  },
};
const store = USE_SB ? sbStore : fileStore;

// ---------- validação ----------
function clean(r) {
  const ano = parseInt(r.ano, 10), mes = parseInt(r.mes, 10);
  const unidade = String(r.unidade ?? '').trim().toUpperCase();
  const consumo = typeof r.consumo === 'number' ? r.consumo : parseFloat(String(r.consumo).replace(/\./g, '').replace(',', '.'));
  if (!(ano >= 2000 && ano <= 2100)) throw new Error('Ano inválido');
  if (!(mes >= 1 && mes <= 12)) throw new Error('Mês inválido');
  if (!unidade || unidade.length > 40) throw new Error('Unidade inválida');
  if (!Number.isFinite(consumo) || consumo < 0) throw new Error('Consumo inválido');
  let col = r.colaboradores;
  col = col === '' || col == null ? null : parseInt(col, 10);
  if (col != null && !(col >= 0)) throw new Error('Colaboradores inválido');
  return mk(ano, mes, unidade, Math.round(consumo * 100) / 100, col, String(r.obs ?? '').slice(0, 300));
}
function cleanTema(r) {
  const tema = String(r.tema || '');
  if (!TEMAS.includes(tema)) throw new Error('Tema inválido');
  const num = v => typeof v === 'number' ? v : parseFloat(String(v).replace(/\./g, '').replace(',', '.'));
  const base = clean({ ...r, consumo: num(r.quantidade), colaboradores: null });
  const tipo = tema === 'reciclagem' ? String(r.tipo ?? '').trim().toUpperCase().slice(0, 80) : '';
  if (tema === 'reciclagem' && !tipo) throw new Error('Informe o tipo de material');
  const valor = r.valor === '' || r.valor == null ? null : num(r.valor);
  if (valor != null && !(valor >= 0)) throw new Error('Valor inválido');
  return mkT(tema, base.ano, base.mes, base.unidade, tipo, base.consumo, valor, base.obs);
}

// ---------- usuários, sessão e log ----------
// Primeiro administrador: variáveis ADMIN_EMAIL e ADMIN_PASSWORD (ou a conta master provisória). Os demais são criados dentro do painel.
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
const ADMIN_PASS = process.env.ADMIN_PASSWORD || '';
// Conta master PROVISÓRIA (fase de demonstração). Desliga sozinha ao configurar o Supabase ou ADMIN_EMAIL.
// ATENÇÃO: senha fraca e visível no código; qualquer pessoa que acesse o endereço pode entrar como administrador.
const MASTER = !ADMIN_EMAIL && !USE_SB;
const FIXO = MASTER ? { email: 'admin@sustentabilidade.com', senha: '123456' }
  : ADMIN_EMAIL && ADMIN_PASS.length >= 8 ? { email: ADMIN_EMAIL, senha: ADMIN_PASS } : null;
let envAdmin, chave;
async function usuarios() {
  const lista = await store.usuarios();
  if (FIXO && !lista.some(u => u.email === FIXO.email)) {
    envAdmin ||= { id: 'admin-env', nome: 'Administrador', cargo: 'Administrador do Sistema', email: FIXO.email, perfil: 'admin', ativo: true, senha: A.hash(FIXO.senha), versao: 1, criadoEm: new Date().toISOString() };
    return [envAdmin, ...lista];
  }
  return lista;
}
function segredo() {
  if (chave) return chave;
  const base = process.env.SESSION_SECRET || SB_KEY || ADMIN_PASS || (MASTER && process.env.VERCEL ? FIXO.senha : '');
  if (base) return chave = crypto.scryptSync(base, 'sgb-sessao', 32);
  if (USE_SB) return chave = crypto.randomBytes(32);
  const d = fileLoad(); if (!d.segredo) { d.segredo = crypto.randomBytes(32).toString('hex'); fileSave(); }
  return chave = Buffer.from(d.segredo, 'hex');
}
async function perfis() {
  const salvos = (await store.perfis()) || {};
  const P = { ...A.PERFIS_PADRAO, ...salvos };
  // a tela "Cadastro de Água" segue a permissão "Água" e só aparece para quem pode criar, editar ou excluir
  for (const [id, p] of Object.entries(P)) {
    const agua = [...'vcex'].filter(a => `${p.perms.agua || ''}${p.perms.cadastro || ''}`.includes(a)).join('');
    const perms = { ...p.perms, agua, cadastro: /[cex]/.test(agua) ? agua : '' };
    for (const k of ['agua', 'cadastro']) if (!perms[k]) delete perms[k];
    P[id] = { ...p, perms };
  }
  return { ...P, admin: A.PERFIS_PADRAO.admin };
}
const pode = (P, u, tela, acao = 'v') => !!u && (u.perfil === 'admin' || !!P[u.perfil]?.perms?.[tela]?.includes(acao));
const publico = (u, P) => u && ({ id: u.id, nome: u.nome, email: u.email, cargo: u.cargo || '', perfil: u.perfil, perfilNome: P[u.perfil]?.nome || '—', ativo: u.ativo, criadoEm: u.criadoEm, ultimoAcesso: u.ultimoAcesso });
async function atual(req) {
  const t = A.lerCookie(req, 'sgb_sessao'); if (!t) return null;
  const d = A.lerToken(t, segredo()); if (!d) return null;
  const u = (await usuarios()).find(x => x.id === d.id);
  return u && u.ativo && (u.versao || 1) === d.v ? u : null;
}
class Negado extends Error { constructor(msg, code) { super(msg); this.code = code; } }
async function logado(req) {
  const u = await atual(req);
  if (!u) throw new Negado('Entre com seu usuário para continuar.', 401);
  return u;
}
// exige que o usuário possa fazer a ação em pelo menos uma das telas informadas
async function exigir(req, telas, acao = 'v') {
  const u = await logado(req), P = await perfis();
  if (![].concat(telas).some(t => pode(P, u, t, acao))) throw new Negado('Seu perfil não permite esta ação.', 403);
  return u;
}
async function soAdmin(req) {
  const u = await logado(req);
  if (u.perfil !== 'admin') throw new Negado('Somente o administrador pode fazer isso.', 403);
  return u;
}
async function registrar(u, acao, tipo, detalhe = '') {
  try { await store.addLog({ em: new Date().toISOString(), usuarioId: u?.id || null, usuario: u?.nome || 'Visitante', email: u?.email || '', perfil: u?.perfil || '', acao, tipo, detalhe: String(detalhe).slice(0, 300) }); }
  catch (e) { console.error('log:', e.message); }
}
const tentativas = new Map();
const emailOk = e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
// chave só de leitura para ligar o Power BI ou uma planilha, sem usuário e senha
const chaveLeitura = () => crypto.createHmac('sha256', segredo()).update('leitura').digest('base64url').slice(0, 32);

// "manter conectado": 30 dias; sem marcar, a sessão acaba ao fechar o navegador (e no máximo em 8 horas)
const comCookie = (req, res, u, corpo, manter) => send(res, 200, corpo, undefined, { 'Set-Cookie': A.cookie(req, A.criarToken(u, segredo(), manter ? 720 : 8), manter ? 720 * 3600 : null) });

async function contas(req, res, p, m, url) {
  if (p === '/api/sessao' && m === 'GET') {
    const u = await atual(req), P = await perfis();
    return send(res, 200, { usuario: publico(u, P) || null, telas: A.TELAS, perms: u ? P[u.perfil]?.perms || {} : {} });
  }
  if (p === '/api/login' && m === 'POST') {
    const b = await readBody(req), email = String(b.email || '').trim().toLowerCase();
    const k = email + '|' + (req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '');
    const t = tentativas.get(k);
    if (t && t.n >= 5 && Date.now() - t.em < 5 * 60e3) throw new Negado('Muitas tentativas. Aguarde alguns minutos.', 429);
    const u = (await usuarios()).find(x => x.email === email);
    if (!u || !u.ativo || !A.confere(b.senha || '', u.senha)) {
      tentativas.set(k, { n: (t && Date.now() - t.em < 5 * 60e3 ? t.n : 0) + 1, em: Date.now() });
      await registrar(u, 'Recusado', 'Sessão', `Tentativa de entrada recusada (${email}).`);
      throw new Negado('E-mail ou senha incorretos.', 401);
    }
    tentativas.delete(k);
    u.ultimoAcesso = new Date().toISOString(); if (u.id !== 'admin-env') await store.salvarUsuario(u);
    await registrar(u, 'Entrou', 'Sessão', 'Entrou no sistema.');
    return comCookie(req, res, u, { ok: true }, !!b.manter);
  }
  if (p === '/api/logout' && m === 'POST') {
    const u = await atual(req); if (u) await registrar(u, 'Saiu', 'Sessão', 'Saiu do sistema.');
    return send(res, 200, { ok: true }, undefined, { 'Set-Cookie': A.cookie(req, '', 0) });
  }
  if (p === '/api/minha-senha' && m === 'POST') {
    const u = await logado(req), b = await readBody(req);
    if (u.id === 'admin-env') throw new Error('A senha do administrador master é definida na configuração do sistema.');
    if (!A.confere(b.atual || '', u.senha)) throw new Error('Senha atual incorreta.');
    u.senha = A.hash(senhaValida(b.nova)); u.versao = (u.versao || 1) + 1;
    await store.salvarUsuario(u); await registrar(u, 'Editou', 'Usuário', 'Trocou a própria senha.');
    return comCookie(req, res, u, { ok: true });
  }
  if (p === '/api/chave' && m === 'GET') { await exigir(req, 'importar'); return send(res, 200, { chave: chaveLeitura() }); }

  if (p === '/api/usuarios' && m === 'GET') { await soAdmin(req); const P = await perfis(); return send(res, 200, (await usuarios()).map(u => publico(u, P))); }
  if (p === '/api/usuarios' && m === 'POST') {
    const eu = await soAdmin(req), b = await readBody(req), lista = await usuarios(), P = await perfis();
    if (b.id) {
      const u = lista.find(x => x.id === b.id);
      if (!u) throw new Error('Usuário não encontrado.');
      if (u.id === 'admin-env') throw new Error('Este é o administrador master, definido na configuração do sistema.');
      const perfil = P[b.perfil] ? b.perfil : u.perfil, ativo = b.ativo === undefined ? u.ativo : !!b.ativo;
      if (u.perfil === 'admin' && (perfil !== 'admin' || !ativo) && !outroAdmin(lista, u)) throw new Error('É preciso manter pelo menos um administrador ativo.');
      const mudou = [perfil !== u.perfil && `perfil ${P[u.perfil]?.nome} → ${P[perfil].nome}`, ativo !== u.ativo && (ativo ? 'reativado' : 'desativado'), b.senha && 'nova senha'].filter(Boolean).join(', ');
      u.nome = String(b.nome || u.nome).trim().slice(0, 80); u.cargo = String(b.cargo ?? u.cargo ?? '').trim().slice(0, 80); u.perfil = perfil; u.ativo = ativo;
      if (b.senha) { u.senha = A.hash(senhaValida(b.senha)); u.versao = (u.versao || 1) + 1; }
      await store.salvarUsuario(u); await registrar(eu, 'Editou', 'Usuário', `Editou o usuário ${u.email}${mudou ? ': ' + mudou : ''}.`);
      if (u.id === eu.id && b.senha) return comCookie(req, res, u, { ok: true });
    } else {
      const u = novoUsuario(b, P);
      if (lista.some(x => x.email === u.email)) throw new Error('Já existe um usuário com este e-mail.');
      await store.salvarUsuario(u); await registrar(eu, 'Criou', 'Usuário', `Cadastrou o usuário ${u.email} (${P[u.perfil].nome}).`);
    }
    return send(res, 200, { ok: true });
  }
  if (p === '/api/usuarios' && m === 'DELETE') {
    const eu = await soAdmin(req), lista = await usuarios(), u = lista.find(x => x.id === url.searchParams.get('id'));
    if (!u) throw new Error('Usuário não encontrado.');
    if (u.id === eu.id) throw new Error('Você não pode excluir o próprio usuário.');
    if (u.id === 'admin-env') throw new Error('Este é o administrador master, definido na configuração do sistema.');
    if (u.perfil === 'admin' && !outroAdmin(lista, u)) throw new Error('É preciso manter pelo menos um administrador ativo.');
    await store.removerUsuario(u.id); await registrar(eu, 'Excluiu', 'Usuário', `Excluiu o usuário ${u.email}.`);
    return send(res, 200, { ok: true });
  }

  if (p === '/api/perfis' && m === 'GET') { await soAdmin(req); return send(res, 200, await perfis()); }
  if (p === '/api/perfis' && m === 'POST') {
    const eu = await soAdmin(req), b = await readBody(req), P = await perfis();
    const nome = String(b.nome || '').trim().slice(0, 50);
    if (!nome) throw new Error('Informe o nome do perfil.');
    if (b.id === 'admin') throw new Error('O perfil Administrador não pode ser alterado.');
    if (b.id && !P[b.id]) throw new Error('Perfil não encontrado.');
    const id = b.id || 'p-' + crypto.randomUUID().slice(0, 8);
    if (Object.entries(P).some(([k, v]) => k !== id && v.nome.toLowerCase() === nome.toLowerCase())) throw new Error('Já existe um perfil com este nome.');
    const perms = A.limparPerms(b.perms);
    if (!Object.keys(perms).length) throw new Error('Marque pelo menos uma tela.');
    P[id] = { nome, padrao: !!P[id]?.padrao, perms };
    await store.salvarPerfis(P); await registrar(eu, b.id ? 'Editou' : 'Criou', 'Perfil', `${b.id ? 'Alterou' : 'Criou'} o perfil ${nome}.`);
    return send(res, 200, { ok: true });
  }
  if (p === '/api/perfis' && m === 'DELETE') {
    const eu = await soAdmin(req), P = await perfis(), id = url.searchParams.get('id'), alvo = Object.hasOwn(P, id) ? P[id] : null;
    if (!alvo || alvo.padrao) throw new Error('Este perfil não pode ser excluído.');
    if ((await usuarios()).some(u => u.perfil === id)) throw new Error('Há usuários neste perfil. Troque o perfil deles antes de excluir.');
    delete P[id]; await store.salvarPerfis(P); await registrar(eu, 'Excluiu', 'Perfil', `Excluiu o perfil ${alvo.nome}.`);
    return send(res, 200, { ok: true });
  }
  if (p === '/api/log' && m === 'GET') {
    await exigir(req, 'logs'); const P = await perfis();
    return send(res, 200, (await store.lerLog()).slice(0, 1000).map(e => ({ ...e, perfilNome: P[e.perfil]?.nome || '' })));
  }
  return false;
}
const outroAdmin = (lista, u) => lista.some(x => x.id !== u.id && x.perfil === 'admin' && x.ativo);
function senhaValida(s) { if (String(s || '').length < 8) throw new Error('A senha precisa ter pelo menos 8 caracteres.'); return String(s); }
function novoUsuario(b, P) {
  const nome = String(b.nome || '').trim().slice(0, 80), email = String(b.email || '').trim().toLowerCase();
  if (!nome) throw new Error('Informe o nome.');
  if (!emailOk(email)) throw new Error('E-mail inválido.');
  if (!Object.hasOwn(P, b.perfil)) throw new Error('Perfil inválido.');
  return { id: crypto.randomUUID(), nome, email, cargo: String(b.cargo || '').trim().slice(0, 80), perfil: b.perfil, ativo: true, senha: A.hash(senhaValida(b.senha)), versao: 1, criadoEm: new Date().toISOString() };
}

// ---------- API ----------
const send = (res, code, body, type = 'application/json; charset=utf-8', extra = {}) => {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', ...extra });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
};
const readBody = req => new Promise((ok, no) => {
  // na Vercel o corpo já vem lido em req.body
  if (req.body !== undefined && req.body !== null) {
    try { const b = req.body; return ok(Buffer.isBuffer(b) ? JSON.parse(b.toString('utf8') || '{}') : typeof b === 'string' ? JSON.parse(b || '{}') : b); } catch { return no(new Error('JSON inválido')); }
  }
  let s = ''; req.on('data', c => { s += c; if (s.length > 20e6) { req.destroy(); no(new Error('grande demais')); } });
  req.on('end', () => { try { ok(s ? JSON.parse(s) : {}); } catch { no(new Error('JSON inválido')); } });
});

const TELA_DO_TEMA = { energia: 'energia', impressoes: 'papel', reciclagem: 'sustentabilidade' };
const NOME_TEMA = { energia: 'Energia', impressoes: 'Papel', reciclagem: 'Reciclagem' };
const LE_AGUA = ['agua', 'cadastro', 'importar', 'sustentabilidade'];
const descreve = (r, un) => `${r.unidade} · ${String(r.mes).padStart(2, '0')}/${r.ano}${r.tipo ? ' · ' + r.tipo : ''}: ${String(r.quantidade ?? r.consumo).replace('.', ',')} ${un}`;
const UN_TEMA = { energia: 'kWh', impressoes: 'páginas', reciclagem: 'kg' };

async function api(req, res, url) {
  const p = url.pathname, m = req.method;
  // todo envio de dados precisa ser JSON (barra formulários vindos de outros sites)
  if ((m === 'POST' || m === 'PUT') && !/^application\/json/.test(req.headers['content-type'] || '')) throw new Error('Envie os dados em JSON.');
  if (await contas(req, res, p, m, url) !== false) return;

  if (p === '/api/temas' && m === 'GET') {
    const t = url.searchParams.get('tema');
    if (!TEMAS.includes(t)) throw new Error('Tema inválido');
    await exigir(req, [TELA_DO_TEMA[t], 'sustentabilidade', 'importar']);
    return send(res, 200, await store.temas(t));
  }
  if (p === '/api/temas' && m === 'POST') {
    await logado(req);
    const b = await readBody(req), erros = [], recs = [];
    (b.rows || [b]).forEach((r, i) => { try { recs.push(cleanTema(r)); } catch (e) { erros.push({ linha: i + 1, erro: e.message }); } });
    if (!recs.length) throw new Error(erros[0]?.erro || 'Nada para salvar');
    let u, editando = false;
    if (b.rows) u = await exigir(req, 'importar', 'c');
    else {
      const ids = new Set((await store.temas(recs[0].tema)).map(r => r.id));
      editando = !!b.substitui || ids.has(recs[0].id);
      u = await exigir(req, TELA_DO_TEMA[recs[0].tema], editando ? 'e' : 'c');
    }
    const { novos, atualizados } = await store.temaUpsert(recs);
    if (b.substitui && !recs.some(r => r.id === b.substitui) && String(b.substitui).startsWith(recs[0].tema + '|')) await store.temaRemove(String(b.substitui));
    if (b.rows) await registrar(u, 'Importou', 'Planilha', `${[...new Set(recs.map(r => NOME_TEMA[r.tema]))].join(', ')}: ${novos} novos, ${atualizados} atualizados.`);
    else await registrar(u, editando ? 'Editou' : 'Criou', NOME_TEMA[recs[0].tema], descreve(recs[0], UN_TEMA[recs[0].tema]));
    return send(res, 200, { ok: true, novos, atualizados, erros });
  }
  if (p === '/api/temas' && m === 'DELETE') {
    const id = url.searchParams.get('id') || '', tema = id.split('|')[0];
    if (!TEMAS.includes(tema)) throw new Error('Lançamento inválido');
    const u = await exigir(req, TELA_DO_TEMA[tema], 'x');
    const removidos = await store.temaRemove(id);
    if (removidos) await registrar(u, 'Excluiu', NOME_TEMA[tema], id.split('|').slice(1).filter(Boolean).join(' · '));
    return send(res, 200, { ok: true, removidos });
  }
  if (p === '/api/valor' && m === 'GET') {
    await exigir(req, ['valor', 'energia', 'papel', 'sustentabilidade']);
    return send(res, 200, fs.readFileSync(path.join(__dirname, 'data', 'valor.json')));
  }

  // água: aceita também a chave de leitura (Power BI / planilha)
  const comChave = () => { const k = Buffer.from(url.searchParams.get('chave') || ''), c = Buffer.from(chaveLeitura()); return k.length === c.length && crypto.timingSafeEqual(k, c); };
  if (p === '/api/consumo' && m === 'GET') { if (!comChave()) await exigir(req, LE_AGUA); return send(res, 200, await store.list(url.searchParams.get('ano'))); }
  if (p === '/api/consumo.csv' && m === 'GET') {
    if (!comChave()) await exigir(req, LE_AGUA);
    const rows = [...await store.list()].sort((a, b) => a.ano - b.ano || a.mes - b.mes || a.unidade.localeCompare(b.unidade));
    const csv = ['ano;mes;unidade;consumo_m3;colaboradores;observacao',
      ...rows.map(r => [r.ano, r.mes, r.unidade, String(r.consumo).replace('.', ','), r.colaboradores ?? '', (r.obs || '').replace(/[;\r\n]/g, ' ')].join(';'))].join('\r\n');
    return send(res, 200, '﻿' + csv, 'text/csv; charset=utf-8', { 'Content-Disposition': 'attachment; filename="consumo_agua.csv"' });
  }
  if (p === '/api/consumo.xlsx' && m === 'GET') {
    const u = await exigir(req, LE_AGUA);
    const book = buildXlsx({ registros: await store.list(), config: await store.getConfig() });
    await registrar(u, 'Exportou', 'Água', 'Baixou a planilha Excel de consumo de água.');
    return send(res, 200, book, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', { 'Content-Disposition': 'attachment; filename="SGB_consumo_agua.xlsx"' });
  }
  if (p === '/api/consumo' && m === 'POST') {
    await logado(req);
    const rec = clean(await readBody(req));
    const existe = (await store.list(rec.ano)).some(r => r.id === rec.id);
    const u = await exigir(req, 'cadastro', existe ? 'e' : 'c');
    await store.upsertMany([rec]);
    await registrar(u, existe ? 'Editou' : 'Criou', 'Água', descreve(rec, 'm³'));
    return send(res, 200, { ok: true, status: existe ? 'atualizado' : 'novo' });
  }
  if (p === '/api/consumo/bulk' && m === 'POST') {
    await logado(req);
    const b = await readBody(req), erros = [], recs = [];
    (b.rows || []).forEach((r, i) => { try { recs.push(clean(r)); } catch (e) { erros.push({ linha: i + 1, erro: e.message }); } });
    const ids = (b.deletes || []).map(d => `${d.ano}-${String(d.mes).padStart(2, '0')}-${String(d.unidade).toUpperCase()}`);
    const substitui = b.modo === 'substituirAno' && b.ano;
    // confere todas as permissões antes de mexer em qualquer dado
    const atuais = new Set((await store.list()).map(r => r.id));
    const P = await perfis(), eu = await atual(req);
    let u = eu;
    if (ids.length || substitui) u = await exigir(req, 'cadastro', 'x');
    if (recs.length && !pode(P, eu, 'importar', 'c')) {
      if (recs.some(r => !atuais.has(r.id))) u = await exigir(req, 'cadastro', 'c');
      if (recs.some(r => atuais.has(r.id))) u = await exigir(req, 'cadastro', 'e');
    }
    if (!recs.length && !ids.length && !substitui) u = await exigir(req, ['cadastro', 'importar'], 'c');
    let removidos = substitui ? await store.removeAno(b.ano) : 0;
    const { novos, atualizados } = recs.length ? await store.upsertMany(recs) : { novos: 0, atualizados: 0 };
    if (ids.length) removidos += await store.removeIds(ids);
    await registrar(u, recs.length > 1 ? 'Importou' : 'Editou', 'Água', `Salvou em lote: ${novos} novos, ${atualizados} atualizados, ${removidos} removidos.`);
    return send(res, 200, { ok: true, novos, atualizados, removidos, erros });
  }
  if (p.startsWith('/api/consumo/') && m === 'DELETE') {
    const u = await exigir(req, 'cadastro', 'x');
    const id = decodeURIComponent(p.slice('/api/consumo/'.length));
    const removidos = await store.removeIds([id]);
    if (removidos) await registrar(u, 'Excluiu', 'Água', 'Excluiu o lançamento ' + id + '.');
    return send(res, 200, { ok: true, removidos });
  }
  if (p === '/api/config' && m === 'GET') { await exigir(req, LE_AGUA); return send(res, 200, await store.getConfig()); }
  if (p === '/api/config' && m === 'PUT') {
    const u = await exigir(req, 'cadastro', 'e');
    const b = await readBody(req); await store.setConfig(b);
    await registrar(u, 'Editou', 'Configuração', `Alterou ${[b.metas && 'a meta anual', b.unidades && 'as unidades'].filter(Boolean).join(' e ')}.`);
    return send(res, 200, { ok: true });
  }
  return send(res, 404, { erro: 'rota não encontrada' });
}

// ---------- estáticos ----------
const PAGES = { '/': 'index.html', '/painel': 'index.html', '/cadastro': 'cadastro.html', '/importar': 'importar.html', '/energia': 'energia.html', '/papel': 'papel.html',
  '/sustentabilidade': 'sustentabilidade.html', '/valor-social': 'valor-social.html', '/login': 'login.html', '/usuarios': 'usuarios.html', '/perfis': 'perfis.html', '/logs': 'logs.html' };
function serveStatic(req, res, url) {
  const rel = PAGES[url.pathname] || decodeURIComponent(url.pathname.slice(1));
  const file = path.normalize(path.join(PUB, rel));
  if (!file.startsWith(PUB)) return send(res, 403, 'proibido', 'text/plain');
  fs.readFile(file, (err, buf) => {
    if (err) return send(res, 404, 'Não encontrado', 'text/plain; charset=utf-8');
    send(res, 200, buf, MIME[path.extname(file)] || 'application/octet-stream');
  });
}

async function handler(req, res) {
  const url = new URL(req.url, 'http://x');
  // Vercel: o vercel.json reescreve /api/* para /api/index?path=...; aqui recuperamos o caminho original
  if (url.pathname === '/api/index' && url.searchParams.has('path')) { url.pathname = '/api/' + url.searchParams.get('path'); url.searchParams.delete('path'); }
  try {
    if (url.pathname.startsWith('/api/')) await api(req, res, url);
    else serveStatic(req, res, url);
  } catch (e) { send(res, e.code >= 400 && e.code < 500 ? e.code : /^Supabase/.test(e.message) ? 502 : 400, { erro: e.message }); }
}
module.exports = handler;   // Vercel usa esta função; localmente o servidor abaixo é iniciado

if (require.main === module) http.createServer(handler).listen(PORT, '0.0.0.0', () => {
  console.log(`\n  Sustentabilidade SGB-CPRM rodando!\n`);
  console.log(`  Painel .......... http://localhost:${PORT}/`);
  console.log(`  Cadastro ........ http://localhost:${PORT}/cadastro`);
  console.log(`  Importar Excel .. http://localhost:${PORT}/importar`);
  for (const l of Object.values(os.networkInterfaces()).flat())
    if (l && l.family === 'IPv4' && !l.internal) console.log(`  Na rede ......... http://${l.address}:${PORT}/`);
  console.log('');
});
