// Gerador mínimo de .xlsx formatado (sem dependências): zip + SpreadsheetML com estilos.
const zlib = require('zlib');

// ---------- zip ----------
const CRC = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = buf => { let c = 0xFFFFFFFF; for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function zip(files) {
  const parts = [], central = []; let off = 0;
  for (const [name, text] of files) {
    const raw = Buffer.from(text, 'utf8'), def = zlib.deflateRawSync(raw), nm = Buffer.from(name), crc = crc32(raw);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(8, 8);
    h.writeUInt32LE(crc, 14); h.writeUInt32LE(def.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(nm.length, 26);
    parts.push(h, nm, def);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(8, 10);
    c.writeUInt32LE(crc, 16); c.writeUInt32LE(def.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(nm.length, 28); c.writeUInt32LE(off, 42);
    central.push(c, nm); off += 30 + nm.length + def.length;
  }
  const cd = Buffer.concat(central), e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, cd, e]);
}

// ---------- estilos (índices usados pelas planilhas) ----------
const ST = { def: 0, title: 1, sub: 2, head: 3, txt: 4, num: 5, totL: 6, totN: 7, txtZ: 8, numZ: 9, note: 10, headL: 11, pct: 12 };
const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="6">
<font><sz val="11"/><name val="Calibri"/></font>
<font><b/><sz val="18"/><color rgb="FF0A3A55"/><name val="Calibri"/></font>
<font><i/><sz val="10"/><color rgb="FF5B6E7E"/><name val="Calibri"/></font>
<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
<font><b/><sz val="11"/><color rgb="FF0A3A55"/><name val="Calibri"/></font>
<font><sz val="10"/><color rgb="FF5B6E7E"/><name val="Calibri"/></font>
</fonts>
<fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FF0A3A55"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFE3F0F7"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFF4F8FB"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>
<border><left style="thin"><color rgb="FFD5DEE6"/></left><right style="thin"><color rgb="FFD5DEE6"/></right><top style="thin"><color rgb="FFD5DEE6"/></top><bottom style="thin"><color rgb="FFD5DEE6"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="13">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="3" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="3" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
<xf numFmtId="0" fontId="4" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="3" fontId="4" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="4" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="3" fontId="0" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
<xf numFmtId="0" fontId="5" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="3" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
<xf numFmtId="9" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

// ---------- planilha ----------
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const colL = i => { let s = ''; for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
// cell: {v, s, f}  | v string|number|null
function sheetXml({ cols, rows, freeze, filter, merges = [], heights = {}, landscape = true }) {
  let xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">`;
  xml += `<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView showGridLines="0" workbookViewId="0">`;
  if (freeze) { const [c, r] = freeze; xml += `<pane ${c ? `xSplit="${c}" ` : ''}${r ? `ySplit="${r}" ` : ''}topLeftCell="${colL(c)}${r + 1}" activePane="${c && r ? 'bottomRight' : r ? 'bottomLeft' : 'topRight'}" state="frozen"/>`; }
  xml += `</sheetView></sheetViews><sheetFormatPr defaultRowHeight="18" customHeight="1"/><cols>${cols.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>`;
  rows.forEach((row, ri) => {
    const h = heights[ri] ? ` ht="${heights[ri]}" customHeight="1"` : '';
    xml += `<row r="${ri + 1}"${h}>`;
    (row || []).forEach((c, ci) => {
      if (c == null) return;
      const ref = colL(ci) + (ri + 1), s = c.s ? ` s="${c.s}"` : '';
      if (c.f) xml += `<c r="${ref}"${s}><f>${esc(c.f)}</f><v>${c.v ?? 0}</v></c>`;
      else if (typeof c.v === 'number') xml += `<c r="${ref}"${s}><v>${c.v}</v></c>`;
      else if (c.v === '' || c.v == null) xml += `<c r="${ref}"${s}/>`;
      else xml += `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${esc(c.v)}</t></is></c>`;
    });
    xml += `</row>`;
  });
  xml += `</sheetData>`;
  if (filter) xml += `<autoFilter ref="${filter}"/>`;
  if (merges.length) xml += `<mergeCells count="${merges.length}">${merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>`;
  xml += `<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="${landscape ? 'landscape' : 'portrait'}" fitToWidth="1" fitToHeight="0"/></worksheet>`;
  return xml;
}

const MES3 = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const T = (v, s = ST.txt) => ({ v, s }), N = (v, s = ST.num) => ({ v, s });

function build(db) {
  const regs = db.registros, cfg = db.config || { metas: {}, unidades: {} };
  const anos = [...new Set(regs.map(r => r.ano))].sort((a, b) => b - a);
  const nome = u => cfg.unidades?.[u]?.nome || '';
  const hoje = new Date().toLocaleDateString('pt-BR');
  const sheets = [];

  // --- Resumo ---
  const sumRows = [[T('SUSTENTABILIDADE SGB-CPRM · Consumo Água (em m³)', ST.title)], [T(`Painel de Acompanhamento Nacional · gerado em ${hoje} · valores em m³`, ST.sub)], []];
  sumRows.push(['Ano', 'Consumo total (m³)', 'Meses com lançamento', 'Unidades', 'Média mensal (m³)', 'Meta anual (m³)', '% da meta'].map(h => T(h, ST.head)));
  anos.forEach((a, i) => {
    const rs = regs.filter(r => r.ano === a), tot = rs.reduce((s, r) => s + r.consumo, 0), meses = new Set(rs.map(r => r.mes)).size, uni = new Set(rs.map(r => r.unidade)).size, meta = cfg.metas?.[a];
    const z = i % 2;
    sumRows.push([T(String(a), z ? ST.txtZ : ST.txt), N(Math.round(tot), z ? ST.numZ : ST.num), N(meses, z ? ST.numZ : ST.num), N(uni, z ? ST.numZ : ST.num), N(meses ? Math.round(tot / meses) : 0, z ? ST.numZ : ST.num),
      meta ? N(meta, z ? ST.numZ : ST.num) : T('', z ? ST.txtZ : ST.txt), meta ? { v: tot / meta, s: ST.pct } : T('', z ? ST.txtZ : ST.txt)]);
  });
  sumRows.push([], [T('Meses com lançamento parcial (menos unidades reportando) deixam médias e totais subestimados. Compare anos apenas entre unidades/meses presentes em ambos.', ST.note)]);
  sheets.push({ name: 'Resumo', xml: sheetXml({ cols: [12, 22, 24, 12, 20, 18, 12], rows: sumRows, merges: ['A1:G1', 'A2:G2'], heights: { 0: 30, 3: 24 }, landscape: false }) });

  // --- uma aba por ano (unidade x mês) ---
  anos.forEach(a => {
    const rs = regs.filter(r => r.ano === a), us = [...new Set(rs.map(r => r.unidade))].sort();
    const rows = [[T(`Consumo de água ${a} (m³)`, ST.title)], [T('Por unidade e mês · células vazias = sem lançamento', ST.sub)], []];
    rows.push([T('Unidade', ST.headL), T('Nome', ST.headL), ...MES3.map(m => T(m, ST.head)), T('Total', ST.head), T('Média', ST.head)]);
    const first = rows.length + 1;
    us.forEach((u, i) => {
      const z = i % 2, r = first + i, row = [T(u, z ? ST.txtZ : ST.txt), T(nome(u), z ? ST.txtZ : ST.txt)];
      let sum = 0, n = 0;
      for (let m = 1; m <= 12; m++) { const x = rs.find(q => q.unidade === u && q.mes === m); if (x) { row.push(N(Math.round(x.consumo * 100) / 100, z ? ST.numZ : ST.num)); sum += x.consumo; n++; } else row.push(T('', z ? ST.txtZ : ST.txt)); }
      row.push({ f: `SUM(C${r}:N${r})`, v: Math.round(sum * 100) / 100, s: ST.totN }, N(n ? Math.round(sum / n) : 0, z ? ST.numZ : ST.num));
      rows.push(row);
    });
    const last = first + us.length - 1, tr = last + 1, tot = [T('TOTAL', ST.totL), T('', ST.totL)];
    for (let m = 0; m < 12; m++) { const L = colL(2 + m); tot.push({ f: `SUM(${L}${first}:${L}${last})`, v: Math.round(rs.filter(q => q.mes === m + 1).reduce((s, q) => s + q.consumo, 0)), s: ST.totN }); }
    tot.push({ f: `SUM(O${first}:O${last})`, v: Math.round(rs.reduce((s, q) => s + q.consumo, 0)), s: ST.totN }, T('', ST.totL));
    rows.push(tot);
    sheets.push({ name: String(a), xml: sheetXml({ cols: [14, 34, ...Array(12).fill(9), 12, 10], rows, freeze: [2, 4], merges: ['A1:P1', 'A2:P2'], heights: { 0: 30, 3: 24 } }) });
  });

  // --- base de dados (longa, com filtro) ---
  const sorted = [...regs].sort((a, b) => a.ano - b.ano || a.mes - b.mes || a.unidade.localeCompare(b.unidade));
  const drows = [[T('Base de dados', ST.title)], [T('Uma linha por unidade/mês · use o filtro nos cabeçalhos · formato aceito pela tela Importar', ST.sub)], [],
    ['Ano', 'Mês', 'Unidade', 'Nome', 'Consumo (m³)', 'Colaboradores', 'Observação'].map(h => T(h, ST.head))];
  sorted.forEach((r, i) => { const z = i % 2; drows.push([T(String(r.ano), z ? ST.txtZ : ST.txt), T(MES3[r.mes - 1], z ? ST.txtZ : ST.txt), T(r.unidade, z ? ST.txtZ : ST.txt), T(nome(r.unidade), z ? ST.txtZ : ST.txt), N(r.consumo, z ? ST.numZ : ST.num), r.colaboradores != null ? N(r.colaboradores, z ? ST.numZ : ST.num) : T('', z ? ST.txtZ : ST.txt), T(r.obs || '', z ? ST.txtZ : ST.txt)]); });
  sheets.push({ name: 'Base de dados', xml: sheetXml({ cols: [8, 8, 14, 34, 14, 14, 40], rows: drows, freeze: [0, 4], filter: `A4:G${Math.max(5, drows.length)}`, merges: ['A1:G1', 'A2:G2'], heights: { 0: 30, 3: 24 }, landscape: false }) });

  const files = [
    ['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', STYLES],
    ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, s.xml]),
  ];
  return zip(files);
}
module.exports = { build };
