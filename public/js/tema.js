// Páginas Energia, Papel e Sustentabilidade (reciclagem): indicadores, histórico e lançamentos
const CFG = {
  energia: { tema: 'energia', titulo: 'Consumo de energia elétrica', sub: 'Energia em kWh pelas unidades do SGB', un: 'kWh', valor: true, cor: '#d97706',
    nota: 'Desde a Portaria MPOG nº 23/2015 a administração pública federal adota boas práticas de uso racional de água e energia elétrica. Os lançamentos por unidade disponíveis neste painel começam em 2023.' },
  papel: { tema: 'impressoes', titulo: 'Papel e impressões', sub: 'Quantidade de páginas impressas por unidade', un: 'páginas', cor: '#7c3aed', serie: 'impressoes',
    nota: 'O monitoramento por unidade começou em 2023, com o contrato das ilhas de impressão. Segundo o painel do SGB, esse contrato está suspenso, por isso não há lançamentos recentes.' },
  sustentabilidade: { tema: 'reciclagem', titulo: 'Sustentabilidade e reciclagem', sub: 'Materiais destinados à reciclagem, em kg, e visão geral dos temas', un: 'kg', tipo: true, cor: '#0f8a6d', serie: 'reciclagem',
    nota: 'As ações de coleta seletiva contam com a parceria da cooperativa COOMUB. Algumas unidades ainda estão implementando a pesagem dos materiais, então o total pode estar abaixo do realmente reciclado.' },
}[document.body.dataset.pg];
const S = { d: [], ano: null, un: '', aba: 'painel', geral: null, valor: null, ed: false };
const soma = a => a.reduce((t, r) => t + r.quantidade, 0);
const anos = () => [...new Set(S.d.map(r => r.ano))].sort((a, b) => b - a);
const porChave = (a, k) => a.reduce((o, r) => ((o[r[k]] = (o[r[k]] || 0) + r.quantidade), o), {});
const api = () => API.j('/api/temas?tema=' + CFG.tema);

(async function () {
  shell('/' + document.body.dataset.pg);
  const [d, s, valor] = await Promise.all([api(), SESSAO, API.j('/api/valor')]);
  S.d = d; S.valor = valor; const t = document.body.dataset.pg; S.pc = pode(s, t, 'c'); S.pe = pode(s, t, 'e'); S.px = pode(s, t, 'x'); S.ed = S.pe || S.px; S.ano = anos()[0];
  if (CFG.tipo) {
    const [agua, en, im] = await Promise.all([API.list(), API.j('/api/temas?tema=energia'), API.j('/api/temas?tema=impressoes')]);
    S.geral = [['Água', 'm³', agua.map(r => ({ ...r, quantidade: r.consumo })), '/'], ['Energia', 'kWh', en, '/energia'], ['Papel', 'páginas', im, '/papel'], ['Reciclagem', 'kg', d, '/sustentabilidade']];
  }
  render();
})();

function render() {
  const lista = anos();
  $('#app').innerHTML = `
  <section class="phead"><div><h1>${CFG.titulo}</h1><p>${CFG.sub}</p></div>
    <div class="flt noprint">
      <select id="fAno">${lista.map(a => `<option ${a === S.ano ? 'selected' : ''}>${a}</option>`).join('')}</select>
      <select id="fUn"><option value="">Todas as unidades</option>${[...new Set(S.d.map(r => r.unidade))].sort().map(u => `<option ${u === S.un ? 'selected' : ''}>${esc(u)}</option>`).join('')}</select>
      <button class="btn ghost sm" id="csv">Baixar CSV</button><button class="btn ghost sm" onclick="print()">PDF</button>
    </div></section>
  <div class="tabs2 noprint">${[['painel', 'Painel'], ['historico', 'Histórico'], ['lanc', 'Lançamentos']].map(([k, n]) => `<button data-a="${k}" class="${S.aba === k ? 'on' : ''}">${n}</button>`).join('')}</div>
  <div id="corpo">${{ painel, historico, lanc }[S.aba]()}</div>`;
  $('#fAno').onchange = e => { S.ano = +e.target.value; render(); };
  $('#fUn').onchange = e => { S.un = e.target.value; render(); };
  $$('[data-a]').forEach(b => b.onclick = () => { S.aba = b.dataset.a; render(); });
  $('#csv').onclick = baixar;
  if ($('#novo')) $('#novo').onclick = () => editar();
  $$('[data-ed]').forEach(b => b.onclick = () => editar(S.d.find(r => r.id === b.dataset.ed)));
  $$('[data-del]').forEach(b => b.onclick = async () => {
    if (!confirm('Excluir este lançamento?')) return;
    await API.j('/api/temas?id=' + encodeURIComponent(b.dataset.del), { method: 'DELETE' });
    toast('Lançamento excluído'); S.d = await api(); render();
  });
}
const filtro = a => S.d.filter(r => r.ano === a && (!S.un || r.unidade === S.un));

