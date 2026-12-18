let DATA = [], CFG = { unidades: {} };
const units = () => [...new Set([...DATA.map(r => r.unidade), ...Object.keys(CFG.unidades || {})])].sort();
const num = s => { const v = parseFloat(String(s).trim().replace(/\./g, '').replace(',', '.')); return isNaN(v) ? null : v; };

(async function init() {
  shell('/cadastro');
  await reload();
  $('#mes').innerHTML = MESES.map((m, i) => `<option value="${i + 1}">${m[0].toUpperCase() + m.slice(1)}</option>`).join('');
  const now = new Date(); $('#ano').value = $('#gAno').value = DATA.length ? Math.max(...DATA.map(r => r.ano)) : now.getFullYear();
  $$('#tabs button').forEach(b => b.onclick = () => {
    $$('#tabs button').forEach(x => x.classList.toggle('on', x === b));
    $$('.pane').forEach(p => p.classList.toggle('on', p.id === 'p-' + b.dataset.p));
  });
  $('#f').onsubmit = salvar;
  $('#un').oninput = $('#ano').oninput = $('#mes').onchange = checkExist;
  $('#novo').onclick = () => openModal();
  $('#mclose').onclick = $('#mcancel').onclick = closeModal;
  $('#modal').onmousedown = e => { if (e.target.id === 'modal') closeModal(); };
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#modal').hidden) closeModal(); });
  $('#gAno').onchange = drawGrid; $('#gAdd').onclick = addRow; $('#gSave').onclick = saveGrid;
  ['rAno', 'rUn'].forEach(i => $('#' + i).onchange = drawReg); $('#rQ').oninput = drawReg;
  $('#uAdd').onclick = () => { const u = $('#uNew').value.trim().toUpperCase(); if (!u) return; CFG.unidades[u] ||= { nome: '' }; $('#uNew').value = ''; drawUni(); };
  $('#uSave').onclick = saveUni;
  draw();
})();

async function reload() { [DATA, CFG] = await Promise.all([API.list(), API.config()]); CFG.unidades ||= {}; }
function draw() { drawLists(); drawGrid(); drawReg(); drawUni(); checkExist(); }
function drawLists() { $('#ul').innerHTML = units().map(u => `<option value="${esc(u)}">${esc(CFG.unidades[u]?.nome || '')}</option>`).join(''); }

function checkExist() {
  const id = `${$('#ano').value}-${String($('#mes').value).padStart(2, '0')}-${$('#un').value.trim().toUpperCase()}`;
  const r = DATA.find(x => x.id === id);
  $('#ex').innerHTML = r ? `Já existe: <b>${nf(r.consumo, 2)} m³</b> — salvar vai atualizar.` : '';
}

let editing = false;
function openModal(r) {
  editing = !!r;
  $('#mt').textContent = r ? 'Editar lançamento' : 'Novo lançamento';
  const A = $('#rAno').value, U = $('#rUn').value;
  $('#ano').value = r ? r.ano : (A || Math.max(...DATA.map(x => x.ano), new Date().getFullYear()));
  $('#mes').value = r ? r.mes : 1; $('#un').value = r ? r.unidade : U;
  $('#cons').value = r ? String(r.consumo).replace('.', ',') : ''; $('#colab').value = r?.colaboradores ?? ''; $('#obs').value = r?.obs || '';
  ['ano', 'mes', 'un'].forEach(i => $('#' + i).disabled = editing);
  $('#sv2').hidden = editing;
  $('#modal').hidden = false; checkExist();
  setTimeout(() => (editing || U ? $('#cons') : $('#un')).focus(), 30);
}
function closeModal() { $('#modal').hidden = true; }

async function salvar(e) {
  e.preventDefault();
  const again = e.submitter?.id === 'sv2';
  const v = num($('#cons').value); if (v == null || v < 0) return toast('Informe um consumo válido', true);
  try {
    const r = await API.save({ ano: $('#ano').value, mes: $('#mes').value, unidade: $('#un').value, consumo: v, colaboradores: $('#colab').value, obs: $('#obs').value });
    toast(r.status === 'novo' ? 'Lançamento salvo!' : 'Lançamento atualizado!');
    await reload(); draw();
    if (again) { $('#cons').value = ''; $('#obs').value = ''; const m = +$('#mes').value; if (m < 12) $('#mes').value = m + 1; checkExist(); $('#cons').focus(); }
    else closeModal();
  } catch (er) { toast(er.message, true); }
}

