// Sustentabilidade SGB-CPRM — servidor sem dependências (Node >= 18). Dados em data/db.json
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
// 1) Redis REST (Upstash / Vercel KV) quando as variáveis de ambiente existem  -> dados permanentes na nuvem
// 2) arquivo data/db.json (uso local, iniciar.bat)
// 3) /tmp (Vercel sem banco: funciona para demonstração, mas os dados somem quando a função reinicia)
const REDIS_URL = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const REDIS_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
const REDIS_KEY = 'sgb_consumo_agua_db';
const TMP_FILE = path.join(os.tmpdir(), 'sgb-consumo-db.json');
async function redis(cmd) {
  const r = await fetch(REDIS_URL, { method: 'POST', headers: { Authorization: 'Bearer ' + REDIS_TOKEN, 'Content-Type': 'application/json' }, body: JSON.stringify(cmd) });
  const j = await r.json(); if (j.error) throw new Error(j.error); return j.result;
}
let db;
async function load() {
  if (REDIS_URL && REDIS_TOKEN) {
    const s = await redis(['GET', REDIS_KEY]);
    if (s) db = JSON.parse(s); else { db = seed(); await save(); }
  } else if (!db) {
    for (const f of [DB_FILE, TMP_FILE]) { try { db = JSON.parse(fs.readFileSync(f, 'utf8')); break; } catch {} }
    if (!db) { db = seed(); await save(); }
  }
  db.config ||= { metas: {}, unidades: {} };
  db.config.metas ||= {}; db.config.unidades ||= {};
}
async function save() {
  if (REDIS_URL && REDIS_TOKEN) return redis(['SET', REDIS_KEY, JSON.stringify(db)]);
  const txt = JSON.stringify(db, null, 2);
  for (const f of [DB_FILE, TMP_FILE]) {
    try { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + '.tmp', txt); fs.renameSync(f + '.tmp', f); return; } catch {}
  }
  console.error('Não foi possível gravar os dados em disco; mantidos só na memória.');
}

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
function upsert(rec) {
  const i = db.registros.findIndex(x => x.id === rec.id);
  if (i >= 0) { db.registros[i] = rec; return 'atualizado'; }
  db.registros.push(rec); return 'novo';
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

  if (p === '/api/consumo' && m === 'GET') {
    const ano = url.searchParams.get('ano');
    return send(res, 200, ano ? db.registros.filter(r => r.ano == ano) : db.registros);
  }
  if (p === '/api/consumo.csv' && m === 'GET') {
    const rows = [...db.registros].sort((a, b) => a.ano - b.ano || a.mes - b.mes || a.unidade.localeCompare(b.unidade));
    const csv = ['ano;mes;unidade;consumo_m3;colaboradores;observacao',
      ...rows.map(r => [r.ano, r.mes, r.unidade, String(r.consumo).replace('.', ','), r.colaboradores ?? '', (r.obs || '').replace(/[;\r\n]/g, ' ')].join(';'))].join('\r\n');
    return send(res, 200, '﻿' + csv, 'text/csv; charset=utf-8', { 'Content-Disposition': 'attachment; filename="consumo_agua.csv"' });
  }
  if (p === '/api/consumo.xlsx' && m === 'GET') {
    return send(res, 200, buildXlsx(db), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', { 'Content-Disposition': 'attachment; filename="AquaGestao_consumo_agua.xlsx"' });
  }
  if (p === '/api/consumo' && m === 'POST') {
    const status = upsert(clean(await readBody(req))); await save();
    return send(res, 200, { ok: true, status });
  }
  if (p === '/api/consumo/bulk' && m === 'POST') {
    const b = await readBody(req);
    const erros = []; let novos = 0, atualizados = 0, removidos = 0;
    if (b.modo === 'substituirAno' && b.ano) { removidos += db.registros.filter(r => r.ano == b.ano).length; db.registros = db.registros.filter(r => r.ano != b.ano); }
    (b.rows || []).forEach((r, i) => {
      try { upsert(clean(r)) === 'novo' ? novos++ : atualizados++; } catch (e) { erros.push({ linha: i + 1, erro: e.message }); }
    });
    (b.deletes || []).forEach(d => {
      const id = `${d.ano}-${String(d.mes).padStart(2, '0')}-${String(d.unidade).toUpperCase()}`;
      const n = db.registros.length; db.registros = db.registros.filter(r => r.id !== id); removidos += n - db.registros.length;
    });
    await save();
    return send(res, 200, { ok: true, novos, atualizados, removidos, erros });
  }
  if (p.startsWith('/api/consumo/') && m === 'DELETE') {
    const id = decodeURIComponent(p.slice('/api/consumo/'.length));
    const n = db.registros.length; db.registros = db.registros.filter(r => r.id !== id); await save();
    return send(res, 200, { ok: true, removidos: n - db.registros.length });
  }
  if (p === '/api/config' && m === 'GET') return send(res, 200, db.config);
  if (p === '/api/config' && m === 'PUT') {
    const b = await readBody(req);
    if (b.metas) db.config.metas = b.metas;
    if (b.unidades) db.config.unidades = b.unidades;
    await save(); return send(res, 200, { ok: true });
  }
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
  try {
    if (url.pathname.startsWith('/api/')) { await load(); await api(req, res, url); }
    else serveStatic(req, res, url);
  } catch (e) { send(res, 400, { erro: e.message }); }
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