function painel() {
  const atual = filtro(S.ano), total = soma(atual), meses = porChave(atual, 'mes'), units = porChave(atual, 'unidade');
  const nm = Object.keys(meses).length, rank = Object.entries(units).sort((a, b) => b[1] - a[1]);
  const pico = Object.entries(meses).sort((a, b) => b[1] - a[1])[0];
  // compara só as mesmas unidades nos mesmos meses, para não comparar ano incompleto com ano fechado
  const par = r => [r.unidade, r.mes, r.tipo].join('|'), antes = filtro(S.ano - 1), tinha = new Set(antes.map(par)), tem = new Set(atual.map(par));
  const ant = soma(antes.filter(r => tem.has(par(r)))), agora = soma(atual.filter(r => tinha.has(par(r)))), pct = ant ? (agora - ant) / ant * 100 : null;
  const valor = atual.reduce((t, r) => t + (r.valor || 0), 0);
  const kpi = (t, v, s, c) => `<div class="card" style="--kc:${c || CFG.cor}"><span>${t}</span><b>${v}</b><em>${s}</em></div>`;
  const comp = anos().filter(a => a <= S.ano).slice(0, 3).reverse();
  return `${S.geral ? geral() : ''}
  <div class="kg">
    ${kpi('Total em ' + S.ano, nf(total) + `<small>${CFG.un}</small>`, nm + (nm === 1 ? ' mês com lançamento' : ' meses com lançamento'))}
    ${kpi('Média mensal', nf(nm ? total / nm : 0) + `<small>${CFG.un}</small>`, pico ? `pico em ${MESES[pico[0] - 1]}` : 'sem dados')}
    ${kpi('Frente a ' + (S.ano - 1), pct == null ? '—' : (pct > 0 ? '+' : '') + nf(pct, 1) + '%', 'mesmas unidades e meses')}
    ${CFG.valor ? kpi('Valor das faturas', 'R$ ' + nf(valor), 'quando informado no lançamento') : kpi('Unidades com dados', nf(rank.length), rank[0] ? 'maior: ' + esc(rank[0][0]) : '')}
  </div>
  <div class="two">
    <div class="card"><h3>Mês a mês</h3><div class="sub">Comparação entre os anos, em ${CFG.un}</div>${barras(comp)}</div>
    <div class="card"><h3>Por unidade · ${S.ano}</h3>${horizontais(rank)}</div>
  </div>
  ${CFG.tipo ? `<div class="card mt"><h3>Por tipo de material · ${S.ano}</h3>${horizontais(Object.entries(porChave(atual, 'tipo')).sort((a, b) => b[1] - a[1]), 'minmax(160px,300px)')}</div>` : ''}
  <div class="card mt"><h3>Unidade × mês · ${S.ano}</h3><div class="scroll"><table class="t"><thead><tr><th>Unidade</th>${MES3.map(m => `<th class="n">${m}</th>`).join('')}<th class="n">Total</th></tr></thead><tbody>
    ${rank.map(([u, t]) => { const m = porChave(atual.filter(r => r.unidade === u), 'mes'); return `<tr><td><b>${esc(u)}</b></td>${MESES.map((_, i) => `<td class="n">${m[i + 1] == null ? '' : nf(m[i + 1])}</td>`).join('')}<td class="n"><b>${nf(t)}</b></td></tr>`; }).join('')}
  </tbody></table></div></div>`;
}
function geral() {
  return `<div class="kg">${S.geral.map(([n, un, dados, href]) => { const a = Math.max(...dados.map(r => r.ano).filter(x => x <= S.ano)); const t = soma(dados.filter(r => r.ano === a && (!S.un || r.unidade === S.un)));
    return `<a class="card" href="${href}"><span>${n}${isFinite(a) ? ' · ' + a : ''}</span><b>${nf(t)}<small>${un}</small></b><em>visão geral dos temas</em></a>`; }).join('')}</div>`;
}
function barras(comp) {
  const W = 760, H = 270, L = 56, B = 24, T = 10, cores = ['#c5d4df', '#7fa9c2', CFG.cor].slice(-comp.length);
  const v = comp.map(a => porChave(filtro(a), 'mes')), max = Math.max(1, ...v.flatMap(o => Object.values(o)));
  const gw = (W - L) / 12, bw = (gw - 8) / comp.length, y = q => T + (H - T - B) * (1 - q / max);
  let s = [0, .25, .5, .75, 1].map(f => `<line x1="${L}" x2="${W}" y1="${y(max * f)}" y2="${y(max * f)}" stroke="#e6edf2"/><text x="${L - 6}" y="${y(max * f) + 4}" text-anchor="end">${nf(max * f)}</text>`).join('');
  for (let m = 1; m <= 12; m++) {
    v.forEach((o, i) => { if (o[m] != null) s += `<rect class="bar" x="${L + (m - 1) * gw + 4 + i * bw}" y="${y(o[m])}" width="${bw - 1}" height="${H - B - y(o[m])}" rx="2" fill="${cores[i]}" data-tip="${MESES[m - 1]} de ${comp[i]}<br><b>${nf(o[m])}</b> ${CFG.un}"/>`; });
    s += `<text x="${L + (m - .5) * gw}" y="${H - 6}" text-anchor="middle">${MES3[m - 1]}</text>`;
  }
  return `<svg class="ch" viewBox="0 0 ${W} ${H}">${s}</svg><div class="leg">${comp.map((a, i) => `<span><i style="background:${cores[i]}"></i>${a}</span>`).join('')}</div>`;
}
function horizontais(pares, col) {
  const max = Math.max(1, ...pares.map(p => p[1]));
  return pares.length ? pares.slice(0, 12).map(([n, v]) => `<div class="hbar" ${col ? `style="grid-template-columns:${col} 1fr 90px"` : ''}><b title="${esc(n)}">${esc(n)}</b><i><i style="width:${v / max * 100}%;background:${CFG.cor}"></i></i><span>${nf(v)}</span></div>`).join('') : '<p class="sub">Sem lançamentos neste filtro.</p>';
}

