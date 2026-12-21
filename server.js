// Sustentabilidade SGB-CPRM — servidor sem dependências (Node >= 18). Dados em data/db.json (modo local) ou Supabase
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { build: buildXlsx } = require('./lib/xlsx');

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
// ---------- API ----------
const send = (res, code, body, type = 'application/json; charset=utf-8', extra = {}) => {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*', ...extra });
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

async function api(req, res, url) {
  const p = url.pathname, m = req.method;
  if (m === 'OPTIONS') return send(res, 204, '', 'text/plain', { 'Access-Control-Allow-Methods': '*', 'Access-Control-Allow-Headers': '*' });

  if (p === '/api/consumo' && m === 'GET') return send(res, 200, await store.list(url.searchParams.get('ano')));
  if (p === '/api/consumo.csv' && m === 'GET') {
    const rows = [...await store.list()].sort((a, b) => a.ano - b.ano || a.mes - b.mes || a.unidade.localeCompare(b.unidade));
    const csv = ['ano;mes;unidade;consumo_m3;colaboradores;observacao',
      ...rows.map(r => [r.ano, r.mes, r.unidade, String(r.consumo).replace('.', ','), r.colaboradores ?? '', (r.obs || '').replace(/[;\r\n]/g, ' ')].join(';'))].join('\r\n');
    return send(res, 200, '﻿' + csv, 'text/csv; charset=utf-8', { 'Content-Disposition': 'attachment; filename="consumo_agua.csv"' });
  }
  if (p === '/api/consumo.xlsx' && m === 'GET') {
    const book = buildXlsx({ registros: await store.list(), config: await store.getConfig() });
    return send(res, 200, book, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', { 'Content-Disposition': 'attachment; filename="AquaGestao_consumo_agua.xlsx"' });
  }
  if (p === '/api/consumo' && m === 'POST') {
    const r = await store.upsertMany([clean(await readBody(req))]);
    return send(res, 200, { ok: true, status: r.novos ? 'novo' : 'atualizado' });
  }
  if (p === '/api/consumo/bulk' && m === 'POST') {
    const b = await readBody(req);
    const erros = []; let removidos = 0;
    if (b.modo === 'substituirAno' && b.ano) removidos += await store.removeAno(b.ano);
    const recs = [];
    (b.rows || []).forEach((r, i) => { try { recs.push(clean(r)); } catch (e) { erros.push({ linha: i + 1, erro: e.message }); } });
    const { novos, atualizados } = recs.length ? await store.upsertMany(recs) : { novos: 0, atualizados: 0 };
    const ids = (b.deletes || []).map(d => `${d.ano}-${String(d.mes).padStart(2, '0')}-${String(d.unidade).toUpperCase()}`);
    if (ids.length) removidos += await store.removeIds(ids);
    return send(res, 200, { ok: true, novos, atualizados, removidos, erros });
  }
  if (p.startsWith('/api/consumo/') && m === 'DELETE') {
    const id = decodeURIComponent(p.slice('/api/consumo/'.length));
    return send(res, 200, { ok: true, removidos: await store.removeIds([id]) });
  }
  if (p === '/api/config' && m === 'GET') return send(res, 200, await store.getConfig());
  if (p === '/api/config' && m === 'PUT') { await store.setConfig(await readBody(req)); return send(res, 200, { ok: true }); }
  return send(res, 404, { erro: 'rota não encontrada' });
}

// ---------- estáticos ----------
const PAGES = { '/': 'index.html', '/painel': 'index.html', '/cadastro': 'cadastro.html', '/importar': 'importar.html' };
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
  } catch (e) { send(res, /^Supabase/.test(e.message) ? 502 : 400, { erro: e.message }); }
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
