const S = { data: [], cfg: { metas: {}, unidades: {} }, ano: null, de: 1, ate: 12, units: new Set(), mode: 'total', hmScale: 'row', unitOpen: false, first: true };

(async function init() {
  shell('/');
  try { [S.data, S.cfg] = await Promise.all([API.list(), API.config()]); }
  catch (e) { $('#app').innerHTML = `<div class="empty">Não foi possível carregar os dados. O servidor está rodando?<br>${esc(e.message)}</div>`; return; }
  const anos = years();
  S.ano = anos[0] ?? new Date().getFullYear();
  S.units = new Set(allUnits());
  render();
})();

const years = () => [...new Set(S.data.map(r => r.ano))].sort((a, b) => b - a);
const allUnits = () => [...new Set(S.data.map(r => r.unidade))].sort();
const uname = u => S.cfg.unidades?.[u]?.nome || '';

// ---------- cálculos ----------
function calc() {
  const all = S.data.filter(r => r.ano === S.ano);
  const rows = all.filter(r => S.units.has(r.unidade) && r.mes >= S.de && r.mes <= S.ate);
  const byUM = {}, tot = Array(13).fill(null), cov = Array(13).fill(0);
  rows.forEach(r => {
    (byUM[r.unidade] ||= Array(13).fill(null))[r.mes] = r.consumo;
    tot[r.mes] = (tot[r.mes] || 0) + r.consumo; cov[r.mes]++;
  });
  const units = Object.keys(byUM).sort();
  const uTot = Object.fromEntries(units.map(u => [u, byUM[u].reduce((a, b) => a + (b || 0), 0)]));
  const total = Object.values(uTot).reduce((a, b) => a + b, 0);
  const months = [...Array(12).keys()].map(i => i + 1).filter(m => tot[m] != null);
  const media = months.length ? total / months.length : 0;
  let pico = null; months.forEach(m => { if (!pico || tot[m] > pico.v) pico = { m, v: tot[m] }; });
  let vari = null;
  if (months.length >= 2) { const l = months.at(-1), p = months.at(-2); vari = { l, p, pct: (tot[l] - tot[p]) / tot[p] * 100, partial: cov[l] < Math.max(...cov) * .7 }; }
  // per capita
  const pc = rows.filter(r => r.colaboradores > 0);
  const perCap = pc.length ? pc.reduce((a, r) => a + r.consumo, 0) / pc.reduce((a, r) => a + r.colaboradores, 0) : null;
  const totAll = all.reduce((a, r) => a + r.consumo, 0);
  return { all, rows, byUM, tot, cov, units, uTot, total, months, media, pico, vari, perCap, totAll, nUnits: allUnits().length };
}

