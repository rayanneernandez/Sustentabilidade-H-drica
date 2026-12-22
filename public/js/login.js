(async function () {
  const volta = new URLSearchParams(location.search).get('volta');
  const destino = /^\/[a-z-]*$/.test(volta || '') ? volta : '/';   // só caminhos do próprio site
  const s = await API.j('/api/sessao');
  if (s.usuario) return location.replace(destino);
  const onda = 'M0 90 C100 40 200 40 300 90 S500 140 600 90 S800 40 900 90 S1100 140 1200 90 S1400 40 1500 90 S1700 140 1800 90 V190 H0Z';
  $('#app').innerHTML = `
  <section class="arte">
    <div class="marca"><span class="logo"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.500 6-11 6-11z"/></svg></span>SGB Água &amp; Valor Social</div>
    <div><h1>${NOME_PAINEL}</h1><p>Consumo de água, energia, papel e reciclagem das unidades do SGB-CPRM, com o valor social das ações de uso racional.</p></div>
    <ul><li>Indicadores e histórico por unidade</li><li>Valor social e retorno sobre o investimento</li><li>Acesso por perfil e registro de cada atividade</li></ul>
    <svg class="ondas" viewBox="0 0 1200 190" preserveAspectRatio="none" aria-hidden="true"><path d="${onda}" fill="#5ad1b5" opacity=".35"/><path d="${onda}" transform="translate(0 30)" fill="#0b6e99" opacity=".7"/></svg>
  </section>
  <section class="porta">${botoesTema()}
    <div class="caixa">
      <h2>Entrar no sistema</h2>
      <p>Acesse o painel de sustentabilidade hídrica e valoração social.</p>
      <form>
        <div><label for="email">E-mail</label><div class="campo"><svg class="ic" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg><input id="email" name="email" type="email" required autocomplete="username" placeholder="nome@exemplo.com"></div></div>
        <div><label for="pw">Senha</label><div class="campo"><svg class="ic" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg><input id="pw" name="senha" type="password" required autocomplete="current-password" placeholder="••••••••"><button type="button" id="ver" aria-label="Mostrar senha" title="Mostrar senha"><svg class="ic" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg></button></div></div>
        <label class="manter"><input type="checkbox" name="manter" value="1" checked> Manter conectado</label>
        <div class="aviso" id="erro" role="alert"></div>
        <button class="btn"><svg class="ic" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3"/></svg>Entrar</button></form>
    </div>
  </section>`;
  $('#ver').onclick = () => { const i = $('#pw'), m = i.type === 'password'; i.type = m ? 'text' : 'password'; $('#ver').title = m ? 'Ocultar senha' : 'Mostrar senha'; $('#ver').setAttribute('aria-label', $('#ver').title); };
  $('#app form').onsubmit = async e => {
    e.preventDefault(); $('#erro').textContent = '';
    try { await API.j('/api/login', API.json('POST', Object.fromEntries(new FormData(e.target)))); location.href = destino; }
    catch (x) { $('#erro').textContent = x.message; }
  };
})();
