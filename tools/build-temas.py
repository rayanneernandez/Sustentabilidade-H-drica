# Gera data/temas.json (energia, impressões e reciclagem) a partir da planilha de respostas do formulário.
# Uso: python tools/build-temas.py "caminho/da/planilha.xlsx"   (e-mails NÃO são gravados)
import sys, json, datetime as dt, collections, os
import openpyxl
ws = openpyxl.load_workbook(sys.argv[1], data_only=True, read_only=True).worksheets[0]
def num(v):
    if v in (None, ''): return None
    if isinstance(v, (int, float)): return float(v)
    s = str(v).replace('R$', '').replace(' ', '')
    if ',' in s: s = s.replace('.', '').replace(',', '.')   # mesma regra do importador da tela
    try: return float(s)
    except ValueError: return None
#       tipo na planilha     -> tema, data, quantidade, valor, tipo
MAPA = {'Energia Elétrica': ('energia', 4, 6, 5, None), 'Impressões': ('impressoes', 13, 14, None, None), 'Reciclagem': ('reciclagem', 11, 12, None, 10)}
acc = collections.OrderedDict(); fora = 0
for r in list(ws.iter_rows(values_only=True))[1:]:
    if r[3] not in MAPA: continue
    tema, d, q, v, t = MAPA[r[3]]
    data, qtd = r[d], num(r[q])
    if not isinstance(data, dt.datetime) or qtd is None or qtd < 0 or not r[2] or not 2015 <= data.year <= 2026: fora += 1; continue
    k = (tema, data.year, data.month, str(r[2]).strip().upper(), str(r[t]).strip().upper() if t is not None else '')
    a = acc.setdefault(k, [0, None]); a[0] += qtd
    if v is not None and num(r[v]) is not None: a[1] = (a[1] or 0) + num(r[v])
rows = [[*k, round(q, 2), None if v is None else round(v, 2)] for k, (q, v) in acc.items()]
json.dump(rows, open(os.path.join(os.path.dirname(__file__), '..', 'data', 'temas.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
tot = collections.Counter()
for x in rows: tot[(x[0], x[1])] += x[5]
print(len(rows), 'linhas;', fora, 'descartadas'); print(sorted((k, round(v)) for k, v in tot.items())); print(collections.Counter(x[4] for x in rows if x[0] == 'reciclagem'))
big = sorted((x for x in rows), key=lambda x: -x[5]); 
for t in ('energia','impressoes','reciclagem'): print(t, [x[1:6] for x in big if x[0]==t][:4])