// ---------- render ----------
function render() {
  const y0 = scrollY;
  const C = calc(), anos = years();
  const meta = S.cfg.metas?.[S.ano];
  const EN = C.rows.length ? engine(C, meta) : [];
  const app = $('#app');
  const chips = allUnits().map(u => `<span class="chip ${S.units.has(u) ? 'on' : ''}" data-u="${esc(u)}" title="${esc(uname(u))}"><i style="background:${unitColor(allUnits(), u)}"></i>${esc(u)}</span>`).join('');
  const optM = sel => MESES.map((m, i) => `<option value="${i + 1}" ${sel === i + 1 ? 'selected' : ''}>${m[0].toUpperCase() + m.slice(1)}</option>`).join('');

  app.innerHTML = `
  <section class="fbar reveal">
    <div class="fb-t"><h1>Consumo Água (em m³)</h1><div class="fsub">Consumo total de água em m³ pela(s) unidade(s) do SGB</div></div>
    <div class="ctrl noprint">
      <div class="yrs">${anos.map(a => `<button class="yp ${a === S.ano ? 'on' : ''}" data-y="${a}">${a}</button>`).join('')}</div>
      <select id="fDe" title="Mês inicial">${optM(S.de)}</select><span class="to">até</span><select id="fAte" title="Mês final">${optM(S.ate)}</select>
      <button class="bbtn" id="unitBtn">Unidades · ${S.units.size}/${allUnits().length} ▾</button>
      <span class="tools"><button class="ibtn" id="fsBtn" title="Tela cheia (Esc para sair)" aria-label="Tela cheia"><svg class="i-exp" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6M9 21H3v-6M21 3l-7.5 7.5M3 21l7.5-7.5"/></svg><svg class="i-cmp" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10h-6V4M3 14h6v6M15 10l6-6M9 14l-6 6"/></svg></button>
      <button class="xbtn2 pdf" onclick="print()" title="Salvar como PDF"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 14h6M9 17h4"/></svg>PDF</button>
      <a class="xbtn2 xls" href="/api/consumo.xlsx" title="Baixar planilha Excel formatada"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18"/></svg>Excel</a></span>
    </div>
  </section>
  ${C.rows.length ? kcards(C, meta) : ''}
  <section class="card unitpanel noprint ${S.unitOpen ? 'open' : ''}">
    <label>Unidades <a href="#" id="allU" class="lk">todas</a> · <a href="#" id="noU" class="lk">nenhuma</a></label><div class="chips">${chips}</div>
  </section>

  ${!C.rows.length ? `<div class="card empty" style="margin-top:18px">Nenhum dado para o filtro selecionado. <a href="/cadastro" style="color:var(--acc)">Cadastre</a> ou <a href="/importar" style="color:var(--acc)">importe</a> lançamentos.</div>` : `

  <div class="row r2" id="evolucao" style="scroll-margin-top:130px">
    <div class="card reveal" style="animation-delay:.1s">
      <div class="head"><div><h3>Evolução detalhada</h3><div class="sub">Total, empilhado ou por unidade · tracejado = média móvel de 3 meses</div></div>
        <div class="seg" id="modeSeg">${[['total', 'Total'], ['stack', 'Empilhado'], ['lines', 'Por unidade']].map(([k, n]) => `<button data-m="${k}" class="${S.mode === k ? 'on' : ''}">${n}</button>`).join('')}</div></div>
      ${chartMonthly(C, meta)}
    </div>
    ${tankCard(C, meta)}
  </div>
  <nav class="subnav noprint"><a href="#evolucao">Evolução</a><a href="#comparar">Comparativos</a><a href="#unidades">Unidades</a><a href="#detalhe">Detalhamento</a></nav>

  <section id="resumo" class="card reveal" style="margin-top:14px"><div class="head"><div><h3>Resumo executivo</h3><div class="sub" style="margin:0">Análise gerada automaticamente a partir dos dados lançados</div></div><span class="local">Regras estatísticas · sem IA externa</span></div>${resumo(C, meta, EN)}</section>

  <h2 class="sec" id="comparar">Comparativos entre anos</h2>
  <div class="row r3" style="margin-top:0">
    <div class="card reveal">${cumulative()}</div>
    <div class="card reveal">${annualBars()}</div>
  </div>
  <div class="row r3">
    <div class="card reveal">${radar()}</div>
    <div class="card reveal">${calendar()}</div>
  </div>
  <div class="row r3">
    <div class="card reveal">${waterfall(C)}</div>
    <div class="card reveal">${bubble(C)}</div>
  </div>

  <h2 class="sec" id="unidades">Análise por unidade</h2>
  <div class="row r3" style="margin-top:0">
    <div class="card reveal">${treemap(C)}</div>
    <div class="card reveal">${pareto(C)}</div>
  </div>
  <div class="card reveal" style="margin-top:18px">
    <div class="head"><div><h3>Mapa de calor</h3><div class="sub">Intensidade do consumo por unidade e mês (m³) — células vazias = sem lançamento</div></div>
      <div class="seg" id="hmSeg"><button data-s="row" class="${S.hmScale === 'row' ? 'on' : ''}">Escala por unidade</button><button data-s="global" class="${S.hmScale === 'global' ? 'on' : ''}">Escala global</button></div></div>${heatmap(C)}
  </div>
  <div class="row r3">
    <div class="card reveal"><h3>Ranking de unidades</h3><div class="sub">Total no período, em m³</div>${ranking(C)}</div>
    <div class="card reveal"><h3>Inteligência do painel</h3><div class="sub">Análise automática por regras estatísticas · roda no seu navegador, sem IA externa</div>${renderInsights(EN)}</div>
  </div>
  ${C.perCap != null ? `<div class="card reveal" style="margin-top:18px">${perCapita(C)}</div>` : ''}

  <h2 class="sec" id="detalhe">Detalhamento</h2>
  <div class="card reveal" style="margin-top:0">
    <h3>Tabela detalhada</h3><div class="sub">Consumo mensal por unidade (m³) — maior mês de cada unidade destacado</div>${tabela(C)}
    ${Object.entries(S.cfg.unidades || {}).filter(([, v]) => v.obs).map(([u, v]) => `<p style="font-size:12.5px;color:var(--mut);margin-top:12px">* ${esc(u)}: ${esc(v.obs)}</p>`).join('')}
  </div>`}`;
  bind(C);
  if (!S.first) scrollTo(0, y0);
  S.first = false;
}