// ---------- grade rápida ----------
let gRows = [], orig = {};
function drawGrid() {
  const ano = +$('#gAno').value; orig = {};
  DATA.filter(r => r.ano === ano).forEach(r => orig[`${r.unidade}|${r.mes}`] = r.consumo);
  gRows = [...new Set([...units().filter(u => DATA.some(r => r.ano === ano && r.unidade === u)), ...gRows.filter(u => !DATA.some(r => r.ano === ano && r.unidade === u))])].sort();
  if (!gRows.length) gRows = units();
  renderGrid();
}
function renderGrid() {
  $('#gt').innerHTML = `<thead><tr><th>Unidade</th>${MES3.map(m => `<th class="n">${m}</th>`).join('')}<th class="n">Total</th></tr></thead><tbody>` +
    gRows.map(u => `<tr data-u="${esc(u)}"><td>${esc(u)}</td>${MES3.map((_, i) => `<td><input data-m="${i + 1}" value="${orig[u + '|' + (i + 1)] != null ? String(orig[u + '|' + (i + 1)]).replace('.', ',') : ''}"></td>`).join('')}<td class="n tt"></td></tr>`).join('') + '</tbody>';
  $$('#gt input').forEach(inp => { inp.oninput = () => { dirtyMark(inp); sumRow(inp.closest('tr')); }; });
  $$('#gt tr[data-u]').forEach(sumRow);
}
function dirtyMark(inp) {
  const k = inp.closest('tr').dataset.u + '|' + inp.dataset.m, o = orig[k], v = num(inp.value);
  inp.classList.toggle('dirty', (o ?? null) !== (inp.value.trim() === '' ? null : v));
}
function sumRow(tr) { tr.querySelector('.tt').textContent = nf($$('input', tr).reduce((a, i) => a + (num(i.value) || 0), 0)); }
function addRow() { const u = $('#gNew').value.trim().toUpperCase(); if (!u) return; if (!gRows.includes(u)) gRows.push(u); $('#gNew').value = ''; const cur = collect(); renderGrid(); restore(cur); }
function collect() { const o = {}; $$('#gt input').forEach(i => o[i.closest('tr').dataset.u + '|' + i.dataset.m] = i.value); return o; }
function restore(o) { $$('#gt input').forEach(i => { const k = i.closest('tr').dataset.u + '|' + i.dataset.m; if (k in o) { i.value = o[k]; dirtyMark(i); } }); $$('#gt tr[data-u]').forEach(sumRow); }
async function saveGrid() {
  const ano = +$('#gAno').value, rows = [], deletes = [];
  $$('#gt input.dirty').forEach(i => { const u = i.closest('tr').dataset.u, m = +i.dataset.m, v = num(i.value);
    if (i.value.trim() === '') deletes.push({ ano, mes: m, unidade: u }); else if (v != null) rows.push({ ano, mes: m, unidade: u, consumo: v }); });
  if (!rows.length && !deletes.length) return toast('Nenhuma alteração para salvar');
  try { const r = await API.bulk({ rows, deletes }); toast(`${r.novos} novos · ${r.atualizados} atualizados · ${r.removidos} removidos`); await reload(); draw(); }
  catch (e) { toast(e.message, true); }
}

// ---------- registros ----------
function drawReg() {
  const anos = [...new Set(DATA.map(r => r.ano))].sort((a, b) => b - a), a0 = $('#rAno').value, u0 = $('#rUn').value;
  $('#rAno').innerHTML = `<option value="">Todos</option>` + anos.map(a => `<option ${a == a0 ? 'selected' : ''}>${a}</option>`).join('');
  $('#rUn').innerHTML = `<option value="">Todas</option>` + units().map(u => `<option ${u === u0 ? 'selected' : ''}>${esc(u)}</option>`).join('');
  const q = $('#rQ').value.toLowerCase(), A = $('#rAno').value, U = $('#rUn').value;
  const l = DATA.filter(r => (!A || r.ano == A) && (!U || r.unidade === U) && (!q || (r.unidade + ' ' + r.obs).toLowerCase().includes(q))).sort((a, b) => b.ano - a.ano || b.mes - a.mes || a.unidade.localeCompare(b.unidade));
  const ic = { ed: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>', tr: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v5M14 11v5"/></svg>' };
  $('#rb').innerHTML = l.slice(0, 400).map(r => `<tr><td>${r.ano}</td><td>${MESES[r.mes - 1]}</td><td><b>${esc(r.unidade)}</b>${CFG.unidades[r.unidade]?.nome ? `<span class="nm2">${esc(CFG.unidades[r.unidade].nome)}</span>` : ''}</td><td class="n">${nf(r.consumo, 2)}</td><td class="n">${r.colaboradores ?? ''}</td><td class="ob" title="${esc(r.obs)}">${esc(r.obs)}</td>
    <td style="white-space:nowrap;text-align:right"><button class="ib" title="Editar" data-e="${esc(r.id)}">${ic.ed}</button> <button class="ib dng" title="Excluir" data-d="${esc(r.id)}">${ic.tr}</button></td></tr>`).join('') || `<tr><td colspan="7" style="text-align:center;color:var(--mut);padding:36px">${DATA.length ? 'Nenhum lançamento para esse filtro.' : 'Nenhum lançamento ainda. Clique em “Novo lançamento”.'}</td></tr>`;
  $('#rc').textContent = `${l.length} registro(s)${l.length > 400 ? ' — mostrando 400' : ''} · total ${nf(l.reduce((a, r) => a + r.consumo, 0), 2)} m³`;
  $$('#rb [data-e]').forEach(b => b.onclick = () => openModal(DATA.find(x => x.id === b.dataset.e)));
  $$('#rb [data-d]').forEach(b => b.onclick = async () => { if (!confirm('Excluir este lançamento?')) return; await API.del(b.dataset.d); toast('Lançamento excluído'); await reload(); draw(); });
}

// ---------- unidades ----------
function drawUni() {
  $('#ub').innerHTML = units().map(u => `<tr data-u="${esc(u)}"><td><b>${esc(u)}</b></td><td><input class="nm" value="${esc(CFG.unidades[u]?.nome || '')}" style="text-align:left" placeholder="Nome por extenso"></td><td><input class="ob" value="${esc(CFG.unidades[u]?.obs || '')}" style="text-align:left" placeholder="Observação"></td></tr>`).join('');
}
async function saveUni() {
  const un = {}; $$('#ub tr').forEach(tr => { const nome = $('.nm', tr).value.trim(), obs = $('.ob', tr).value.trim(); un[tr.dataset.u] = { nome, ...(obs ? { obs } : {}) }; });
  await API.saveConfig({ unidades: un }); toast('Unidades salvas'); await reload(); draw();
}