// descritivo dos dados históricos, escrito a partir dos próprios lançamentos
function historico() {
  const base = S.d.filter(r => !S.un || r.unidade === S.un), lista = anos().slice().reverse();
  const linhas = lista.map(a => { const r = base.filter(x => x.ano === a), u = Object.entries(porChave(r, 'unidade')).sort((x, y) => y[1] - x[1]);
    return { a, t: soma(r), meses: new Set(r.map(x => x.mes)).size, n: u.length, maior: u[0] }; }).filter(l => l.n);
  if (!linhas.length) return '<div class="card mt empty">Sem lançamentos para esta unidade.</div>';
  const cheios = linhas.filter(l => l.meses === 12), maiorAno = [...linhas].sort((a, b) => b.t - a.t)[0];
  const frase = l => `<b>${l.a}</b>: ${nf(l.t)} ${CFG.un} em ${l.meses} ${l.meses === 1 ? 'mês' : 'meses'}, com ${l.n} ${l.n === 1 ? 'unidade' : 'unidades'}; a maior foi ${esc(l.maior[0])} (${nf(l.maior[1] / l.t * 100)}% do total).`;
  let comp = '';
  if (cheios.length >= 2) { const [p, u] = [cheios[0], cheios.at(-1)], d = (u.t - p.t) / p.t * 100; comp = ` Entre os anos com os 12 meses lançados, ${u.a} ficou ${nf(Math.abs(d), 1)}% ${d < 0 ? 'abaixo' : 'acima'} de ${p.a}.`; }
  const serie = CFG.serie && S.valor.serie.filter(x => x[CFG.serie] != null);
  return `<div class="card mt hist"><h3>Sobre os dados históricos${S.un ? ' · ' + esc(S.un) : ''}</h3>
    <p>Há lançamentos de ${linhas[0].a} a ${linhas.at(-1).a}. O maior volume foi em ${maiorAno.a}, com ${nf(maiorAno.t)} ${CFG.un}.${comp} Anos com menos de 12 meses são parciais e não devem ser comparados pelo total.</p>
    <p>${CFG.nota}</p>${linhas.map(l => `<p>${frase(l)}</p>`).join('')}</div>
  ${serie ? `<div class="card mt"><h3>Série do Escritório do Rio de Janeiro (ERJ) · ${serie[0].ano} a ${serie.at(-1).ano}</h3><div class="sub">Fonte: ${esc(S.valor.fonte)}</div>
    <div class="scroll"><table class="t"><thead><tr><th>Ano</th><th class="n">Efetivo</th><th class="n">${CFG.un}</th><th class="n">Por colaborador</th></tr></thead><tbody>
    ${serie.map(x => `<tr><td>${x.ano}</td><td class="n">${nf(x.efetivo)}</td><td class="n">${nf(x[CFG.serie])}</td><td class="n">${nf(x[CFG.serie] / x.efetivo, 1)}</td></tr>`).join('')}</tbody></table></div></div>` : ''}`;
}