function bind(C) {
  $$('.yp').forEach(b => b.onclick = () => { S.ano = +b.dataset.y; render(); });
  $('#fDe').onchange = e => { S.de = +e.target.value; if (S.de > S.ate) S.ate = S.de; render(); };
  $('#fAte').onchange = e => { S.ate = +e.target.value; if (S.ate < S.de) S.de = S.ate; render(); };
  $$('.chip').forEach(c => c.onclick = () => { const u = c.dataset.u; S.units.has(u) ? S.units.delete(u) : S.units.add(u); render(); });
  $('#allU').onclick = e => { e.preventDefault(); S.units = new Set(allUnits()); render(); };
  $('#noU').onclick = e => { e.preventDefault(); S.units = new Set(); render(); };
  $$('#modeSeg button').forEach(b => b.onclick = () => { S.mode = b.dataset.m; render(); });
  $$('#hmSeg button').forEach(b => b.onclick = () => { S.hmScale = b.dataset.s; const y = scrollY; render(); scrollTo(0, y); });
  $('#fsBtn').onclick = toggleFS;
  enhance();
  $('#unitBtn').onclick = () => { S.unitOpen = !S.unitOpen; $('.unitpanel').classList.toggle('open', S.unitOpen); };
  const mf = $('#metaForm');
  if (mf) mf.onsubmit = async e => {
    e.preventDefault();
    const v = parseFloat($('#metaIn').value.replace(/\./g, '').replace(',', '.'));
    S.cfg.metas ||= {}; if (v > 0) S.cfg.metas[S.ano] = v; else delete S.cfg.metas[S.ano];
    await API.saveConfig({ metas: S.cfg.metas }); toast(v > 0 ? 'Meta salva!' : 'Meta removida'); render();
  };
  const lv = $('#lvl'); if (lv) setTimeout(() => lv.style.transform = `translateY(${lv.dataset.y}px)`, 80);
  const tb = $('#tankTotal'); if (tb) countUp(tb, +tb.dataset.v, 0);
  $$('[data-cu]').forEach(el => countUp(el, +el.dataset.cu, +el.dataset.dec || 0));
}

