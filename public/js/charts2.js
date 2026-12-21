// Gráficos adicionais do painel (multi-ano, comparativos, estatística)
const YC = ['#7c3aed', '#d97706', '#0f8a6d', '#0b6e99', '#c0262d', '#2563eb'];
const yearColor = y => YC[years().slice().sort().indexOf(y) % YC.length];
const sumArr = a => a.reduce((s, v) => s + (v || 0), 0);

// totais por ano/mês (unidades filtradas)
function ymTot() {
  const o = {};
  S.data.forEach(r => { if (!S.units.has(r.unidade)) return; (o[r.ano] ||= Array(13).fill(null))[r.mes] = (o[r.ano][r.mes] || 0) + r.consumo; });
  return o;
}
const monthsOf = arr => arr.map((v, m) => v != null && m ? m : 0).filter(Boolean);

// ---------- resumo executivo + variação vs ano anterior (mesmos meses) ----------
function yoy(C) {
  // comparação "like-for-like": só pares unidade+mês que têm dado nos dois anos (evita distorção por unidades que ainda não lançaram)
  const prev = {}; S.data.forEach(r => { if (r.ano === S.ano - 1) prev[r.unidade + '|' + r.mes] = r.consumo; });
  let b = 0, c = 0, n = 0;
  C.rows.forEach(r => { const p = prev[r.unidade + '|' + r.mes]; if (p != null) { b += p; c += r.consumo; n++; } });
  if (!n || !b) return null;
  return { base: b, cur: c, pct: (c - b) / b * 100, n };
}
function resumo(C, meta, EN = []) {
  const y = yoy(C), f = forecast(C), ul = allUnits();
  const srt = Object.entries(C.uTot).sort((a, b) => b[1] - a[1]), top = srt[0], t3 = srt.slice(0, 3), s3 = sumArr(t3.map(x => x[1]));
  const lowM = C.months.reduce((b, m) => b == null || C.tot[m] < C.tot[b] ? m : b, null), v = C.vari;
  const nC = EN.filter(i => i.sev === 'crit').length, nW = EN.filter(i => i.sev === 'warn').length;
  const worst = EN.find(i => i.sev === 'crit' || i.sev === 'warn'), comp = EN.find(i => i.title.startsWith('Completude'));
  const st = y ? (y.pct <= -5 ? ['good', 'Em queda'] : y.pct >= 5 ? ['bad', 'Em alta'] : ['flat', 'Estável']) : ['flat', 'Sem comparação'];
  const tag = (k, t) => `<span class="tag ${k}">${t}</span>`;
  const blk = (c, t, tg, h, p, extra = '') => `<div class="rb" style="--c:${c}"><div class="t"><span>${t}</span>${tg}</div><div class="h">${h}</div><p>${p}</p>${extra}</div>`;
  const stk = `<div class="stk">${t3.map(([u, x]) => `<i style="width:${x / C.total * 100}%;background:${unitColor(ul, u)}" data-tip="<b>${esc(u)}</b><br>${nf(x)} m³ · ${nf(x / C.total * 100, 1)}%"></i>`).join('')}</div>`;
  const metaTxt = meta ? `Meta de ${nf(meta)} m³: a projeção equivale a <b>${nf(f.total / meta * 100, 0)}%</b> dela.` : 'Sem meta definida — informe no medidor ao lado.';
  return `<div class="rs">
    ${blk('#0b6e99', 'Situação geral', tag(st[0], st[1]), y ? `${y.pct > 0 ? '+' : '−'}${nf(Math.abs(y.pct), 1)}% <small>vs ${S.ano - 1}</small>` : '—',
      y ? `Comparando só unidades e meses lançados nos dois anos: ${nf(y.base)} → ${nf(y.cur)} m³ (${y.n} pares).` : `Não há dados de ${S.ano - 1} para comparar.`)}
    ${blk('#0f8a6d', 'Concentração', '', top ? `${esc(top[0])} · ${nf(top[1] / C.total * 100, 1)}%` : '—',
      top ? `Maior consumidora do período. As ${t3.length} maiores (${t3.map(x => esc(x[0])).join(', ')}) somam <b>${nf(s3 / C.total * 100, 0)}%</b> do total.` : '', top ? stk : '')}
    ${blk('#7c3aed', 'Sazonalidade', '', C.pico ? `Pico em ${MESES[C.pico.m - 1]}` : '—',
      C.pico ? `${nf(C.pico.v)} m³ no mês mais alto; o mais baixo foi ${MESES[lowM - 1]} (${nf(C.tot[lowM])} m³).${v ? (v.partial ? ` ${MESES[v.l - 1][0].toUpperCase() + MESES[v.l - 1].slice(1)} ainda tem lançamento parcial, por isso não entra na comparação mensal.` : ` Último mês: ${v.pct >= 0 ? '+' : '−'}${nf(Math.abs(v.pct), 1)}% sobre ${MES3[v.p - 1]}.`) : ''}` : '')}
    ${blk('#d97706', 'Projeção e meta', meta ? tag(f.total > meta ? 'bad' : 'good', f.total > meta ? 'Acima da meta' : 'Dentro da meta') : '', `${nf(f.total)} <small>m³ em ${S.ano}</small>`, `Estimativa ${esc(f.basis)}. ${metaTxt}`)}
    ${blk(nC ? '#c0262d' : nW ? '#d97706' : '#0f8a6d', 'Pontos de atenção', tag(nC ? 'bad' : nW ? 'warn' : 'good', nC ? 'Crítico' : nW ? 'Atenção' : 'OK'), `${nC} crítico${nC === 1 ? '' : 's'} · ${nW} em atenção`,
      worst ? `Principal: <b>${worst.title}</b>. Veja todos em “Inteligência do painel”.` : 'Nenhuma anomalia relevante encontrada nos dados.')}
    ${comp ? blk('#0b6e99', 'Qualidade dos dados', tag(comp.sev === 'ok' ? 'good' : comp.sev === 'info' ? 'flat' : 'warn', comp.sev === 'ok' ? 'Completo' : 'Lacunas'), `${comp.title.replace('Completude dos dados: ', '')} <small>completos</small>`, comp.text) : ''}
  </div>`;
}

