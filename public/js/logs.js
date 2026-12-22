// Logs de atividade, com filtros
(async function () {
  shell('/logs');
  await SESSAO;
  let log = [];
  const F = { q: '', usuario: '', perfil: '', acao: '', tipo: '', de: '', ate: '' };
  const COR = { Criou: 'g', Entrou: '', Saiu: '', Editou: '', Excluiu: 'r', Recusado: 'r', Importou: 'g', Exportou: '' };
  const dia = iso => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const unicos = k => [...new Set(log.map(e => e[k]).filter(Boolean))].sort();
  const filtrados = () => log.filter(e => (!F.usuario || e.usuario === F.usuario) && (!F.perfil || e.perfilNome === F.perfil) && (!F.acao || e.acao === F.acao) && (!F.tipo || e.tipo === F.tipo)
    && (!F.de || dia(e.em) >= F.de) && (!F.ate || dia(e.em) <= F.ate) && (!F.q || `${e.usuario} ${e.email} ${e.detalhe} ${e.tipo}`.toLowerCase().includes(F.q.toLowerCase())));
  const linhas = () => { const r = filtrados(); return r.slice(0, 500).map(e => `<tr><td>${new Date(e.em).toLocaleString('pt-BR')}</td><td><b>${esc(e.usuario)}</b></td><td>${esc(e.perfilNome || '—')}</td><td><span class="badge ${COR[e.acao] || ''}">${esc(e.acao)}</span></td><td>${esc(e.tipo || '—')}</td><td style="white-space:normal">${esc(e.detalhe)}</td></tr>`).join('') || '<tr><td colspan="6">Nenhuma atividade neste filtro.</td></tr>'; };
  const sel = (k, rotulo, todos, campo = k) => `<div><label>${rotulo}</label><select data-f="${k}"><option value="">${todos}</option>${unicos(campo).map(v => `<option ${F[k] === v ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></div>`;
  async function carregar() { log = await API.j('/api/log'); render(); }
  function render() {
    $('#app').innerHTML = `<section class="phead"><div><h1>Logs de Atividade</h1><p>Tudo o que cada usuário e perfil criou, editou e excluiu no sistema, com data e hora.</p></div><button class="btn ghost" id="atualizar">Atualizar</button></section>
    <div class="filtros"><div><label>Buscar</label><input data-f="q" placeholder="Unidade, usuário…" value="${esc(F.q)}"></div>
      ${sel('usuario', 'Usuário', 'Todos os usuários')}${sel('perfil', 'Perfil', 'Todos os perfis', 'perfilNome')}${sel('acao', 'Ação', 'Todas as ações')}${sel('tipo', 'Tipo de registro', 'Todos os tipos')}
      <div><label>De</label><input type="date" data-f="de" value="${F.de}"></div><div><label>Até</label><input type="date" data-f="ate" value="${F.ate}"></div></div>
    <div class="card mt"><div class="scroll" style="max-height:62vh"><table class="t"><thead><tr><th>Data e hora</th><th>Usuário</th><th>Perfil</th><th>Ação</th><th>Tipo</th><th>O que foi feito</th></tr></thead><tbody id="lb">${linhas()}</tbody></table></div></div>`;
    $('#atualizar').onclick = carregar;
    $$('[data-f]').forEach(i => i.oninput = () => { F[i.dataset.f] = i.value; $('#lb').innerHTML = linhas(); });
  }
  await carregar();
})();