// ---------- blocos ----------
function tankCard(C, meta) {
  const eq = C.totAll;
  const fill = meta ? Math.min(1, C.totAll / meta) : .62;
  const pct = meta ? C.totAll / meta * 100 : null;
  const y = 12 + (1 - fill) * 216;
  const wave = 'M-240 10 q30 -18 60 0' + ' t60 0'.repeat(13) + ' V280 H-240Z';
  return `<div class="card tank reveal" style="animation-delay:.1s">
    <h3>Meta anual ${S.ano}</h3>
    <div class="tankbox">
      <svg viewBox="0 0 240 240"><defs><clipPath id="cp"><circle cx="120" cy="120" r="108"/></clipPath>
        <linearGradient id="wg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a9dcf0"/><stop offset="1" stop-color="#6fbbdc"/></linearGradient></defs>
        <circle cx="120" cy="120" r="116" fill="none" stroke="#0b6e9933" stroke-width="2" stroke-dasharray="3 7"/>
        <circle cx="120" cy="120" r="108" fill="#eef4f8" stroke="#0b6e99" stroke-width="2"/>
        <g clip-path="url(#cp)"><g class="lvl" style="transform:translateY(${S.first ? 228 : y}px)" id="lvl" data-y="${y}"><g class="sway">
          <path class="tw2" d="${wave}" fill="#8ccbe6" opacity=".7" transform="translate(0,7)"/>
          <path class="tw1" d="${wave}" fill="url(#wg)" opacity=".95"/></g></g></g>
      </svg>
      <div class="mid"><b id="tankTotal" data-v="${C.totAll}">0</b><span>m³ no ano</span></div>
    </div>
    ${meta ? `<div style="font-size:14px"><b style="color:${pct > 100 ? 'var(--bad)' : 'var(--acc2)'};font-size:20px">${nf(pct, 1)}%</b> da meta de ${nf(meta)} m³</div>`
      : `<div style="font-size:13px;color:var(--mut)">Defina uma meta anual para o tanque medir seu progresso</div>`}
    <form class="metaform noprint" id="metaForm"><input id="metaIn" placeholder="Meta em m³" value="${meta ? nf(meta) : ''}"><button class="btn sm">${meta ? 'Atualizar' : 'Definir'}</button></form>
    <div class="eq">
      <div><b>${nf(eq / 2500, 2)}</b><span>piscinas olímpicas</span></div>
      <div><b>${nf(eq / .135)}</b><span>banhos de 15 min</span></div>
      <div><b>${nf(eq)}</b><span>caixas d’água de 1.000 L</span></div>
    </div>
    
  </div>`;
}

function kpis(C) {
  const v = C.vari;
  const varHtml = v ? `<span class="${v.pct > 5 ? 'up' : v.pct < -5 ? 'down' : 'flat'}">${v.pct > 0 ? '▲' : '▼'} ${nf(Math.abs(v.pct), 1)}%</span> ${MES3[v.l - 1]} vs ${MES3[v.p - 1]}${v.partial ? '<span class="pill">mês parcial</span>' : ''}` : '—';
  const k = (c, label, val, unit, d, dec = 0) => `<div class="card kpi reveal" style="--kc:${c}"><h3>${label}</h3><div class="v"><span data-cu="${val}" data-dec="${dec}">0</span><small>${unit}</small></div><div class="d">${d}</div></div>`;
  return [
    k('#0b6e99', 'Consumo total', C.total, 'm³', `${C.months.length} ${C.months.length === 1 ? 'mês' : 'meses'} com lançamento`),
    k('#0f8a6d', 'Média mensal', C.media, 'm³', `entre ${C.units.length} unidades`, 0),
    k('#d97706', 'Pico mensal', C.pico?.v || 0, 'm³', C.pico ? `em ${MESES[C.pico.m - 1]}` : '—'),
    (() => { const y = yoy(C); return `<div class="card kpi reveal" style="--kc:${y && y.pct > 0 ? '#c0262d' : '#0f8a6d'}"><h3>Vs. ${S.ano - 1}</h3><div class="v">${y ? (y.pct > 0 ? '+' : '') + nf(y.pct, 1) + '<small>%</small>' : '—'}</div><div class="d">${y ? 'unidades/meses comparáveis' : 'sem ano anterior'} · mês a mês: ${varHtml}</div></div>`; })(),
    k('#7c3aed', 'Projeção anual', C.media * 12, 'm³', 'média mensal × 12 (linear)'),
    k('#60a5fa', 'Unidades', C.units.length, `/ ${C.nUnits}`, 'com consumo no filtro'),
  ].join('');
}

const niceMax = v => { if (v <= 0) return 10; const p = Math.pow(10, Math.floor(Math.log10(v))), n = v / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 3 ? 3 : n <= 4 ? 4 : n <= 5 ? 5 : 10) * p; };
function smooth(pts) {
  if (pts.length < 2) return pts.length ? `M${pts[0][0]},${pts[0][1]}` : '';
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    d += ` C${p1[0] + (p2[0] - p0[0]) / 6},${p1[1] + (p2[1] - p0[1]) / 6} ${p2[0] - (p3[0] - p1[0]) / 6},${p2[1] - (p3[1] - p1[1]) / 6} ${p2[0]},${p2[1]}`;
  }
  return d;
}

