# Sustentabilidade SGB-CPRM — Painel de Acompanhamento Nacional (Consumo de Água)

Sistema web (Node.js, sem banco externo) para o consumo de água (m³) por unidade, inspirado no painel
"Sustentabilidade SGB-CPRM" (páginas de consumo de água).

## Como rodar
Duplo clique em `iniciar.bat` (ou `node server.js`). Requer Node 18+.

| Link | Para quê |
|---|---|
| http://localhost:3000/ | **Painel** (dashboard) |
| http://localhost:3000/cadastro | **Cadastrar** lançamentos (formulário, grade rápida, registros, unidades) |
| http://localhost:3000/importar | **Importar Excel/CSV** e instruções de integração com Power BI/Excel |
| http://localhost:3000/api/consumo.csv | Dados ao vivo em CSV (Power BI → Obter dados → Web) |
| http://localhost:3000/api/consumo | Dados ao vivo em JSON |

O servidor também imprime o endereço na rede (ex.: `http://192.168.x.x:3000/`) para abrir em outros computadores.

## Dados
- Ficam em `data/db.json` (faça backup copiando o arquivo).
- Primeira execução: carrega `data/seed.json` — série real 2023–2026 do painel Power BI do SGB (totais anuais conferidos: 16.701 / 19.835 / 18.437 / 6.137 m³). Para recarregar o seed, apague `data/db.json` e reinicie.
- Observação: 2023 foi obtido por diferença (todos os anos − 2024 − 2025 − 2026); `tools/build-seed.js` mostra o cálculo.
- Chave de um lançamento = ano + mês + unidade (reenviar atualiza, não duplica).

## Formatos de planilha aceitos
- **Largo** (igual ao BI): `Unidade | Ano | Janeiro … Dezembro` — linha "Total" é ignorada.
- **Longo**: `Ano | Mês | Unidade | Consumo | Colaboradores`.
Modelos para download na página Importar.

## Estrutura
`server.js` (API + estáticos) · `public/` (index = painel, cadastro, importar) · `public/js/dashboard.js` (gráficos em SVG próprio).

## Próximos passos sugeridos
Login/perfis, hospedagem online (para o Power BI Service), outros indicadores (energia, resíduos, papel), banco SQLite/Postgres.

## Planilha formatada

- `GET /api/consumo.xlsx` gera um Excel pronto para apresentar (abas: Resumo, uma aba por ano com totais por unidade e mês, e Base de dados com filtro). Gerado por `lib/xlsx.js` (sem dependências). O CSV continua em `/api/consumo.csv` para integração com o Power BI.


## Banco de dados: Supabase (opcional)

Sem configuração, o sistema roda em modo **mock**: usa `data/seed.json` e grava em `data/db.json` (local) ou em `/tmp` (Vercel, some quando a função reinicia).

Para guardar de verdade no Supabase:

1. No Supabase, abra **SQL Editor**, cole o conteúdo de `supabase/schema.sql` e execute.
2. Na Vercel, em **Settings > Environment Variables**, crie:
   - `SUPABASE_URL` (Project Settings > API > Project URL)
   - `SUPABASE_SERVICE_ROLE_KEY` (Project Settings > API > `service_role`; **só no servidor, nunca no navegador**)
3. Faça um novo deploy. Na primeira chamada, o banco vazio recebe os 746 lançamentos do `seed.json`.

## Acesso, perfis e log
- Todo o sistema exige login. Só o **Administrador** cadastra usuários e perfis; cada perfil define, por tela, quem vê, cria, edita e exclui.
- Enquanto não houver Supabase nem `ADMIN_EMAIL`, vale a conta master provisória definida em `server.js` (senha fraca: troque antes de usar com dados reais).
- Publicado (Vercel): defina `ADMIN_EMAIL`, `ADMIN_PASSWORD` (8+ caracteres) e `SESSION_SECRET` nas variáveis de ambiente.
- Power BI / Excel: use os links com chave mostrados em Importar e Integrar.
- Usuários, perfis e log só ficam salvos para sempre com o Supabase configurado (rode `supabase/schema.sql`).

## Energia, papel, reciclagem e valor social
- `data/temas.json` é gerado por `python tools/build-temas.py planilha.xlsx` (sem e-mails).
- `data/valor.json` traz as tabelas da dissertação usadas na página Valor Social.
