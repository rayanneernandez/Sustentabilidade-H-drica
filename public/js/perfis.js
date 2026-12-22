// Perfis de acesso: quais telas cada perfil vê e onde pode criar, editar ou excluir
(async function () {
  shell('/perfis');
  const telas = (await SESSAO).telas.filter(t => !t.segue), ACOES = [['v', 'Ver'], ['c', 'Criar'], ['e', 'Editar'], ['x', 'Excluir']];
  let P = {}, users = [];
  async function carregar() { [P, users] = await Promise.all([API.j('/api/perfis'), API.j('/api/usuarios')]); render(); }
  function render() {
    $('#app').innerHTML = `<section class="phead"><div><h1>Perfis de Acesso</h1><p>Quais telas cada perfil vê, e onde ele pode criar, editar ou excluir.</p></div><button class="btn" id="novo">+ Novo perfil</button></section>
    <p class="sub mt">O Administrador tem acesso total e não pode ser alterado, para sempre existir um caminho de entrada. Só ele gerencia usuários e perfis.</p>
    <div class="card mt"><div class="scroll"><table class="t"><thead><tr><th>Perfil</th><th>Usuários</th><th>Telas com acesso</th><th>Ações</th></tr></thead><tbody>
    ${Object.entries(P).map(([id, p]) => `<tr><td><b>${esc(p.nome)}</b> ${p.padrao ? '<span class="badge">Padrão</span>' : ''}</td><td>${users.filter(u => u.perfil === id).length}</td>
      <td>${telas.filter(t => p.perms[t.id]).length} de ${telas.length}</td>
      <td>${p.fixo ? '<span class="sub">acesso total</span>' : `<button class="rowbtn" data-ed="${esc(id)}">Editar</button>${p.padrao ? '' : `<button class="rowbtn" data-rm="${esc(id)}">Excluir</button>`}`}</td></tr>`).join('')}
    </tbody></table></div></div>`;
    $('#novo').onclick = () => editar();
    $$('[data-ed]').forEach(b => b.onclick = () => editar(b.dataset.ed));
    $$('[data-rm]').forEach(b => b.onclick = async () => {
      if (!confirm(`Excluir o perfil ${P[b.dataset.rm].nome}?`)) return;
      await API.j('/api/perfis?id=' + encodeURIComponent(b.dataset.rm), { method: 'DELETE' }); toast('Perfil excluído'); await carregar();
    });
  }
  function editar(id) {
    const p = P[id];
    const d = janela(`<h2>${p ? 'Editar perfil' : 'Novo perfil'}</h2><form class="fg">
      <div class="full"><label>Nome do perfil</label><input name="nome" required value="${esc(p?.nome || '')}" placeholder="Ex.: Fiscal de unidade"></div>
      <div class="full scroll"><table class="t matriz"><thead><tr><th>Tela</th>${ACOES.map(a => `<th>${a[1]}</th>`).join('')}</tr></thead><tbody>
      ${telas.filter(t => !t.soAdmin).map(t => `<tr><td>${t.nome}</td>${ACOES.map(([a]) => `<td>${t.acoes.includes(a) ? `<input type="checkbox" name="${t.id}" value="${a}" ${p?.perms[t.id]?.includes(a) ? 'checked' : ''} aria-label="${t.nome}: ${a}">` : ''}</td>`).join('')}</tr>`).join('')}
      </tbody></table></div>${botoesJanela}</form>`,
      f => API.j('/api/perfis', API.json('POST', { id, nome: f.get('nome'), perms: Object.fromEntries(telas.map(t => [t.id, f.getAll(t.id).join('')])) })), carregar, 'largo');
    // marcar criar/editar/excluir já marca "ver"; desmarcar "ver" tira o resto
    d.addEventListener('change', e => {
      const c = e.target; if (c.type !== 'checkbox') return;
      const linha = $$('input[type=checkbox]', c.closest('tr'));
      if (c.value !== 'v' && c.checked) linha[0].checked = true;
      if (c.value === 'v' && !c.checked) linha.forEach(x => x.checked = false);
    });
  }
  await carregar();
})();
