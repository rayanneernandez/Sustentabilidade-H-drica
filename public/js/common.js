// Utilitários compartilhados
const MESES = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
const MES3 = MESES.map(m => m.slice(0, 3));
const PALETA = ['#0b6e99','#0f8a6d','#7c3aed','#d97706','#c0262d','#2563eb','#be185d','#0d9488','#ea580c','#6d28d9','#65a30d','#0369a1','#a21caf','#b91c1c'];

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const nf = (v, d = 0) => (v == null || isNaN(v)) ? '—' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const API = {
  json: (method, b) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }),
  async j(url, opt) {
    const r = await fetch(url, opt); const d = await r.json().catch(() => ({}));
    if (r.status === 401 && url !== '/api/login') { irParaLogin(); }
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

// ---------- tema claro / escuro ----------
const temaAtual = () => document.documentElement.dataset.tema;
function aplicarTema(t) {
  document.documentElement.dataset.tema = t;
  try { localStorage.setItem('tema', t); } catch {}
  $$('.tema button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
}
aplicarTema((() => { try { return localStorage.getItem('tema'); } catch {} })() || (matchMedia('(prefers-color-scheme: dark)').matches ? 'escuro' : 'claro'));
const botoesTema = () => `<div class="tema noprint">${[['claro', 'Claro'], ['escuro', 'Escuro']].map(([t, n]) => `<button type="button" data-t="${t}" class="${temaAtual() === t ? 'on' : ''}">${n}</button>`).join('')}</div>`;
document.addEventListener('click', e => { const b = e.target.closest('.tema button'); if (b) aplicarTema(b.dataset.t); });

// ---------- menu lateral e usuário logado ----------
const NOME_PAINEL = 'Painel Interativo da Gestão da Sustentabilidade Hídrica e Valoração Social';
const svg = d => `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const GOTA = '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.500 6-11 6-11z"/>';
const ICONES = {
  agua: GOTA, energia: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>', papel: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
  sustentabilidade: '<path d="M5 19c0-9 6-14 15-14 0 9-5 15-14 14zM5 19l7-7"/>', valor: '<circle cx="12" cy="12" r="9"/><path d="M15 9c-.600-1-1.600-1.500-3-1.500-1.700 0-3 .900-3 2.200 0 3 6 1.500 6 4.600 0 1.300-1.300 2.200-3 2.200-1.400 0-2.500-.600-3-1.600M12 6v1.500M12 16.500V18"/>',
  cadastro: '<path d="M12 20h9M16.500 3.500a2.100 2.100 0 0 1 3 3L7 19l-4 1 1-4z"/>', importar: '<path d="M12 3v12m0 0 5-5m-5 5-5-5M4 21h16"/>',
  usuarios: '<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6M17 4a4 4 0 0 1 0 8M22 21c0-3-1.500-5-4-5.700"/>', perfis: '<path d="M12 3 4 6v6c0 5 3.500 8 8 9 4.500-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
  logs: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.010M3 12h.010M3 18h.010"/>',
};
let SESSAO = new Promise(() => {});
const pode = (s, tela, a = 'v') => !!s.usuario && (s.usuario.perfil === 'admin' || !!s.perms[tela]?.includes(a));
const irParaLogin = () => { if (location.pathname !== '/login') location.replace('/login?volta=' + encodeURIComponent(location.pathname)); };
function shell(active) {
  initTip();
  document.body.classList.add('app');
  try { if (localStorage.getItem('menuMin') === '1') document.body.classList.add('min'); } catch {}
  document.body.insertAdjacentHTML('afterbegin', `
  <button class="abrir noprint" type="button" aria-label="Abrir menu">☰</button>
  <aside class="side noprint">
    <div class="side-top"><a class="logo" href="/" aria-label="Início">${svg(GOTA)}</a><div class="nome" title="${NOME_PAINEL}"><b>SGB Água &amp; Valor Social</b><small>${NOME_PAINEL}</small></div>
      <button class="recolher" type="button" title="Recolher ou expandir o menu">${svg('<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18"/>')}</button></div>
    <nav class="side-nav"></nav>
    <div class="side-foot">${botoesTema()}<div class="quem"></div><button class="lnk" type="button" id="minhaSenha"><span>Trocar senha</span></button><button class="lnk" type="button" id="sair" title="Sair do sistema">${svg('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>')} <span>Sair do sistema</span></button></div>
  </aside>`);
  $('.abrir').onclick = e => { e.stopPropagation(); document.body.classList.add('aberto'); };
  document.addEventListener('click', e => { if (!e.target.closest('.side')) document.body.classList.remove('aberto'); });
  $('.recolher').onclick = () => { const m = document.body.classList.toggle('min'); try { localStorage.setItem('menuMin', m ? '1' : '0'); } catch {} };
  $('#sair').onclick = async () => { await API.j('/api/logout', API.json('POST', {})); location.href = '/login'; };
  $('#minhaSenha').onclick = trocarSenha;
  SESSAO = API.j('/api/sessao').then(s => {
    if (!s.usuario) { irParaLogin(); return new Promise(() => {}); }
    const telas = s.telas.filter(t => pode(s, t.id));
    const tela = s.telas.find(t => t.href === active);
    if (tela && !pode(s, tela.id)) {
      if (telas[0]) location.replace(telas[0].href);
      else $('main').innerHTML = '<div class="card empty" style="margin-top:24px">Seu perfil ainda não tem telas liberadas. Fale com o administrador.</div>';
      return new Promise(() => {});
    }
    let grupo = '';
    $('.side-nav').innerHTML = telas.map(t => (t.grupo === grupo ? '' : `<h6>${grupo = t.grupo}</h6>`) + `<a href="${t.href}" class="${t.href === active ? 'on' : ''}" title="${t.nome}">${svg(ICONES[t.id])}<span>${t.nome}</span></a>`).join('');
    if (s.usuario.id === 'admin-env') $('#minhaSenha').hidden = true;
    $('.quem').innerHTML = `<b>${esc(s.usuario.nome)}</b><span class="badge">${esc(s.usuario.perfilNome)}</span>`;
    // esconde botões que o perfil não pode usar na tela atual (o servidor também confere)
    if (tela) { const t = tela.id === 'agua' ? 'cadastro' : tela.id; for (const [a, c] of [['c', 'sem-criar'], ['e', 'sem-editar'], ['x', 'sem-excluir']]) document.body.classList.toggle(c, !pode(s, t, a)); }
    return s;
  });
}
function janela(html, salvar, depois, classe = '') {
  const d = document.createElement('dialog'); d.className = classe; d.innerHTML = html; document.body.appendChild(d); d.showModal();
  d.onclose = () => d.remove(); $('[data-x]', d).onclick = () => d.close();
  $('form', d).onsubmit = async e => { e.preventDefault(); await salvar(new FormData(e.target)); d.close(); toast('Salvo'); if (depois) await depois(); };
  return d;
}
const botoesJanela = '<div class="full acts"><button type="button" class="btn ghost" data-x>Cancelar</button><button class="btn">Salvar</button></div>';
function trocarSenha() {
  janela(`<h2>Trocar minha senha</h2><form class="fg">
    <div class="full"><label>Senha atual</label><input name="atual" type="password" required autocomplete="current-password"></div>
    <div class="full"><label>Nova senha (mínimo 8 caracteres)</label><input name="nova" type="password" minlength="8" required autocomplete="new-password"></div>${botoesJanela}</form>`,
    f => API.j('/api/minha-senha', API.json('POST', Object.fromEntries(f))));
}
// avisa erros (o navegador mostra o texto que veio do servidor)
window.addEventListener('unhandledrejection', e => toast(e.reason?.message || 'Erro inesperado', true));

// Contador animado
function countUp(el, to, dec = 0, ms = 1400) {
  const t0 = performance.now(); const from = 0;
  (function f(n) { const p = Math.min(1, (n - t0) / ms), e = 1 - Math.pow(1 - p, 4); el.textContent = nf(from + (to - from) * e, dec); if (p < 1) requestAnimationFrame(f); })(t0);
}


