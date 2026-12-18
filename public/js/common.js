// Utilitários compartilhados
const MESES = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const MES3 = MESES.map(m => m.slice(0, 3));
const PALETA = ['#0b6e99','#0f8a6d','#7c3aed','#d97706','#c0262d','#2563eb','#be185d','#0d9488','#ea580c','#6d28d9','#65a30d','#0369a1','#a21caf','#b91c1c'];

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const nf = (v, d = 0) => (v == null || isNaN(v)) ? '—' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const API = {
  async j(url, opt) {
    const r = await fetch(url, opt); const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.erro || 'Erro ' + r.status); return d;
  },
  list: () => API.j('/api/consumo'),
  save: rec => API.j('/api/consumo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(rec) }),
  bulk: b => API.j('/api/consumo/bulk', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }),
  del: id => API.j('/api/consumo/' + encodeURIComponent(id), { method: 'DELETE' }),
  config: () => API.j('/api/config'),
  saveConfig: c => API.j('/api/config', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(c) }),
};

function toast(msg, err) {
  let t = $('#toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
  t.textContent = msg; t.className = (err ? 'err ' : '') + 'show';
  clearTimeout(toast.h); toast.h = setTimeout(() => t.className = err ? 'err' : '', 3400);
}

function unitColor(units, u) { const i = [...units].sort().indexOf(u); return PALETA[(i < 0 ? 0 : i) % PALETA.length]; }

// Tooltip global: qualquer elemento com data-tip="<html>"
function initTip() {
  const tip = document.createElement('div'); tip.id = 'tip'; document.body.appendChild(tip);
  document.addEventListener('mousemove', e => {
    const el = e.target.closest?.('[data-tip]');
    if (!el) { tip.style.opacity = 0; return; }
    tip.innerHTML = el.dataset.tip; tip.style.opacity = 1;
    const w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = Math.min(e.clientX + 16, innerWidth - w - 10) + 'px';
    tip.style.top = Math.min(e.clientY + 16, innerHeight - h - 10) + 'px';
  });
}

// Cabeçalho + fundo de ondas
function shell(active) {
  const nav = [['/', 'Painel'], ['/cadastro', 'Cadastrar'], ['/importar', 'Importar / Integrar']];
  document.body.insertAdjacentHTML('afterbegin', `
  <header class="top"><div class="wrap">
    <a class="brand" href="/"><div>SUSTENTABILIDADE SGB-CPRM<small>Painel de Acompanhamento Nacional</small></div></a>
    <nav class="menu">${nav.map(([h, n]) => `<a href="${h}" class="${h === active ? 'on' : ''}">${n}</a>`).join('')}</nav>
  </div></header>`);
  initTip();
}

// Contador animado
function countUp(el, to, dec = 0, ms = 1400) {
  const t0 = performance.now(); const from = 0;
  (function f(n) { const p = Math.min(1, (n - t0) / ms), e = 1 - Math.pow(1 - p, 4); el.textContent = nf(from + (to - from) * e, dec); if (p < 1) requestAnimationFrame(f); })(t0);
}


