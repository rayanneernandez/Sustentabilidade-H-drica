let WB = null, PARSED = { rows: [], errors: [] };
const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const MPFX = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const monthOf = s => { const n = norm(s); if (/^\d{1,2}$/.test(n) && +n >= 1 && +n <= 12) return +n; const i = MPFX.indexOf(n.slice(0, 3)); return i >= 0 && /^[a-z]+\.?$/.test(n) ? i + 1 : 0; };
const toNum = v => { if (v == null || v === '') return null; if (typeof v === 'number') return v; const s = String(v).trim().replace(/\s/g, ''); const x = parseFloat(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s); return isNaN(x) ? null : x; };

(function init() {
  shell('/importar');
  $('#anoDef').value = new Date().getFullYear();
  // os links levam uma chave só de leitura, para o Power BI ler sem usuário e senha
  API.j('/api/chave').then(({ chave }) => {
    $('#u1').textContent = location.origin + '/api/consumo.csv?chave=' + chave;
    $('#u2').textContent = location.origin + '/api/consumo?chave=' + chave;
  });
  $$('[data-c]').forEach(b => b.onclick = () => { navigator.clipboard.writeText($('#' + b.dataset.c).textContent); toast('Link copiado!'); });
  const dz = $('#dz'), fi = $('#file');
  dz.onclick = () => fi.click(); fi.onchange = () => fi.files[0] && load(fi.files[0]);
  dz.ondragover = e => { e.preventDefault(); dz.classList.add('over'); }; dz.ondragleave = () => dz.classList.remove('over');
  dz.ondrop = e => { e.preventDefault(); dz.classList.remove('over'); e.dataTransfer.files[0] && load(e.dataTransfer.files[0]); };
  $('#sheet').onchange = parse; $('#dup') && ($('#dup').onchange = parse); $('#anoDef').oninput = parse;
  $('#cancel').onclick = () => { $('#after').hidden = true; fi.value = ''; };
  $('#go').onclick = go;
  $('#tplWide').onclick = () => tpl('wide'); $('#tplLong').onclick = () => tpl('long'); $('#expAll').onclick = exportAll;
})();

async function load(f) {
  try {
    const buf = await f.arrayBuffer();
    WB = XLSX.read(buf, { type: 'array', raw: false, cellText: false });
    $('#sheet').innerHTML = WB.SheetNames.map(n => `<option>${esc(n)}</option>`).join('');
    $('#after').hidden = false; parse();
  } catch (e) { toast('Não consegui ler o arquivo: ' + e.message, true); }
}

function parse() {
  const ws = WB.Sheets[$('#sheet').value];
  const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null });
  const errors = [], rows = [];
  const fh = aoa.findIndex((r, i) => i < 5 && r && r.some(c => /unidade regional/.test(norm(c))) && r.some(c => /tipo de cadastro/.test(norm(c))));
  if (fh >= 0) return parseForm(aoa, fh);
  // cabeçalho: primeira linha (até a 20ª) que tenha "unidade" ou ≥2 meses
  let h = aoa.findIndex((r, i) => i < 20 && r && (r.some(c => /unidade|setor|local/.test(norm(c))) || r.filter(c => monthOf(c)).length >= 2));
  if (h < 0) { const cols = (aoa[0] || []).filter(Boolean).slice(0, 6).join(', '); PARSED = { rows: [], errors: ['Esta aba não parece ter consumo de água: não achei coluna "Unidade" nem meses (Jan–Dez).' + (cols ? ' Colunas encontradas: ' + cols + '.' : '') + ' Escolha outra aba ou use um dos modelos ao lado.'] }; return show(); }
  const head = aoa[h].map(norm);
  const col = re => head.findIndex(c => re.test(c));
  const cU = col(/unidade|setor|local/), cA = col(/^ano$/), cM = col(/^(mes|mês|periodo)/), cC = col(/consumo|m3|volume/), cK = col(/colab|pessoas|servidor/);
  const wideCols = head.map((c, i) => ({ i, m: monthOf(c) })).filter(x => x.m && x.i !== cM);
  const anoDef = +$('#anoDef').value;
  if (cU < 0) errors.push('Coluna "Unidade" não encontrada.');
  const longFmt = cM >= 0 && cC >= 0 && !wideCols.length;
  for (let r = h + 1; r < aoa.length; r++) {
    const row = aoa[r]; if (!row || row.every(c => c == null || c === '')) continue;
    const un = String(row[cU] ?? '').trim().toUpperCase(); if (!un || /^TOTAL/.test(un)) continue;
    const ano = cA >= 0 && toNum(row[cA]) ? Math.round(toNum(row[cA])) : anoDef;
    const colab = cK >= 0 ? toNum(row[cK]) : null;
    if (longFmt) {
      const m = monthOf(row[cM]), v = toNum(row[cC]);
      if (!m || v == null) { errors.push(`Linha ${r + 1}: mês ou consumo inválido.`); continue; }
      rows.push({ ano, mes: m, unidade: un, consumo: v, colaboradores: colab });
    } else wideCols.forEach(({ i, m }) => { const v = toNum(row[i]); if (v == null) return; if (v < 0) { errors.push(`Linha ${r + 1}: valor negativo em ${MESES[m - 1]}.`); return; } rows.push({ ano, mes: m, unidade: un, consumo: v, colaboradores: colab }); });
  }
  if (!rows.length && !errors.length) errors.push('Nenhum valor de consumo encontrado.');
  PARSED = { rows, errors, fmt: longFmt ? 'longo' : 'largo' }; show();
}

