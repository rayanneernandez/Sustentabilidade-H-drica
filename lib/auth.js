// Senhas (scrypt), sessão assinada (HMAC) em cookie e perfis de acesso. Sem dependências.
const crypto = require('crypto');

// Telas do sistema. acoes: v = ver, c = criar, e = editar, x = excluir
const TELAS = [
  { id: 'agua', nome: 'Água', href: '/', grupo: 'Indicadores', acoes: 'vcex' },
  { id: 'energia', nome: 'Energia', href: '/energia', grupo: 'Indicadores', acoes: 'vcex' },
  { id: 'papel', nome: 'Papel', href: '/papel', grupo: 'Indicadores', acoes: 'vcex' },
  { id: 'sustentabilidade', nome: 'Sustentabilidade', href: '/sustentabilidade', grupo: 'Indicadores', acoes: 'vcex' },
  { id: 'valor', nome: 'Valor Social', href: '/valor-social', grupo: 'Indicadores', acoes: 'v' },
  { id: 'cadastro', nome: 'Cadastro de Água', href: '/cadastro', grupo: 'Lançamentos', acoes: 'vcex', segue: 'agua' },
  { id: 'importar', nome: 'Importar e Integrar', href: '/importar', grupo: 'Lançamentos', acoes: 'vc' },
  { id: 'usuarios', nome: 'Usuários', href: '/usuarios', grupo: 'Administração', acoes: 'vcex', soAdmin: true },
  { id: 'perfis', nome: 'Perfis de Acesso', href: '/perfis', grupo: 'Administração', acoes: 'vcex', soAdmin: true },
  { id: 'logs', nome: 'Logs de Atividade', href: '/logs', grupo: 'Administração', acoes: 'v' },
];
const tudo = ids => Object.fromEntries(ids.map(id => [id, TELAS.find(t => t.id === id).acoes]));
const PERFIS_PADRAO = {
  admin:  { nome: 'Administrador', padrao: true, fixo: true, perms: tudo(TELAS.map(t => t.id)) },
  editor: { nome: 'Colaborador', padrao: true, perms: tudo(['agua', 'energia', 'papel', 'sustentabilidade', 'valor', 'cadastro', 'importar']) },
  leitor: { nome: 'Leitor', padrao: true, perms: { agua: 'v', energia: 'v', papel: 'v', sustentabilidade: 'v', valor: 'v' } },
};
// guarda só o que existe: telas exclusivas do administrador nunca entram em outro perfil
const limparPerms = perms => Object.fromEntries(TELAS.filter(t => !t.soAdmin && !t.segue).map(t => {
  const pedido = String(perms?.[t.id] || '');
  return [t.id, pedido ? [...t.acoes].filter(a => a === 'v' || pedido.includes(a)).join('') : ''];
}).filter(([, v]) => v));

const hash = (senha, salt = crypto.randomBytes(16).toString('hex')) => salt + ':' + crypto.scryptSync(String(senha), salt, 32).toString('hex');
const confere = (senha, guardado) => {
  const [salt, h] = String(guardado || '').split(':');
  if (!h) return false;
  return crypto.timingSafeEqual(Buffer.from(h, 'hex'), crypto.scryptSync(String(senha), salt, 32));
};

const sign = (txt, key) => crypto.createHmac('sha256', key).update(txt).digest('base64url');
const HORAS = 8;
function criarToken(user, key, horas = HORAS) {
  const p = Buffer.from(JSON.stringify({ id: user.id, v: user.versao || 1, exp: Date.now() + horas * 3600e3 })).toString('base64url');
  return p + '.' + sign(p, key);
}
function lerToken(token, key) {
  const [p, s] = String(token || '').split('.');
  if (!p || !s) return null;
  const a = Buffer.from(s), b = Buffer.from(sign(p, key));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try { const d = JSON.parse(Buffer.from(p, 'base64url').toString()); return d.exp > Date.now() ? d : null; } catch { return null; }
}
const lerCookie = (req, nome) => (req.headers.cookie || '').split(';').map(c => c.trim()).find(c => c.startsWith(nome + '='))?.slice(nome.length + 1);
const cookie = (req, valor, maxAge = null) =>
  `sgb_sessao=${valor}; Path=/; HttpOnly; SameSite=Lax` + (maxAge === null ? '' : `; Max-Age=${maxAge}`) + (req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '');

module.exports = { TELAS, PERFIS_PADRAO, limparPerms, hash, confere, criarToken, lerToken, lerCookie, cookie };