function chartMonthly(C, meta) {
  const W = 900, H = 300, L = 54, R = 14, T = 16, B = 32, bw = (W - L - R) / 12;
  const X = m => L + bw * (m - .5);
  const prev = S.data.filter(r => r.ano === S.ano - 1 && S.units.has(r.unidade));
  const prevTot = Array(13).fill(null); prev.forEach(r => prevTot[r.mes] = (prevTot[r.mes] || 0) + r.consumo);
  let mx = Math.max(...C.months.map(m => C.tot[m]), ...(S.mode === 'total' ? prevTot.filter(Boolean) : []), meta ? meta / 12 : 0);
  if (S.mode === 'lines') mx = Math.max(...C.units.flatMap(u => C.byUM[u].filter(Boolean)));
  const max = niceMax(mx * 1.05), Y = v => T + (H - T - B) * (1 - v / max);
  let g = '';
  for (let i = 0; i <= 5; i++) { const v = max * i / 5, y = Y(v); g += `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" stroke="#e6ecf1"/><text x="${L - 8}" y="${y + 4}" text-anchor="end">${nf(v)}</text>`; }
  for (let m = 1; m <= 12; m++) g += `<text x="${X(m)}" y="${H - 10}" text-anchor="middle" ${m < S.de || m > S.ate ? 'opacity=".3"' : ''}>${MES3[m - 1]}</text>`;
  let body = '';
  const ul = allUnits();
  if (S.mode === 'total') {
    const pts = C.months.map(m => [X(m), Y(C.tot[m])]);
    if (pts.length) {
      body += `<defs><linearGradient id="ag" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b6e99" stop-opacity=".55"/><stop offset="1" stop-color="#0b6e99" stop-opacity="0"/></linearGradient></defs>
      <path class="fade" d="${smooth(pts)} L${pts.at(-1)[0]},${Y(0)} L${pts[0][0]},${Y(0)}Z" fill="url(#ag)"/>
      <path class="draw" d="${smooth(pts)}" fill="none" stroke="#0b6e99" stroke-width="3.2" stroke-linecap="round"/>`;
    }
    const mm = C.months.map((m, i) => { const w = C.months.slice(Math.max(0, i - 2), i + 1); return [X(m), Y(w.reduce((a, k) => a + C.tot[k], 0) / w.length)]; });
    if (mm.length > 2) body += `<path d="${smooth(mm)}" fill="none" stroke="#0a3a55" stroke-width="2" stroke-dasharray="2 5" stroke-linecap="round"/>`;
    const pp = [...Array(12).keys()].map(i => i + 1).filter(m => prevTot[m] != null).map(m => [X(m), Y(prevTot[m])]);
    if (pp.length > 1) body += `<path d="${smooth(pp)}" fill="none" stroke="#7c3aed" stroke-width="2" stroke-dasharray="5 6" opacity=".9"/><text x="${W - R}" y="${T + 4}" text-anchor="end" fill="#7c3aed" style="fill:#7c3aed">┄ ${S.ano - 1}</text>`;
    C.months.forEach(m => body += `<circle class="dot fade" cx="${X(m)}" cy="${Y(C.tot[m])}" r="5" fill="#ffffff" stroke="#0b6e99" stroke-width="2.5" data-tip="<b>${nf(C.tot[m])} m³</b><br>${MESES[m - 1]} ${S.ano}<br>${C.cov[m]} de ${C.units.length} unidades lançaram${prevTot[m] ? `<br>${S.ano - 1}: ${nf(prevTot[m])} m³` : ''}"/>`);
    const fc = forecast(C), pm = Object.keys(fc.proj).map(Number).sort((a, b) => a - b);
    if (pm.length && C.months.length) {
      const lm = C.months.at(-1), pp2 = [[X(lm), Y(C.tot[lm])], ...pm.map(m => [X(m), Y(fc.proj[m])])];
      body += `<path d="${smooth(pp2)}" fill="none" stroke="#0b6e99" stroke-width="2.4" stroke-dasharray="3 6" stroke-linecap="round" opacity=".75"/>` +
        pm.map(m => `<circle class="dot" cx="${X(m)}" cy="${Y(fc.proj[m])}" r="5" fill="#fff" stroke="#0b6e99" stroke-width="2" stroke-dasharray="2 2" data-tip="<b>${nf(fc.proj[m])} m³ (projeção)</b><br>${MESES[m - 1]} ${S.ano}<br>${esc(fc.basis)}"/>`).join('') +
        `<text x="${X(pm[0])}" y="${Y(fc.proj[pm[0]]) - 12}" text-anchor="middle" style="fill:#0b6e99;font-size:11px;font-weight:600">projeção</text>`;
    }
  } else if (S.mode === 'stack') {
    C.months.forEach(m => {
      let acc = 0;
      C.units.forEach(u => { const v = C.byUM[u][m]; if (!v) return; const y0 = Y(acc), y1 = Y(acc + v); acc += v;
        body += `<rect class="grow" style="animation-delay:${m * 40}ms" x="${X(m) - bw * .31}" width="${bw * .62}" y="${y1}" height="${Math.max(0, y0 - y1 - 1)}" rx="3" fill="${unitColor(ul, u)}" data-tip="<b>${esc(u)}</b><br>${nf(v)} m³ em ${MESES[m - 1]}<br>total do mês: ${nf(C.tot[m])} m³"/>`; });
    });
  } else {
    C.units.forEach(u => {
      const col = unitColor(ul, u), ms = C.byUM[u].map((v, m) => v != null ? m : -1).filter(m => m > 0);
      const pts = ms.map(m => [X(m), Y(C.byUM[u][m])]);
      body += `<path class="draw" d="${smooth(pts)}" fill="none" stroke="${col}" stroke-width="2.4" stroke-linecap="round"/>`;
      ms.forEach(m => body += `<circle class="dot fade" cx="${X(m)}" cy="${Y(C.byUM[u][m])}" r="3.8" fill="${col}" data-tip="<b>${esc(u)}</b><br>${nf(C.byUM[u][m])} m³ em ${MESES[m - 1]}"/>`);
    });
  }
  if (meta && S.mode !== 'lines') body += `<line x1="${L}" x2="${W - R}" y1="${Y(meta / 12)}" y2="${Y(meta / 12)}" stroke="#d97706" stroke-dasharray="7 6" stroke-width="1.6"/><text x="${L + 6}" y="${Y(meta / 12) - 6}" style="fill:#d97706">meta mensal ≈ ${nf(meta / 12)} m³</text>`;
  const leg = S.mode !== 'total' ? `<div class="leg">${C.units.map(u => `<span><i style="background:${unitColor(ul, u)}"></i>${esc(u)}</span>`).join('')}</div>` : '';
  return `<svg class="ch" viewBox="0 0 ${W} ${H}">${g}${body}</svg>${leg}`;
}

