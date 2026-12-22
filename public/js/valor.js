// Valor Social: Lucro Social hídrico e SROI, conforme o método descrito na dissertação
(async function () {
  shell('/valor-social');
  const V = await API.j('/api/valor'), T = V.tarifa;
  const m = V.marcos.map(x => ({ ...x, fatura: x.volume * T, sroi: (x.volume * T + x.social) / x.custo }));
  const tot = k => m.reduce((t, x) => t + x[k], 0);
  const sroi = (tot('fatura') + tot('social')) / tot('custo'), max = Math.max(...m.map(x => x.sroi));
  const R = v => 'R$ ' + nf(v, v % 1 ? 2 : 0);
  const kpi = (t, v, s, c) => `<div class="card" style="--kc:${c}"><span>${t}</span><b>${v}</b><em>${s}</em></div>`;
  $('#app').innerHTML = `
  <section class="phead"><div><h1>Valor social do uso racional da água</h1><p>Escritório do Rio de Janeiro (ERJ) · ${m[0].ano} a ${m.at(-1).ano} · tarifa de referência R$ ${nf(T, 2)}/m³</p></div>
    <div class="flt noprint"><span class="badge">ODS 6 · Água</span><span class="badge g">ODS 12 · Consumo responsável</span><span class="badge">ODS 16 · Transparência</span><button class="btn ghost sm" onclick="print()">PDF</button></div></section>
  <div class="kg five">
    ${kpi('Investido nas ações', R(tot('custo')), m.length + ' ações', '#5b6e7e')}
    ${kpi('Água poupada', nf(tot('volume')) + '<small>m³</small>', 'volume atribuído às ações', '#0b6e99')}
    ${kpi('Economia na fatura', R(tot('fatura')), 'volume × tarifa', '#0f8a6d')}
    ${kpi('Valor social', R(tot('social')), 'além da fatura', '#7c3aed')}
    ${kpi('SROI do período', nf(sroi, 2) + 'x', 'retorno para cada R$ 1 investido', '#d97706')}
  </div>
  <div class="two">
    <div class="card"><h3>Retorno de cada ação (SROI)</h3>${m.map(x => `<div class="hbar" style="grid-template-columns:minmax(140px,340px) 1fr 70px"><b title="${esc(x.nome)}">${x.ano} · ${esc(x.nome)}</b><i><i style="width:${x.sroi / max * 100}%;background:#0f8a6d"></i></i><span>${nf(x.sroi, 2)}x</span></div>`).join('')}</div>
    <div class="card"><h3>Simule uma ação</h3><div class="sub">Informe os números de uma campanha ou intervenção</div>
      <label>Custo da ação (R$)</label><input id="sc" type="number" min="0" value="4000">
      <label class="mt">Água poupada (m³)</label><input id="sv" type="number" min="0" value="1000">
      <label class="mt">Valor social estimado (R$)</label><input id="ss" type="number" min="0" value="12000">
      <div class="kg" style="grid-template-columns:1fr"><div class="card" style="--kc:#d97706"><span>Resultado</span><b id="sr"></b><em id="sd"></em></div></div></div>
  </div>
  <div class="card mt"><h3>Práticas e marcos</h3><div class="scroll"><table class="t"><thead><tr><th>Ano</th><th>Ação</th><th class="n">Custo</th><th class="n">m³</th><th class="n">Economia</th><th class="n">Valor social</th><th class="n">SROI</th></tr></thead><tbody>
    ${m.map(x => `<tr><td>${x.ano}</td><td>${esc(x.nome)}</td><td class="n">${R(x.custo)}</td><td class="n">${nf(x.volume)}</td><td class="n">${R(x.fatura)}</td><td class="n">${R(x.social)}</td><td class="n"><b>${nf(x.sroi, 2)}x</b></td></tr>`).join('')}</tbody></table></div></div>
  <div class="card mt"><h3>Consumo do ERJ e custo com água</h3><div class="scroll"><table class="t"><thead><tr><th>Ano</th><th class="n">Efetivo</th><th class="n">Consumo (m³)</th><th class="n">m³ por colaborador</th><th class="n">Conta de água</th></tr></thead><tbody>
    ${V.serie.map(x => `<tr><td>${x.ano}</td><td class="n">${nf(x.efetivo)}</td><td class="n">${nf(x.consumo)}</td><td class="n">${nf(x.consumo / x.efetivo, 2)}</td><td class="n">${R(x.consumo * T)}</td></tr>`).join('')}</tbody></table></div></div>
  <div class="card mt hist"><h3>Como o cálculo é feito</h3>
    <p><b>Economia na fatura</b> = volume de água poupado × tarifa de água e esgoto.</p>
    <p><b>Valor social</b> = preservação de mananciais (R$ 3,33 por m³ poupado) + capacitação (R$ 16 a R$ 20 por participante ao ano) + governança e transparência (R$ 10.000 ao ano no ERJ) + transbordamento comunitário (R$ 8.000 ao ano no ERJ).</p>
    <p><b>SROI</b> = (economia na fatura + valor social) ÷ custo da ação. Acima de 1, a ação devolve mais do que custou. O SROI do período usa os totais, e não a média simples das ações.</p>
    <p>Fonte dos valores: ${esc(V.fonte)}</p></div>`;
  const calc = () => { const c = +$('#sc').value, f = +$('#sv').value * T, s = +$('#ss').value; $('#sr').textContent = c > 0 ? nf((f + s) / c, 2) + 'x' : '—'; $('#sd').textContent = `economia de ${R(f)} + valor social de ${R(s)}`; };
  ['#sc', '#sv', '#ss'].forEach(i => $(i).oninput = calc); calc();
})();