function lanc() {
  const r = filtro(S.ano).sort((a, b) => b.mes - a.mes || a.unidade.localeCompare(b.unidade));
  return `<div class="card mt"><div class="phead" style="margin:0 0 10px"><div><h3>Lançamentos de ${S.ano}</h3><p>${r.length} registros</p></div>${S.pc ? '<button class="btn" id="novo">+ Novo lançamento</button>' : ''}</div>
  <div class="scroll"><table class="t"><thead><tr><th>Mês</th><th>Unidade</th>${CFG.tipo ? '<th>Material</th>' : ''}<th class="n">${CFG.un}</th>${CFG.valor ? '<th class="n">Valor (R$)</th>' : ''}${S.ed ? '<th></th>' : ''}</tr></thead><tbody>
  ${r.map(x => `<tr><td>${MESES[x.mes - 1]}</td><td><b>${esc(x.unidade)}</b></td>${CFG.tipo ? `<td>${esc(x.tipo)}</td>` : ''}<td class="n">${nf(x.quantidade, x.quantidade % 1 ? 2 : 0)}</td>${CFG.valor ? `<td class="n">${x.valor == null ? '' : nf(x.valor, 2)}</td>` : ''}${S.ed ? `<td class="n">${S.pe ? `<button class="rowbtn" data-ed="${esc(x.id)}">Editar</button>` : ''}${S.px ? `<button class="rowbtn" data-del="${esc(x.id)}">Excluir</button>` : ''}</td>` : ''}</tr>`).join('')}
  </tbody></table></div></div>`;
}

function editar(r) {
  const dlg = document.createElement('dialog'), tipos = [...new Set(S.d.map(x => x.tipo).filter(Boolean))].sort();
  const br = v => v == null ? '' : String(v).replace('.', ',');
  dlg.innerHTML = `<h2>${r ? 'Editar' : 'Novo'} lançamento</h2><form class="fg">
    <div><label>Ano</label><input name="ano" type="number" min="2015" max="2100" required value="${r?.ano ?? S.ano}"></div>
    <div><label>Mês</label><select name="mes">${MESES.map((m, i) => `<option value="${i + 1}" ${r?.mes === i + 1 ? 'selected' : ''}>${m}</option>`).join('')}</select></div>
    <div><label>Unidade</label><input name="unidade" required list="uns" value="${esc(r?.unidade ?? S.un)}"><datalist id="uns">${[...new Set(S.d.map(x => x.unidade))].sort().map(u => `<option>${esc(u)}</option>`).join('')}</datalist></div>
    <div><label>Quantidade (${CFG.un})</label><input name="quantidade" inputmode="decimal" required value="${br(r?.quantidade)}"></div>
    ${CFG.tipo ? `<div class="full"><label>Material</label><input name="tipo" required list="tps" value="${esc(r?.tipo ?? '')}"><datalist id="tps">${tipos.map(t => `<option>${esc(t)}</option>`).join('')}</datalist></div>` : ''}
    ${CFG.valor ? `<div class="full"><label>Valor da fatura em R$ (opcional)</label><input name="valor" inputmode="decimal" value="${br(r?.valor)}"></div>` : ''}
    <div class="full acts"><button type="button" class="btn ghost" data-x>Cancelar</button><button class="btn">Salvar</button></div></form>`;
  document.body.appendChild(dlg); dlg.showModal();
  dlg.onclose = () => dlg.remove(); $('[data-x]', dlg).onclick = () => dlg.close();
  $('form', dlg).onsubmit = async e => {
    e.preventDefault();
    const b = { ...Object.fromEntries(new FormData(e.target)), tema: CFG.tema, substitui: r?.id };
    await API.j('/api/temas', API.json('POST', b));
    dlg.close(); toast('Lançamento salvo'); S.d = await api(); S.ano = +b.ano; render();
  };
}
function baixar() {
  const linhas = ['ano;mes;unidade;tipo;quantidade;valor', ...filtro(S.ano).map(r => [r.ano, r.mes, r.unidade, (r.tipo || '').replace(/;/g, ' '), String(r.quantidade).replace('.', ','), r.valor == null ? '' : String(r.valor).replace('.', ',')].join(';'))];
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + linhas.join('\r\n')], { type: 'text/csv' }));
  a.download = `${CFG.tema}_${S.ano}.csv`; a.click(); URL.revokeObjectURL(a.href);
}