function donut(C) {
  const ul = allUnits(), r = 68, cir = 2 * Math.PI * r;
  const list = C.units.map(u => [u, C.uTot[u]]).sort((a, b) => b[1] - a[1]);
  let off = 0;
  const arcs = list.map(([u, v]) => { const f = v / C.total, len = Math.max(0, f * cir - 2.5); const s = `<circle cx="100" cy="100" r="${r}" fill="none" stroke="${unitColor(ul, u)}" stroke-width="26" stroke-dasharray="${len} ${cir}" stroke-dashoffset="${-off}" transform="rotate(-90 100 100)" data-tip="<b>${esc(u)}</b><br>${nf(v)} m³ · ${nf(f * 100, 1)}%" style="transition:.2s;cursor:pointer" onmouseover="this.setAttribute('stroke-width',31)" onmouseout="this.setAttribute('stroke-width',26)"/>`; off += f * cir; return s; }).join('');
  const top = list[0];
  return `<svg class="ch" viewBox="0 0 200 200" style="max-width:260px;margin:0 auto">${arcs}
    <text x="100" y="96" text-anchor="middle" style="fill:#0f2233;font-size:24px;font-family:var(--disp);font-weight:700">${top ? nf(top[1] / C.total * 100, 0) + '%' : ''}</text>
    <text x="100" y="116" text-anchor="middle" style="font-size:12px">${top ? esc(top[0]) : ''}</text></svg>
    <div class="leg" style="justify-content:center">${list.slice(0, 8).map(([u]) => `<span><i style="background:${unitColor(ul, u)}"></i>${esc(u)}</span>`).join('')}</div>`;
}