// ---------- média mensal por ano ----------
function annualBars() {
  const T = ymTot(), ys = Object.keys(T).map(Number).sort();
  const d = ys.map(y => { const ms = monthsOf(T[y]); const tot = sumArr(T[y]); return { y, nm: ms.length, tot, avg: ms.length ? tot / ms.length : 0 }; });
  const W = 560, H = 270, L = 48, R = 12, T0 = 30, B = 40, max = niceMax(Math.max(...d.map(x => x.avg), 1) * 1.1), Y = v => T0 + (H - T0 - B) * (1 - v / max);
  const bw = (W - L - R) / d.length;
  let g = ''; for (let i = 0; i <= 4; i++) { const v = max * i / 4; g += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#e6ecf1"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${nf(v)}</text>`; }
  const bars = d.map((x, i) => {
    const cx = L + bw * (i + .5), w = Math.min(70, bw * .56), prev = d[i - 1], dv = prev && prev.avg ? (x.avg / prev.avg - 1) * 100 : null;
    return `<rect class="grow" style="animation-delay:${i * 90}ms" x="${cx - w / 2}" y="${Y(x.avg)}" width="${w}" height="${Y(0) - Y(x.avg)}" rx="3" fill="${yearColor(x.y)}" ${x.nm < 12 ? 'opacity=".78"' : ''} data-tip="<b>${x.y}</b><br>média: ${nf(x.avg)} m³/mês<br>total: ${nf(x.tot)} m³<br>${x.nm} meses com dado"/>
      <text x="${cx}" y="${Y(x.avg) - 8}" text-anchor="middle" style="fill:#0f2233;font-weight:700;font-size:13px">${nf(x.avg)}</text>
      ${dv != null ? `<text x="${cx}" y="${Y(x.avg) - 22}" text-anchor="middle" style="fill:${dv > 0 ? '#c0262d' : '#0f8a6d'};font-size:11.5px;font-weight:600">${dv > 0 ? '▲' : '▼'} ${nf(Math.abs(dv), 1)}%</text>` : ''}
      <text x="${cx}" y="${H - 20}" text-anchor="middle" style="fill:#0f2233;font-weight:600;font-size:13px">${x.y}</text><text x="${cx}" y="${H - 6}" text-anchor="middle">${x.nm < 12 ? x.nm + ' meses' : '12 meses'}</text>`;
  }).join('');
  return `<h3>Média mensal por ano</h3><div class="sub">m³ por mês e variação sobre o ano anterior (anos parciais têm menos unidades lançadas)</div><svg class="ch" viewBox="0 0 ${W} ${H}">${g}${bars}</svg>`;
}

// ---------- acumulado no ano ----------
function cumulative() {
  const T = ymTot(), ys = Object.keys(T).map(Number).sort();
  const W = 560, H = 270, L = 52, R = 14, T0 = 14, B = 28, bw = (W - L - R) / 12;
  const ser = ys.map(y => { let a = 0; return [y, T[y].map((v, m) => m && v != null ? (a += v) : (m ? null : null))]; });
  const mx = niceMax(Math.max(...ser.flatMap(([, s]) => s.filter(v => v != null))) * 1.05), X = m => L + bw * (m - .5), Y = v => T0 + (H - T0 - B) * (1 - v / mx);
  let g = ''; for (let i = 0; i <= 4; i++) { const v = mx * i / 4; g += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#e6ecf1"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${nf(v)}</text>`; }
  MES3.forEach((m, i) => g += `<text x="${X(i + 1)}" y="${H - 8}" text-anchor="middle">${m}</text>`);
  const lines = ser.map(([y, s]) => { const ms = monthsOf(s), pts = ms.map(m => [X(m), Y(s[m])]); const cur = y === S.ano;
    return `<path class="${cur ? 'draw' : ''}" d="${smooth(pts)}" fill="none" stroke="${yearColor(y)}" stroke-width="${cur ? 3.2 : 2}" ${cur ? '' : 'opacity=".8"'} stroke-linecap="round"/>` +
      ms.map(m => `<circle class="dot" cx="${X(m)}" cy="${Y(s[m])}" r="${cur ? 4 : 2.6}" fill="${yearColor(y)}" data-tip="<b>${y}</b> · até ${MESES[m - 1]}<br>acumulado: ${nf(s[m])} m³"/>`).join(''); }).join('');
  const leg = `<div class="leg">${ys.map(y => `<span><i style="background:${yearColor(y)}"></i>${y}</span>`).join('')}</div>`;
  return `<h3>Consumo acumulado no ano</h3><div class="sub">Soma progressiva mês a mês — compara o ritmo entre os anos</div><svg class="ch" viewBox="0 0 ${W} ${H}">${g}${lines}</svg>${leg}`;
}

// ---------- sazonalidade (radar) ----------
function radar() {
  const T = ymTot(), ys = Object.keys(T).map(Number).sort();
  const W = 560, H = 330, cx = 280, cy = 168, R = 118;
  const mx = niceMax(Math.max(...ys.flatMap(y => T[y].filter(v => v != null))) * 1.02);
  const P = (m, v) => { const a = -Math.PI / 2 + (m - 1) * Math.PI / 6; return [cx + Math.cos(a) * R * v / mx, cy + Math.sin(a) * R * v / mx]; };
  let g = ''; for (let k = 1; k <= 4; k++) { g += `<polygon points="${[...Array(12).keys()].map(i => P(i + 1, mx * k / 4).join(',')).join(' ')}" fill="none" stroke="#e1e8ee"/>`; g += `<text x="${cx + 4}" y="${cy - R * k / 4 + 12}" style="font-size:10px">${nf(mx * k / 4)}</text>`; }
  for (let m = 1; m <= 12; m++) { const [x, y] = P(m, mx), [lx, ly] = P(m, mx * 1.17); g += `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="#e1e8ee"/><text x="${lx}" y="${ly + 4}" text-anchor="middle">${MES3[m - 1]}</text>`; }
  const polys = ys.map(y => { const ms = monthsOf(T[y]); if (ms.length < 3) return ''; const cur = y === S.ano; const pts = ms.map(m => P(m, T[y][m]).join(',')).join(' ');
    return `<polygon points="${pts}" fill="${yearColor(y)}" fill-opacity="${cur ? .16 : .05}" stroke="${yearColor(y)}" stroke-width="${cur ? 2.8 : 1.8}"/>` + ms.map(m => { const [x, yy] = P(m, T[y][m]); return `<circle class="dot" cx="${x}" cy="${yy}" r="3" fill="${yearColor(y)}" data-tip="<b>${y}</b> · ${MESES[m - 1]}<br>${nf(T[y][m])} m³"/>`; }).join(''); }).join('');
  return `<h3>Sazonalidade</h3><div class="sub">Perfil mensal de cada ano — revela meses críticos recorrentes</div><svg class="ch" viewBox="0 0 ${W} ${H}">${g}${polys}</svg><div class="leg" style="justify-content:center">${ys.map(y => `<span><i style="background:${yearColor(y)}"></i>${y}</span>`).join('')}</div>`;
}

// ---------- calendário ano × mês ----------
function calendar() {
  const T = ymTot(), ys = Object.keys(T).map(Number).sort((a, b) => b - a); let mx = 0; ys.forEach(y => T[y].forEach(v => v > mx && (mx = v)));
  const col = v => { const t = Math.sqrt(v / mx); const a = [226, 240, 247], b = [43, 140, 185], c = [8, 48, 80], k = t < .55 ? t / .55 : (t - .55) / .45, f = t < .55 ? [a, b] : [b, c]; return `rgb(${f[0].map((x, i) => Math.round(x + (f[1][i] - x) * k)).join(',')})`; };
  let h = `<div class="hm" style="grid-template-columns:48px repeat(12,1fr)"><div></div>${MES3.map(m => `<div class="mh">${m}</div>`).join('')}`;
  ys.forEach(y => { h += `<div class="lab" style="font-weight:700">${y}</div>`; for (let m = 1; m <= 12; m++) { const v = T[y][m]; h += v == null ? `<div class="c e" style="height:44px"></div>` : `<div class="c" style="height:44px;background:${col(v)};color:${Math.sqrt(v / mx) > .45 ? '#fff' : '#0f2233'}" data-tip="<b>${MESES[m - 1]} ${y}</b><br>${nf(v)} m³">${nf(v)}</div>`; } });
  return `<h3>Calendário de consumo</h3><div class="sub">Total mensal (m³) de todas as unidades filtradas — ano × mês</div>${h}</div>`;
}

// ---------- treemap ----------
function squarify(items, x, y, w, h) {
  const total = items.reduce((a, i) => a + i.v, 0), res = []; let rest = items.map(i => ({ ...i, a: i.v / total * w * h }));
  while (rest.length) {
    const short = Math.min(w, h); let row = [rest[0]], i = 1;
    const worst = r => { const s = sumA(r), mx = Math.max(...r.map(z => z.a)), mn = Math.min(...r.map(z => z.a)); return Math.max(short * short * mx / (s * s), s * s / (short * short * mn)); };
    const sumA = r => r.reduce((a, z) => a + z.a, 0);
    while (i < rest.length) { const nr = [...row, rest[i]]; if (worst(nr) <= worst(row)) { row = nr; i++; } else break; }
    const s = sumA(row);
    if (w >= h) { const rw = s / h; let yy = y; row.forEach(r => { const rh = r.a / rw; res.push({ ...r, x, y: yy, w: rw, h: rh }); yy += rh; }); x += rw; w -= rw; }
    else { const rh = s / w; let xx = x; row.forEach(r => { const rw = r.a / rh; res.push({ ...r, x: xx, y, w: rw, h: rh }); xx += rw; }); y += rh; h -= rh; }
    rest = rest.slice(row.length);
  }
  return res;
}
function treemap(C) {
  const ul = allUnits(), items = C.units.map(u => ({ u, v: C.uTot[u] })).filter(i => i.v > 0).sort((a, b) => b.v - a.v);
  const W = 560, H = 290, rects = squarify(items, 0, 0, W, H);
  const body = rects.map(r => `<g data-tip="<b>${esc(r.u)}</b>${uname(r.u) ? '<br>' + esc(uname(r.u)) : ''}<br>${nf(r.v)} m³ · ${nf(r.v / C.total * 100, 1)}%"><rect x="${r.x + 1}" y="${r.y + 1}" width="${Math.max(0, r.w - 2)}" height="${Math.max(0, r.h - 2)}" rx="4" fill="${unitColor(ul, r.u)}" opacity=".92"/>
    ${r.w > 60 && r.h > 34 ? `<text x="${r.x + 9}" y="${r.y + 20}" style="fill:#fff;font-weight:700;font-size:${r.w > 150 ? 15 : 12}px">${esc(r.u)}</text><text x="${r.x + 9}" y="${r.y + 36}" style="fill:#ffffffd9;font-size:11.5px">${nf(r.v)} m³ · ${nf(r.v / C.total * 100, 0)}%</text>` : ''}</g>`).join('');
  return `<h3>Mapa de participação</h3><div class="sub">Área proporcional ao consumo de cada unidade no período</div><svg class="ch" viewBox="0 0 ${W} ${H}">${body}</svg>`;
}

// ---------- Pareto ----------
function pareto(C) {
  const ul = allUnits(), l = C.units.map(u => [u, C.uTot[u]]).sort((a, b) => b[1] - a[1]).slice(0, 12), tot = C.total;
  const W = 560, H = 290, L = 46, R = 40, T0 = 14, B = 52, bw = (W - L - R) / l.length, mx = niceMax(l[0][1] * 1.05);
  const Y = v => T0 + (H - T0 - B) * (1 - v / mx), Y2 = p => T0 + (H - T0 - B) * (1 - p / 100);
  let g = ''; for (let i = 0; i <= 4; i++) { const v = mx * i / 4; g += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#e6ecf1"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${nf(v)}</text><text x="${W - R + 6}" y="${Y(v) + 4}">${i * 25}%</text>`; }
  let acc = 0; const pts = [];
  const bars = l.map(([u, v], i) => { acc += v; const p = acc / tot * 100, cx = L + bw * (i + .5); pts.push([cx, Y2(p)]);
    return `<rect class="grow" style="animation-delay:${i * 50}ms" x="${cx - bw * .33}" y="${Y(v)}" width="${bw * .66}" height="${Y(0) - Y(v)}" rx="2" fill="${unitColor(ul, u)}" data-tip="<b>${esc(u)}</b><br>${nf(v)} m³ (${nf(v / tot * 100, 1)}%)<br>acumulado: ${nf(p, 1)}%"/>
      <text transform="translate(${cx},${H - B + 12}) rotate(-38)" text-anchor="end" style="font-size:10.5px">${esc(u)}</text>`; }).join('');
  const dots = pts.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.2" fill="#fff" stroke="#0a3a55" stroke-width="2"/>`).join('');
  return `<h3>Análise de Pareto</h3><div class="sub">Poucas unidades concentram a maior parte do consumo (linha = % acumulado)</div><svg class="ch" viewBox="0 0 ${W} ${H}">${g}<line x1="${L}" x2="${W - R}" y1="${Y2(80)}" y2="${Y2(80)}" stroke="#d97706" stroke-dasharray="5 5"/><text x="${L + 6}" y="${Y2(80) - 5}" style="fill:#b45309">80%</text>${bars}<path d="${smooth(pts)}" fill="none" stroke="#0a3a55" stroke-width="2.2"/>${dots}</svg>`;
}

// ---------- cascata ano a ano por unidade ----------
function waterfall(C) {
  const prev = S.data.filter(r => r.ano === S.ano - 1 && S.units.has(r.unidade));
  const head = `<h3>Cascata de variação</h3><div class="sub">O que mais pesou na diferença entre ${S.ano - 1} e ${S.ano} (mesmos meses)</div>`;
  if (!prev.length || !C.months.length) return head + `<div class="empty" style="padding:30px 10px">Sem dados de ${S.ano - 1} para comparar.</div>`;
  const ms = new Set(C.months), b = {}; prev.filter(r => ms.has(r.mes)).forEach(r => b[r.unidade] = (b[r.unidade] || 0) + r.consumo);
  const us = new Set([...Object.keys(b), ...C.units]), d = [...us].map(u => [u, (C.uTot[u] || 0) - (b[u] || 0)]).sort((x, y) => Math.abs(y[1]) - Math.abs(x[1]));
  const top = d.slice(0, 7), rest = d.slice(7).reduce((a, x) => a + x[1], 0);
  const steps = [...top, ...(d.length > 7 ? [['Demais', rest]] : [])];
  const start = sumArr(Object.values(b)), end = C.total;
  const W = 560, H = 290, L = 52, R = 10, T0 = 16, B = 56;
  let run = start; const bars = [{ n: String(S.ano - 1), a: 0, b: start, t: 'tot' }];
  steps.forEach(([u, v]) => { bars.push({ n: u, a: run, b: run + v, t: v >= 0 ? 'up' : 'dn', v }); run += v; });
  bars.push({ n: String(S.ano), a: 0, b: end, t: 'tot' });
  const vals = bars.flatMap(x => [x.a || start, x.b]).filter(Boolean); const lo = Math.max(0, Math.min(...vals) * .85), hi = Math.max(...vals) * 1.06;
  const Y = v => T0 + (H - T0 - B) * (1 - (Math.max(v, lo) - lo) / (hi - lo)), bw = (W - L - R) / bars.length;
  let g = ''; for (let i = 0; i <= 4; i++) { const v = lo + (hi - lo) * i / 4; g += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#e6ecf1"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${nf(v)}</text>`; }
  const body = bars.map((x, i) => { const cx = L + bw * (i + .5), w = bw * .62, y1 = Y(Math.max(x.a, x.b)), y2 = Y(Math.min(x.a, x.b) || lo), col = x.t === 'tot' ? '#0a3a55' : x.t === 'up' ? '#c0262d' : '#0f8a6d';
    return `<rect class="grow" style="animation-delay:${i * 60}ms" x="${cx - w / 2}" y="${y1}" width="${w}" height="${Math.max(2, y2 - y1)}" rx="2" fill="${col}" data-tip="<b>${esc(x.n)}</b><br>${x.t === 'tot' ? nf(x.b) + ' m³' : (x.v > 0 ? '+' : '') + nf(x.v) + ' m³'}"/>
      <text x="${cx}" y="${y1 - 5}" text-anchor="middle" style="fill:#0f2233;font-size:11px;font-weight:600">${x.t === 'tot' ? nf(x.b) : (x.v > 0 ? '+' : '') + nf(x.v)}</text>
      <text transform="translate(${cx},${H - B + 12}) rotate(-38)" text-anchor="end" style="font-size:10.5px">${esc(x.n)}</text>`; }).join('');
  return head + `<svg class="ch" viewBox="0 0 ${W} ${H}">${g}${body}</svg><div class="leg"><span><i style="background:#c0262d"></i>aumento</span><span><i style="background:#0f8a6d"></i>redução</span><span>eixo vertical truncado</span></div>`;
}

// ---------- bolhas: consumo × variabilidade ----------
function bubble(C) {
  const ul = allUnits(), pts = C.units.map(u => { const v = C.byUM[u].filter(x => x != null); if (v.length < 3) return null; const mu = sumArr(v) / v.length, sd = Math.sqrt(v.reduce((a, x) => a + (x - mu) ** 2, 0) / v.length); return { u, mu, cv: mu ? sd / mu * 100 : 0, tot: C.uTot[u] }; }).filter(Boolean);
  const head = `<h3>Consumo × variabilidade</h3><div class="sub">Eixo X: média mensal (escala log) · Eixo Y: variação (desvio ÷ média) · bolha = total</div>`;
  if (pts.length < 3) return head + `<div class="empty" style="padding:30px 10px">Selecione mais unidades/meses.</div>`;
  const W = 560, H = 290, L = 50, R = 20, T0 = 16, B = 38;
  const lx = v => Math.log10(Math.max(v, .5)), x0 = Math.floor(Math.min(...pts.map(p => lx(p.mu)))), x1 = Math.ceil(Math.max(...pts.map(p => lx(p.mu)))) + .15, ymax = niceMax(Math.max(...pts.map(p => p.cv)) * 1.1);
  const X = v => L + (W - L - R) * (lx(v) - x0) / (x1 - x0), Y = v => T0 + (H - T0 - B) * (1 - v / ymax), rr = Math.max(...pts.map(p => p.tot));
  let g = ''; for (let i = 0; i <= 4; i++) { const v = ymax * i / 4; g += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#e6ecf1"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${nf(v)}%</text>`; }
  for (let e = x0; e <= x1; e++) { const xx = L + (W - L - R) * (e - x0) / (x1 - x0); g += `<text x="${xx}" y="${H - 18}" text-anchor="middle">${nf(Math.pow(10, e))}</text>`; }
  g += `<text x="${(L + W - R) / 2}" y="${H - 3}" text-anchor="middle">média mensal (m³)</text>`;
  const bs = pts.map(p => `<circle cx="${X(p.mu)}" cy="${Y(p.cv)}" r="${5 + 20 * Math.sqrt(p.tot / rr)}" fill="${unitColor(ul, p.u)}" fill-opacity=".55" stroke="${unitColor(ul, p.u)}" stroke-width="1.5" style="transition:none" data-tip="<b>${esc(p.u)}</b><br>média: ${nf(p.mu)} m³/mês<br>variação: ${nf(p.cv, 0)}%<br>total: ${nf(p.tot)} m³"/><text x="${X(p.mu)}" y="${Y(p.cv) - 8 - 20 * Math.sqrt(p.tot / rr)}" text-anchor="middle" style="font-size:10.5px;fill:#0f2233">${esc(p.u)}</text>`).join('');
  return head + `<svg class="ch" viewBox="0 0 ${W} ${H}">${g}${bs}</svg>`;
}

// ---------- faixa de indicadores do topo ----------
function spark(vals, hi, col) {
  const pts = vals.map((v, i) => v != null ? [i, v] : null).filter(Boolean); if (pts.length < 2) return '';
  const mx = Math.max(...pts.map(p => p[1])), mn = Math.min(...pts.map(p => p[1])), W = 130, H = 38;
  const P = ([i, v]) => [4 + i / 11 * (W - 8), H - 5 - (v - mn) / ((mx - mn) || 1) * (H - 12)];
  const xy = pts.map(P), top = pts.find(p => p[1] === mx);
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><path d="${smooth(xy)}" fill="none" stroke="${col || '#9fe3d0'}" stroke-width="2" stroke-linecap="round"/>${hi ? `<circle cx="${P(top)[0]}" cy="${P(top)[1]}" r="3.5" fill="${col || '#fff'}"/>` : ''}</svg>`;
}
function kstrip(C) {
  const y = yoy(C), series = C.tot.slice(1);
  const item = (lab, val, unit, sub, sp, dec = 0) => `<div class="ki"><div class="kl">${lab}</div><div class="kv"><span data-cu="${val}" data-dec="${dec}">0</span><small>${unit}</small></div><div class="ks">${sub}</div><div class="ksp">${sp}</div></div>`;
  return `<div class="kstrip">
    ${item('Consumo total', C.total, 'm³', `${C.months.length} meses com lançamento`, spark(series))}
    ${item('Média mensal', C.media, 'm³', `entre ${C.units.length} unidades`, spark(series))}
    ${item('Pico mensal', C.pico?.v || 0, 'm³', C.pico ? 'em ' + MESES[C.pico.m - 1] : '—', spark(series, true))}
    <div class="ki"><div class="kl">Vs. ${S.ano - 1}</div><div class="kv ${y ? (y.pct > 0 ? 'bad' : 'good') : ''}">${y ? (y.pct > 0 ? '+' : '−') + nf(Math.abs(y.pct), 1) : '—'}<small>%</small></div><div class="ks">${y ? 'unidades/meses comparáveis' : 'sem ano anterior'}</div></div>
    ${(() => { const f = forecast(C); return item('Projeção anual', f.total, 'm³', f.basis, ''); })()}
  </div>`;
}

// ---------- previsão sazonal ----------
function forecast(C) {
  const T = ymTot(), prev = T[S.ano - 1], cur = T[S.ano] || [], y = yoy(C);
  if (!prev || !y) return { total: C.media * 12, proj: {}, ratio: null, basis: 'linear (média mensal × 12)' };
  const ratio = y.cur / y.base, proj = {};
  for (let m = S.de; m <= S.ate; m++) if (cur[m] == null && prev[m] != null) proj[m] = prev[m] * ratio;
  let base = 0; for (let m = S.de; m <= S.ate; m++) base += prev[m] || 0;
  return { total: base * ratio, proj, ratio, basis: `sazonal: ${S.ano - 1} ${ratio >= 1 ? '+' : '−'} ${nf(Math.abs(ratio - 1) * 100, 1)}%` };
}

// ---------- motor de análise ----------
const med = a => { const s = [...a].sort((x, y) => x - y), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
function seriesByUnit() {
  const o = {};
  S.data.forEach(r => { if (S.units.has(r.unidade)) (o[r.unidade] ||= []).push({ t: r.ano * 12 + r.mes - 1, ano: r.ano, mes: r.mes, v: r.consumo }); });
  Object.values(o).forEach(a => a.sort((x, y) => x.t - y.t));
  return o;
}
const lbl = r => `${MES3[r.mes - 1]}/${r.ano}`;
function engine(C, meta) {
  const out = [], add = (sev, title, text, action) => out.push({ sev, title, text, action });
  const SU = seriesByUnit(), inR = r => r.ano === S.ano && r.mes >= S.de && r.mes <= S.ate;

  // 1) anomalias estatísticas robustas (mediana + MAD sobre todo o histórico da unidade)
  const up = [], dn = [];
  for (const [u, arr] of Object.entries(SU)) arr.filter(inR).forEach(r => {
    const hist = arr.filter(x => x.t !== r.t).map(x => x.v); if (hist.length < 8) return;
    const m = med(hist), mad = med(hist.map(x => Math.abs(x - m)));
    const sp = mad > 0 ? mad / 0.6745 : hist.reduce((a, x) => a + Math.abs(x - m), 0) / hist.length * 1.253; if (!sp) return;
    const z = (r.v - m) / sp;
    if (z > 3.5 && r.v > m * 1.5 && r.v - m >= 15) up.push({ u, r, m, ex: r.v - m });
    else if (z < -3.5 && m >= 40 && r.v < m * .35) dn.push({ u, r, m, ex: m - r.v });
  });
  up.sort((a, b) => b.ex - a.ex).slice(0, 4).forEach(a => add(a.r.v > a.m * 3 && a.ex > 100 ? 'crit' : 'warn', `Pico atípico em ${a.u}`,
    `${lbl(a.r)}: <b>${nf(a.r.v)} m³</b>, ${nf(a.r.v / a.m, 1)}× a mediana histórica da unidade (${nf(a.m)} m³). Excesso de ${nf(a.ex)} m³.`, 'Verificar vazamento, obra, enchimento de reservatório ou erro de digitação na leitura.'));
  dn.sort((a, b) => b.ex - a.ex).slice(0, 2).forEach(a => add('warn', `Queda abrupta em ${a.u}`,
    `${lbl(a.r)}: <b>${nf(a.r.v)} m³</b> contra mediana de ${nf(a.m)} m³ (${nf((1 - a.r.v / a.m) * 100, 0)}% abaixo).`, 'Confirmar se houve falha do hidrômetro, leitura não realizada ou mudança de ocupação.'));

  // 2) leituras repetidas (indício de valor estimado)
  const rep = [];
  for (const [u, arr] of Object.entries(SU)) {
    const m = med(arr.map(x => x.v)); let i = 0;
    while (i < arr.length) {
      let j = i; while (j + 1 < arr.length && arr[j + 1].t === arr[j].t + 1 && arr[j + 1].v === arr[i].v) j++;
      const len = j - i + 1, run = arr.slice(i, j + 1);
      if (run.some(inR) && arr[i].v > 0 && (len >= 4 || (len >= 2 && arr[i].v > m * 5))) rep.push({ u, v: arr[i].v, len, a: arr[i], b: arr[j] });
      i = j + 1;
    }
  }
  rep.sort((a, b) => b.len - a.len).slice(0, 4).forEach(r => add(r.len >= 4 ? 'warn' : 'crit', `Valor repetido em ${r.u}`,
    `<b>${nf(r.v)} m³</b> idênticos por <b>${r.len} meses seguidos</b> (${lbl(r.a)} a ${lbl(r.b)}). Padrão típico de estimativa/rateio, não de leitura real.`, 'Conferir o hidrômetro e substituir por leitura medida.'));

  // 3) mudança de patamar
  const shifts = [];
  for (const [u, arr] of Object.entries(SU)) {
    const a = arr.filter(x => x.t <= S.ano * 12 + S.ate - 1); if (a.length < 9 || !inR(a.at(-1))) continue;
    const last = a.slice(-3), before = a.slice(-9, -3), l = last.reduce((s, x) => s + x.v, 0) / 3, b = before.reduce((s, x) => s + x.v, 0) / before.length;
    if (b > 0 && Math.abs(l / b - 1) > .5 && Math.abs(l - b) >= 15 && !rep.some(r => r.u === u)) shifts.push({ u, l, b, pct: (l / b - 1) * 100 });
  }
  shifts.sort((x, y) => Math.abs(y.l - y.b) - Math.abs(x.l - x.b)).slice(0, 3).forEach(s => add('warn', `Mudança de patamar em ${s.u}`,
    `Média dos últimos 3 meses: <b>${nf(s.l)} m³</b> vs ${nf(s.b)} m³ nos 6 anteriores (<b>${s.pct > 0 ? '+' : ''}${nf(s.pct, 0)}%</b>).`, s.pct > 0 ? 'Investigar aumento sustentado (vazamento oculto, mudança de uso).' : 'Confirmar se a redução é real (economia) ou falha de medição.'));

  // 4) completude dos dados
  const lastM = C.months.length ? C.months.at(-1) : S.ate, first = C.months[0] || S.de;
  const exp = C.units.length * (lastM - first + 1), got = C.rows.filter(r => r.mes >= first && r.mes <= lastM).length;
  if (exp) {
    const pct = got / exp * 100, miss = C.units.map(u => [u, (lastM - first + 1) - C.byUM[u].slice(first, lastM + 1).filter(v => v != null).length]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]);
    add(pct < 80 ? 'warn' : pct < 95 ? 'info' : 'ok', `Completude dos dados: ${nf(pct, 0)}%`,
      `${got} de ${exp} lançamentos esperados (${MES3[first - 1]}–${MES3[lastM - 1]}).${miss.length ? ' Mais lacunas: ' + miss.slice(0, 4).map(x => `${esc(x[0])} (${x[1]})`).join(', ') + '.' : ''}`,
      pct < 95 ? 'Cobrar o lançamento das unidades com lacunas — comparações e totais ficam subestimados.' : 'Base consistente para análise.');
  }

  // 5) concentração (Pareto)
  const srt = Object.entries(C.uTot).sort((a, b) => b[1] - a[1]); let acc = 0, k = 0; for (const [, v] of srt) { acc += v; k++; if (acc / C.total >= .8) break; }
  if (srt.length > 3) add('info', 'Concentração do consumo', `<b>${k} de ${srt.length}</b> unidades (${srt.slice(0, k).map(x => esc(x[0])).join(', ')}) respondem por 80% do consumo.`, 'Priorizar ações de eficiência e auditoria nessas unidades — maior retorno por esforço.');

  // 6) tendência (regressão) com meses de boa cobertura
  const maxCov = Math.max(...C.cov), good = C.months.filter(m => C.cov[m] >= maxCov * .75);
  if (good.length >= 6) {
    const n = good.length, xs = good.map((_, i) => i), ys = good.map(m => C.tot[m]), mx = xs.reduce((a, b) => a + b) / n, my = ys.reduce((a, b) => a + b) / n;
    const sxy = xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0), sxx = xs.reduce((a, x) => a + (x - mx) ** 2, 0), sl = sxy / sxx, r2 = sxx && ys.some(y => y !== my) ? sxy * sxy / (sxx * ys.reduce((a, y) => a + (y - my) ** 2, 0)) : 0;
    add('info', `Tendência ${sl < 0 ? 'de queda' : 'de alta'} ${r2 > .5 ? 'consistente' : 'fraca'}`, `Regressão linear nos meses com boa cobertura: <b>${sl > 0 ? '+' : ''}${nf(sl, 1)} m³/mês</b> (R² = ${nf(r2, 2)}).`, r2 > .5 ? 'Tendência estatisticamente relevante — vale registrar a causa.' : 'Oscilação sem direção clara; acompanhar os próximos meses.');
  }

  // 7) sazonalidade recorrente
  const T = ymTot(), peaks = Object.entries(T).filter(([, t]) => monthsOf(t).length >= 10).map(([y, t]) => t.reduce((b, v, m) => m && v > (t[b] || 0) ? m : b, 1));
  if (peaks.length >= 2) { const cnt = {}; peaks.forEach(m => cnt[m] = (cnt[m] || 0) + 1); const [pm, pc] = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0]; if (pc >= 2) add('info', 'Sazonalidade recorrente', `<b>${MESES[pm - 1]}</b> foi o mês de maior consumo em ${pc} dos ${peaks.length} anos completos.`, 'Antecipar campanhas de uso consciente e inspeções antes desse mês.'); }

  // 8) previsão e meta
  const f = forecast(C);
  if (f.ratio != null) add(meta && f.total > meta ? 'warn' : 'info', `Projeção para ${S.ano}: ${nf(f.total)} m³`, `Estimativa ${f.basis}${meta ? ` — ${f.total > meta ? `<b>${nf(f.total / meta * 100 - 100, 0)}% acima</b> da meta (${nf(meta)} m³)` : `dentro da meta (${nf(f.total / meta * 100, 0)}%)`}` : ''}.`, meta ? 'Ajustar o plano de redução se a projeção ultrapassar a meta.' : 'Defina uma meta anual para acompanhar o desvio.');
  const rank = { crit: 0, warn: 1, info: 2, ok: 3 }; return out.sort((a, b) => rank[a.sev] - rank[b.sev]);
}
function renderInsights(items) {
  const tag = { crit: 'Crítico', warn: 'Atenção', info: 'Informação', ok: 'OK' }, n = c => items.filter(i => i.sev === c).length;
  return `<div class="isum"><span class="ib crit">${n('crit')} críticos</span><span class="ib warn">${n('warn')} atenção</span><span class="ib info">${n('info') + n('ok')} informativos</span></div>
  <div class="ins big">${items.map(i => `<div class="i ${i.sev}"><div class="it"><span class="ib ${i.sev}">${tag[i.sev]}</span><b>${i.title}</b></div><div>${i.text}</div><div class="ia">${i.action}</div></div>`).join('')}</div>
  <details class="how"><summary>Como funciona — sem IA, sem internet</summary>
    <ul><li><b>Pico atípico:</b> mês acima de 3,5 desvios robustos (mediana e MAD do histórico da própria unidade), pelo menos 1,5× a mediana e 15 m³ de excesso. Crítico se passar de 3× e 100 m³.</li>
    <li><b>Queda abrupta:</b> mesmo desvio para baixo, abaixo de 35% da mediana (unidades com mediana de 40 m³ ou mais).</li>
    <li><b>Valor repetido:</b> o mesmo valor por 4 meses seguidos (ou 2, se for 5× a mediana) indica estimativa, não leitura.</li>
    <li><b>Mudança de patamar:</b> média dos últimos 3 meses contra os 6 anteriores, variação acima de 50%.</li>
    <li><b>Completude:</b> lançamentos existentes ÷ esperados (unidades × meses).</li>
    <li><b>Concentração:</b> quantas unidades somam 80% do consumo (Pareto).</li>
    <li><b>Tendência:</b> regressão linear, com R², só nos meses de boa cobertura.</li>
    <li><b>Projeção:</b> ano anterior × variação medida em unidades/meses comparáveis.</li></ul>
    <p>Tudo é cálculo determinístico em JavaScript no próprio navegador: os mesmos dados dão sempre a mesma conclusão, e nada é enviado a serviços externos.</p></details>`;
}

// ---------- interações: área de toque, ampliar, tela cheia ----------
function enhance() {
  // colunas de hover: o tooltip aparece em qualquer ponto da coluna do mês, não só na bolinha
  $$('svg.ch[data-cols]').forEach(svg => {
    const cols = new Map();
    svg.querySelectorAll('circle.dot[data-tip]').forEach(d => { const k = (+d.getAttribute('cx')).toFixed(1); (cols.get(k) || cols.set(k, []).get(k)).push(d.dataset.tip); });
    const xs = [...cols.keys()].map(Number).sort((p, q) => p - q);
    if (xs.length < 2 || [...cols.values()].some(t => new Set(t).size > 3)) return;   // muitas séries na mesma coluna: mantém só as bolinhas
    const vb = svg.viewBox.baseVal, H = vb && vb.height ? vb.height : svg.clientHeight, NS = 'http://www.w3.org/2000/svg';
    xs.forEach((x, i) => {
      const l = i ? (xs[i - 1] + x) / 2 : x - (xs[1] - x) / 2, r = i < xs.length - 1 ? (x + xs[i + 1]) / 2 : x + (x - xs[i - 1]) / 2;
      const rc = document.createElementNS(NS, 'rect');
      rc.setAttribute('x', l); rc.setAttribute('y', 0); rc.setAttribute('width', r - l); rc.setAttribute('height', H); rc.setAttribute('fill', 'transparent');
      rc.setAttribute('data-tip', [...new Set(cols.get(x.toFixed(1)))].join('<div style="margin-top:7px"></div>')); rc.style.cursor = 'pointer'; svg.appendChild(rc);
    });
  });
  $$('svg.ch circle.dot[data-tip]').forEach(c => { const h = c.cloneNode(false); h.removeAttribute('class'); h.setAttribute('r', 15); h.setAttribute('fill', 'transparent'); h.setAttribute('stroke', 'none'); h.style.cursor = 'pointer'; c.style.pointerEvents = 'none'; c.after(h); });
  $$('.card').forEach(card => {
    if (card.querySelector('.xbtn') || card.classList.contains('tank') || card.classList.contains('kpi') || card.classList.contains('filters') || !card.querySelector('svg.ch, .hm, .rk, table.t, .ins')) return;
    const b = document.createElement('button'); b.className = 'xbtn noprint'; b.title = 'Ampliar'; b.innerHTML = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M9 2h5v5M7 14H2V9M14 2L9.5 6.5M2 14l4.5-4.5"/></svg>';
    b.onclick = () => openZoom(card); card.appendChild(b);
  });
}
function openZoom(card) {
  const z = document.createElement('div'); z.id = 'zoom';
  const cl = card.cloneNode(true); cl.querySelectorAll('.xbtn,.seg,.metaform').forEach(e => e.remove()); cl.classList.add('zcard'); cl.style.animation = 'none'; cl.style.opacity = 1; cl.style.transform = 'none';
  z.innerHTML = '<button class="zclose" aria-label="Fechar">×</button>'; z.appendChild(cl); document.body.appendChild(z);
  const close = () => { z.remove(); document.removeEventListener('keydown', esc2); };
  const esc2 = e => { if (e.key === 'Escape') close(); };
  z.onclick = e => { if (e.target === z || e.target.classList.contains('zclose')) close(); }; document.addEventListener('keydown', esc2);
}
function toggleFS() { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.(); }
document.addEventListener('fullscreenchange', () => document.body.classList.toggle('fs', !!document.fullscreenElement));


// ---------- capa (primeira tela) ----------
function coverChart(C) {
  const W = 860, H = 400, L = 46, R = 18, T0 = 28, B = 36, T = ymTot(), prev = T[S.ano - 1], fc = forecast(C);
  const pm = Object.keys(fc.proj).map(Number).sort((a, b) => a - b);
  const all = [...C.months.map(m => C.tot[m]), ...pm.map(m => fc.proj[m]), ...(prev ? prev.slice(1).filter(v => v != null) : [])];
  const ymax = niceMax(Math.max(...all, 1) * 1.08);
  const X = m => L + (W - L - R) * (m - 1) / 11, Y = v => T0 + (H - T0 - B) * (1 - v / ymax);
  let g = ''; for (let i = 0; i <= 4; i++) { const v = ymax * i / 4; g += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#fff" stroke-opacity=".12"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end">${nf(v)}</text>`; }
  MES3.forEach((m, i) => g += `<text x="${X(i + 1)}" y="${H - 12}" text-anchor="middle">${m}</text>`);
  const ms = C.months, pts = ms.map(m => [X(m), Y(C.tot[m])]);
  let body = '';
  if (prev) { const pp = []; for (let m = 1; m <= 12; m++) if (prev[m] != null) pp.push([X(m), Y(prev[m])]); if (pp.length > 1) body += `<path d="${smooth(pp)}" fill="none" stroke="#9fe3d0" stroke-width="2" stroke-dasharray="2 7" stroke-linecap="round" opacity=".85"/>`; }
  if (pts.length > 1) {
    const d = smooth(pts);
    body += `<defs><linearGradient id="cvg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".42"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
    <path d="${d} L${pts.at(-1)[0]} ${Y(0)} L${pts[0][0]} ${Y(0)}Z" fill="url(#cvg)"/>
    <path d="${d}" class="cvline" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" pathLength="1"/>`;
  }
  if (pm.length && ms.length) { const lm = ms.at(-1); body += `<path d="${smooth([[X(lm), Y(C.tot[lm])], ...pm.map(m => [X(m), Y(fc.proj[m])])])}" fill="none" stroke="#ffd27a" stroke-width="2.6" stroke-dasharray="3 7" stroke-linecap="round"/>`; }
  body += pts.map((p, i) => `<circle class="dot" cx="${p[0]}" cy="${p[1]}" r="5" fill="#0b5a7a" stroke="#fff" stroke-width="2.5" data-tip="<b>${nf(C.tot[ms[i]])} m³</b><br>${MESES[ms[i] - 1]} ${S.ano}${prev && prev[ms[i]] != null ? '<br>' + (S.ano - 1) + ': ' + nf(prev[ms[i]]) + ' m³' : ''}"/>`).join('');
  body += pm.map(m => `<circle class="dot" cx="${X(m)}" cy="${Y(fc.proj[m])}" r="5" fill="#0b5a7a" stroke="#ffd27a" stroke-width="2.5" data-tip="<b>${nf(fc.proj[m])} m³ (projeção)</b><br>${MESES[m - 1]} ${S.ano}"/>`).join('');
  return `<svg class="ch cvsvg" viewBox="0 0 ${W} ${H}">${g}${body}</svg>`;
}
function coverBody(C, meta) {
  const y = yoy(C), f = forecast(C);
  const chip = (l, v, u, dec = 0) => `<div class="cs"><span>${l}</span><b><i data-cu="${v}" data-dec="${dec}">0</i> ${u}</b></div>`;
  return `<div class="cv-grid">
    <div class="cv-l">
      <div class="cv-lab">Consumo de água em ${S.ano}</div>
      <div class="cv-num"><span data-cu="${C.total}" data-dec="0">0</span><small>m³</small></div>
      <div class="cv-sub">${MESES[C.months[0] - 1]} a ${MESES[C.months.at(-1) - 1]} · ${C.units.length} unidades</div>
      ${y ? `<div class="cv-delta ${y.pct > 0 ? 'up' : 'dn'}"><b>${y.pct > 0 ? '▲' : '▼'} ${nf(Math.abs(y.pct), 1)}%</b> vs ${S.ano - 1}</div>` : ''}
      <div class="cv-stats">${chip('Média mensal', C.media, 'm³')}${chip('Pico', C.pico?.v || 0, 'm³')}${chip('Projeção anual', f.total, 'm³')}</div>
    </div>
    <div class="cv-r"><div class="cv-legend"><span><i style="background:#fff"></i>${S.ano}</span>${Object.keys(f.proj).length ? '<span><i style="background:#ffd27a"></i>projeção</span>' : ''}<span><i style="background:#9fe3d0"></i>${S.ano - 1}</span></div>${coverChart(C)}</div>
  </div><div class="cv-hint noprint">role para explorar ↓</div>`;
}


// ---------- cartões de indicadores (tema claro) ----------
function kcards(C, meta) {
  const y = yoy(C), f = forecast(C), series = C.tot.slice(1), A = '#0b6e99';
  const card = (lab, val, sub, extra = '', unit = 'm³') => `<div class="kc"><div class="kcl">${lab}</div><div class="kcv"><span data-cu="${val}" data-dec="0">0</span><small>${unit}</small></div><div class="kcs">${sub}</div>${extra}</div>`;
  const pct = meta ? f.total / meta * 100 : null;
  return `<div class="kcards reveal">
    ${card('Consumo total', C.total, `${MESES[C.months[0] - 1]} a ${MESES[C.months.at(-1) - 1]} · ${C.units.length} unidades`, `${spark(series, false, A).replace("<svg","<svg class=\"kcsp\"")}`)}
    ${card('Média mensal', C.media, C.pico ? `pico de ${nf(C.pico.v)} m³ em ${MESES[C.pico.m - 1]}` : '', `${spark(series, true, A).replace("<svg","<svg class=\"kcsp\"")}`)}
    <div class="kc"><div class="kcl">Vs. ${S.ano - 1}</div>${y ? `<div class="kcv ${y.pct > 0 ? 'bad' : 'good'}">${y.pct > 0 ? '▲' : '▼'} ${nf(Math.abs(y.pct), 1)}<small>%</small></div><div class="kcs">${y.pct > 0 ? 'aumento' : 'redução'} em unidades/meses comparáveis</div>` : `<div class="kcv">—</div><div class="kcs">sem ano anterior</div>`}</div>
    ${card('Projeção anual', f.total, f.basis, meta ? `<div class="kbar"><i style="width:${Math.min(100, pct)}%;background:${pct > 100 ? '#c0392b' : '#0f8a6d'}"></i></div><div class="kcs">${nf(pct, 0)}% da meta de ${nf(meta)} m³</div>` : '')}
  </div>`;
}
