// Usuários: quem pode acessar o sistema, com qual cargo e perfil (só o administrador)
(async function () {
  shell('/usuarios');
  const eu = (await SESSAO).usuario;
  let users = [], P = {};
  const quando = d => d ? new Date(d).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : 'nunca';
  async function carregar() { [users, P] = await Promise.all([API.j('/api/usuarios'), API.j('/api/perfis')]); render(); }
  function render() {
    $('#app').innerHTML = `<section class="phead"><div><h1>Usuários</h1><p>Quem pode acessar o sistema, com qual cargo e qual perfil de acesso.</p></div><button class="btn" id="novo">+ Novo usuário</button></section>
    <div class="card mt"><div class="scroll"><table class="t"><thead><tr><th>Nome</th><th>Cargo</th><th>E-mail</th><th>Perfil</th><th>Situação</th><th>Último acesso</th><th>Ações</th></tr></thead><tbody>
    ${users.map(u => `<tr><td><b>${esc(u.nome)}</b> ${u.id === eu.id ? '<span class="badge g">Você</span>' : ''}</td><td>${esc(u.cargo || '—')}</td><td>${esc(u.email)}</td><td><span class="badge">${esc(u.perfilNome)}</span></td>
      <td><span class="badge ${u.ativo ? 'g' : 'r'}">${u.ativo ? 'Ativo' : 'Desativado'}</span></td><td>${quando(u.ultimoAcesso)}</td>
      <td>${u.id === 'admin-env' ? '' : `<button class="rowbtn" data-ed="${esc(u.id)}">Editar</button>${u.id === eu.id ? '' : `<button class="rowbtn" data-on="${esc(u.id)}">${u.ativo ? 'Desativar' : 'Reativar'}</button><button class="rowbtn" data-rm="${esc(u.id)}">Excluir</button>`}`}</td></tr>`).join('')}
    </tbody></table></div></div>`;
    const achar = id => users.find(u => u.id === id);
    $('#novo').onclick = () => editar();
    $$('[data-ed]').forEach(b => b.onclick = () => editar(achar(b.dataset.ed)));
    $$('[data-on]').forEach(b => b.onclick = async () => { const u = achar(b.dataset.on); await API.j('/api/usuarios', API.json('POST', { id: u.id, ativo: !u.ativo })); await carregar(); });
    $$('[data-rm]').forEach(b => b.onclick = async () => {
      const u = achar(b.dataset.rm);
      if (!confirm(`Excluir o usuário ${u.nome}? Ele perde o acesso; o histórico no log continua.`)) return;
      await API.j('/api/usuarios?id=' + encodeURIComponent(u.id), { method: 'DELETE' }); toast('Usuário excluído'); await carregar();
    });
  }
  function editar(u) {
    janela(`<h2>${u ? 'Editar usuário' : 'Novo usuário'}</h2><form class="fg">
      <div class="full"><label>Nome</label><input name="nome" required value="${esc(u?.nome || '')}"></div>
      <div class="full"><label>Cargo</label><input name="cargo" value="${esc(u?.cargo || '')}" placeholder="Ex.: Analista de sustentabilidade"></div>
      <div class="full"><label>E-mail</label><input name="email" type="email" required autocomplete="off" value="${esc(u?.email || '')}" ${u ? 'disabled' : ''}></div>
      <div><label>Perfil de acesso</label><select name="perfil">${Object.entries(P).map(([k, p]) => `<option value="${esc(k)}" ${(u?.perfil || 'leitor') === k ? 'selected' : ''}>${esc(p.nome)}</option>`).join('')}</select></div>
      <div><label>${u ? 'Nova senha (opcional)' : 'Senha inicial'}</label><input name="senha" type="password" minlength="8" autocomplete="new-password" ${u ? '' : 'required'}></div>${botoesJanela}</form>`,
      f => API.j('/api/usuarios', API.json('POST', { ...Object.fromEntries(f), id: u?.id })), carregar);
  }
  await carregar();
})();