function heatmap(C) {
  const ul = allUnits(); let gmx = 0; C.units.forEach(u => C.byUM[u].forEach(v => v > gmx && (gmx = v)));
  const col = (v, mx) => { const t = Math.sqrt(v / mx); const a = [226, 240, 247], b = [43, 140, 185], c = [8, 48, 80]; const k = t < .55 ? t / .55 : (t - .55) / .45, f = t < .55 ? [a, b] : [b, c]; return `rgb(${f[0].map((x, i) => Math.round(x + (f[1][i] - x) * k)).join(',')})`; };
  let h = `<div class="hm" style="grid-template-columns:110px repeat(12,1fr)"><div></div>${MES3.map(m => `<div class="mh">${m}</div>`).join('')}`;
  C.units.forEach(u => {
    const mx = S.hmScale === 'global' ? gmx : Math.max(...C.byUM[u].filter(v => v != null));
    h += `<div class="lab"><i style="background:${unitColor(ul, u)}"></i>${esc(u)}</div>`;
    for (let m = 1; m <= 12; m++) { const v = C.byUM[u][m]; h += v == null ? `<div class="c e"></div>` : `<div class="c" style="background:${col(v, mx)};color:${Math.sqrt(v / mx) > .45 ? '#fff' : '#0f2233'}" data-tip="<b>${esc(u)}</b><br>${nf(v)} m³ em ${MESES[m - 1]}">${nf(v)}</div>`; }
  });
  return h + '</div>';
}

function ranking(C) {
  const ul = allUnits(), list = C.units.map(u => [u, C.uTot[u]]).sort((a, b) => b[1] - a[1]), mx = list[0]?.[1] || 1;
  return `<div class="rk">${list.map(([u, v], i) => `<div class="it" data-tip="${esc(uname(u)) || esc(u)}"><span class="nm">${i + 1}. ${esc(u)}</span><div class="bar"><i style="width:${v / mx * 100}%;background:${unitColor(ul, u)};animation-delay:${i * 60}ms"></i></div><span class="vl"><b>${nf(v)}</b> · ${nf(v / C.total * 100, 1)}%</span></div>`).join('')}</div>`;
}