// Planilha de respostas do formulário "Cadastro de Dados - SUSTENTABILIDADE" (Google Forms):
// várias temáticas na mesma aba; usa só "Água e Saneamento", competência em COMPETÊNCIA1 e consumo em CONSUMO (m³).
function dt(v) {
  if (v == null || v === '') return null;
  if (v instanceof Date) return v;
  if (typeof v === 'number') { const p = XLSX.SSF.parse_date_code(v); return p ? new Date(p.y, p.m - 1, p.d, p.H || 0, p.M || 0, p.S || 0) : null; }
  const m = String(v).match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/); return m ? new Date(+m[3], +m[2] - 1, +m[1]) : null;
}
function parseForm(aoa, h) {
  const head = aoa[h].map(norm), col = re => head.findIndex(c => re.test(c));
  const cU = col(/unidade regional/), cT = col(/tipo de cadastro/), cTs = col(/carimbo/), cV = col(/consumo.*m3|consumo.*m³/);
  const cD = [col(/^competencia1$/), col(/^competencia$/)].filter(i => i >= 0);
  const somar = ($('#dup')?.value || 'somar') === 'somar', errors = [], best = new Map(); let outros = 0, reenvios = 0;
  // energia, impressões e reciclagem: cada tema tem suas colunas de data e quantidade
  const temas = new Map();
  const MAPA = [[/energia/, 'energia', /^competencia$/, /consumo.*kwh/, /^valor$/], [/impress/, 'impressoes', /^competencia2$/, /consumo.*und/], [/reciclagem/, 'reciclagem', /^data$/, /peso/]];
  function outroTema(row, r) {
    const m = MAPA.find(x => x[0].test(norm(row[cT]))); if (!m) return false;
    const [, tema, reD, reQ, reV] = m, d = dt(row[col(reD)]), q = toNum(row[col(reQ)]), un = String(row[cU] ?? '').trim().toUpperCase();
    if (!un || !d || q == null || q < 0 || d.getFullYear() < 2015) { errors.push(`Linha ${r + 1}: unidade, data ou quantidade ausente (${tema}).`); return false; }
    const tipo = tema === 'reciclagem' ? String(row[col(/^tipo$/)] ?? '').trim().toUpperCase() : '';
    const valor = reV ? toNum(row[col(reV)]) : null, ts = (dt(row[cTs]) || 0).valueOf();
    const k = [tema, d.getFullYear(), d.getMonth() + 1, un, tipo].join('|'), old = temas.get(k);
    if (!old || (!somar && ts >= old.ts)) temas.set(k, { ts, tema, ano: d.getFullYear(), mes: d.getMonth() + 1, unidade: un, tipo, quantidade: q, valor });
    else if (somar) { old.quantidade = Math.round((old.quantidade + q) * 100) / 100; if (valor != null) old.valor = Math.round(((old.valor || 0) + valor) * 100) / 100; }
    return true;
  }
  for (let r = h + 1; r < aoa.length; r++) {
    const row = aoa[r]; if (!row || row.every(c => c == null || c === '')) continue;
    if (!/agua/.test(norm(row[cT]))) { outros += outroTema(row, r) ? 1 : 0; continue; }
    const un = String(row[cU] ?? '').trim().toUpperCase(), d = cD.map(i => dt(row[i])).find(Boolean);
    const v = toNum(String(row[cV] ?? '').replace(/['"]/g, ''));
    if (!un || !d || v == null) { errors.push(`Linha ${r + 1}: unidade, competência ou consumo ausente.`); continue; }
    const key = `${un}|${d.getFullYear()}|${d.getMonth() + 1}`, ts = (dt(row[cTs]) || 0).valueOf();
    const old = best.get(key); if (old) reenvios++;
    if (!old) best.set(key, { ts, ano: d.getFullYear(), mes: d.getMonth() + 1, unidade: un, consumo: v, colaboradores: null });
    else if (somar) old.consumo = Math.round((old.consumo + v) * 100) / 100;
    else if (ts >= old.ts) { old.ts = ts; old.consumo = v; }
  }
  for (const x of best.values()) if (x.consumo < 0) { errors.push(`${x.unidade} ${MESES[x.mes - 1]}/${x.ano}: total negativo (${x.consumo}).`); best.delete(`${x.unidade}|${x.ano}|${x.mes}`); }
  const rows = [...best.values()].map(({ ts, ...x }) => x).sort((a, b) => a.ano - b.ano || a.mes - b.mes || a.unidade.localeCompare(b.unidade));
  const extra = [...temas.values()].map(({ ts, ...x }) => x);
  const n = t => extra.filter(x => x.tema === t).length;
  const notes = [`Formulário reconhecido: ${rows.length} lançamentos de água, ${n('energia')} de energia, ${n('impressoes')} de impressões e ${n('reciclagem')} de reciclagem. A prévia abaixo mostra a água.`];
  if (reenvios) notes.push(`${reenvios} envio(s) repetido(s) para a mesma unidade e mês: ${somar ? 'valores somados, como no Power BI' : 'valeu o envio mais recente'}.`);
  PARSED = { rows, temas: extra, errors: [...notes, ...errors], fmt: 'formulário' }; show();
}

function show() {
  const { rows, errors } = PARSED, us = new Set(rows.map(r => r.unidade)), ys = [...new Set(rows.map(r => r.ano))];
  $('#stats').innerHTML = [[rows.length, 'lançamentos'], [us.size, 'unidades'], [ys.join(', ') || '—', 'ano(s)'], [nf(rows.reduce((a, r) => a + r.consumo, 0), 2), 'm³ no total']].map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join('');
  $('#pv').innerHTML = rows.slice(0, 120).map(r => `<tr><td>${r.ano}</td><td>${MESES[r.mes - 1]}</td><td><b>${esc(r.unidade)}</b></td><td class="n">${nf(r.consumo, 2)}</td><td class="n">${r.colaboradores ?? ''}</td></tr>`).join('');
  $('#errs').innerHTML = errors.slice(0, 8).map(e => '' + esc(e)).join('<br>') + (errors.length > 8 ? `<br>… e mais ${errors.length - 8}` : '');
  $('#go').disabled = !rows.length && !PARSED.temas?.length;
}

async function go() {
  const { rows, temas = [] } = PARSED; if (!rows.length && !temas.length) return;
  const modo = $('#modo').value, anos = [...new Set(rows.map(r => r.ano))];
  if (modo === 'substituirAno' && !confirm(`Isso apaga TODOS os lançamentos de água de ${anos.join(', ')} antes de importar. Continuar?`)) return;
  try {
    // substituirAno aceita um ano por chamada
    let res = { novos: 0, atualizados: 0, removidos: 0, erros: [] };
    for (const a of !rows.length ? [] : modo === 'substituirAno' ? anos : [null]) {
      const r = await API.bulk({ rows: a ? rows.filter(x => x.ano === a) : rows, modo, ano: a });
      res.novos += r.novos; res.atualizados += r.atualizados; res.removidos += r.removidos; res.erros.push(...r.erros);
    }
    for (let i = 0; i < temas.length; i += 1000) {
      const r = await API.j('/api/temas', API.json('POST', { rows: temas.slice(i, i + 1000) }));
      res.novos += r.novos; res.atualizados += r.atualizados;
    }
    toast(`Importado: ${res.novos} novos · ${res.atualizados} atualizados${res.removidos ? ' · ' + res.removidos + ' removidos' : ''}`);
    $('#after').hidden = true; $('#file').value = '';
    setTimeout(() => { if (confirm('Importação concluída! Abrir o painel agora?')) location.href = '/'; }, 400);
  } catch (e) { toast(e.message, true); }
}

function download(wb, name) { XLSX.writeFile(wb, name); }
function tpl(kind) {
  const wb = XLSX.utils.book_new(), y = new Date().getFullYear();
  if (kind === 'wide') {
    const ws = XLSX.utils.aoa_to_sheet([['Unidade', 'Ano', ...MESES.map(m => m[0].toUpperCase() + m.slice(1))], ['ERJ', y, 377, 491, 616], ['SUREG-BH', y, 161, 145, 160], ['LICA', y, 28, 55, 31]]);
    ws['!cols'] = [{ wch: 14 }, { wch: 8 }, ...MESES.map(() => ({ wch: 11 }))]; XLSX.utils.book_append_sheet(wb, ws, 'Consumo'); download(wb, 'modelo_consumo_largo.xlsx');
  } else {
    const ws = XLSX.utils.aoa_to_sheet([['Ano', 'Mês', 'Unidade', 'Consumo', 'Colaboradores'], [y, 'Janeiro', 'ERJ', 377, 120], [y, 'Fevereiro', 'ERJ', 491, 120], [y, 'Janeiro', 'SUREG-BH', 161, 85]]);
    ws['!cols'] = [{ wch: 8 }, { wch: 12 }, { wch: 14 }, { wch: 12 }, { wch: 14 }]; XLSX.utils.book_append_sheet(wb, ws, 'Consumo'); download(wb, 'modelo_consumo_longo.xlsx');
  }
}
async function exportAll() {
  const d = (await API.list()).sort((a, b) => a.ano - b.ano || a.mes - b.mes || a.unidade.localeCompare(b.unidade));
  const ws = XLSX.utils.aoa_to_sheet([['Ano', 'Mês', 'Unidade', 'Consumo', 'Colaboradores', 'Observação'], ...d.map(r => [r.ano, MESES[r.mes - 1], r.unidade, r.consumo, r.colaboradores, r.obs])]);
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Consumo'); download(wb, 'consumo_agua_export.xlsx');
}