function compare(C) {
  const anos = years().slice().sort();
  if (anos.length < 2) return `<h3>Comparativo anual</h3><div class="sub">Compare anos lado a lado</div><div class="empty" style="padding:30px 10px">Só há dados de <b>${anos[0] ?? '—'}</b>. Cadastre ou importe outro ano (ex.: 2025) e o comparativo aparece aqui automaticamente.</div>`;
  const W = 560, H = 250, L = 46, R = 10, T = 10, B = 26, bw = (W - L - R) / 12;
  const ser = anos.map(a => { const t = Array(13).fill(null); S.data.filter(r => r.ano === a && S.units.has(r.unidade)).forEach(r => t[r.mes] = (t[r.mes] || 0) + r.consumo); return [a, t]; });
  const max = niceMax(Math.max(...ser.flatMap(([, t]) => t.filter(Boolean))) * 1.05), Y = v => T + (H - T - B) * (1 - v / max), X = m => L + bw * (m - .5);
  let g = ''; for (let i = 0; i <= 4; i++) { const v = max * i / 4; g += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#e6ecf1"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${nf(v)}</text>`; }
  MES3.forEach((m, i) => g += `<text x="${X(i + 1)}" y="${H - 8}" text-anchor="middle">${m}</text>`);
  const cols = ['#7c3aed', '#d97706', '#0f8a6d', '#0b6e99', '#c0262d'];
  const lines = ser.map(([a, t], k) => { const c = cols[(k + (anos.length > 4 ? 0 : 4 - anos.length + 1)) % cols.length] || '#0b6e99'; const col = a === S.ano ? '#0b6e99' : c; const ms = t.map((v, m) => v != null ? m : -1).filter(m => m > 0);
    return `<path d="${smooth(ms.map(m => [X(m), Y(t[m])]))}" fill="none" stroke="${col}" stroke-width="${a === S.ano ? 3 : 2}" ${a === S.ano ? '' : 'stroke-dasharray="5 5"'}/>` + ms.map(m => `<circle class="dot" cx="${X(m)}" cy="${Y(t[m])}" r="3.5" fill="${col}" data-tip="<b>${a}</b> · ${MESES[m - 1]}<br>${nf(t[m])} m³"/>`).join(''); }).join('');
  return `<h3>Comparativo anual</h3><div class="sub">Total mensal de cada ano (unidades filtradas)</div><svg class="ch" viewBox="0 0 ${W} ${H}">${g}${lines}</svg>
    <div class="leg">${ser.map(([a], k) => `<span><i style="background:${a === S.ano ? '#0b6e99' : cols[(k + (anos.length > 4 ? 0 : 4 - anos.length + 1)) % cols.length]}"></i>${a}</span>`).join('')}</div>`;
}

function perCapita(C) {
  if (C.perCap == null) return `<h3>Consumo per capita</h3><div class="sub">m³ por colaborador / mês</div><div class="empty" style="padding:30px 10px">Informe o nº de <b>colaboradores</b> nos lançamentos (<a href="/cadastro" style="color:var(--acc)">Cadastrar</a>) e o indicador per capita aparece aqui, como na página 7 do painel original.</div>`;
  const ul = allUnits(), by = {};
  C.rows.filter(r => r.colaboradores > 0).forEach(r => { const o = by[r.unidade] ||= { c: 0, p: 0 }; o.c += r.consumo; o.p += r.colaboradores; });
  const list = Object.entries(by).map(([u, o]) => [u, o.c / o.p]).sort((a, b) => b[1] - a[1]), mx = list[0][1];
  return `<h3>Consumo per capita</h3><div class="sub">m³ por colaborador / mês</div>
    <div style="font-family:var(--disp);font-size:44px;font-weight:700;margin-bottom:12px">${nf(C.perCap, 2)}<small style="font-size:14px;color:var(--mut);font-weight:400"> m³/colab.</small></div>
    <div class="rk">${list.map(([u, v], i) => `<div class="it"><span class="nm">${esc(u)}</span><div class="bar"><i style="width:${v / mx * 100}%;background:${unitColor(ul, u)};animation-delay:${i * 60}ms"></i></div><span class="vl"><b>${nf(v, 2)}</b></span></div>`).join('')}</div>`;
}

function tabela(C) {
  const ul = allUnits(), colTot = C.tot;
  const spark = (arr, col) => { const pts = arr.map((v, m) => v != null ? [m, v] : null).filter(Boolean); if (pts.length < 2) return ''; const mx = Math.max(...pts.map(p => p[1])); return `<svg width="86" height="26" viewBox="0 0 86 26"><polyline fill="none" stroke="${col}" stroke-width="2" stroke-linejoin="round" points="${pts.map(([m, v]) => `${(m - 1) / 11 * 84 + 1},${24 - v / mx * 22}`).join(' ')}"/></svg>`; };
  return `<div class="tw"><table class="t"><thead><tr><th>Unidade</th>${MES3.map(m => `<th class="n">${m}</th>`).join('')}<th class="n">Total</th><th>Tendência</th></tr></thead><tbody>
  ${C.units.map(u => { const a = C.byUM[u], mx = Math.max(...a.filter(v => v != null)); return `<tr><td><b style="color:${unitColor(ul, u)}">●</b> ${esc(u)}</td>${a.slice(1).map(v => `<td class="n" ${v === mx ? 'style="color:var(--acc);font-weight:700"' : ''}>${v == null ? '<span style="opacity:.25">·</span>' : nf(v)}</td>`).join('')}<td class="n"><b>${nf(C.uTot[u])}</b></td><td>${spark(a, unitColor(ul, u))}</td></tr>`; }).join('')}
  <tr style="font-weight:700"><td>Total</td>${colTot.slice(1).map(v => `<td class="n">${v == null ? '' : nf(v)}</td>`).join('')}<td class="n" style="color:var(--acc)">${nf(C.total)}</td><td></td></tr></tbody></table></div>`;
}



