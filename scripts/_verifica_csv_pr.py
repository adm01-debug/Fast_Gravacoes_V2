import csv, subprocess, io, sys
REF_CONSOLIDA = "claude/chore-consolida-61-prs-261225-2235"
CSV = "docs/auditorias/atualizacao-2026-12-14/itens.csv"
# ordem de maturidade do status: indice maior = mais avancado. A PR so "perde"
# algo quando o item esta MAIS avancado no consolidado do que nela.
MATURIDADE = ["ABANDONADO", "FALTA_LIGAR", "COM_FALHA", "REGRESSAO", "PENDENTE", "PARCIAL", "RESOLVIDO"]

def rank(row):
    for campo in (row[3] if len(row) > 3 else "", row[4] if len(row) > 4 else ""):
        if campo in MATURIDADE: return MATURIDADE.index(campo)
    return 0

def rows(ref):
    out = subprocess.run(["git","show",f"{ref}:{CSV}"],capture_output=True,text=True).stdout
    if not out: return None
    r = list(csv.reader(io.StringIO(out)))
    return {x[0]:x for x in r if x and x[0].startswith("A.")}

def verificar(branch):
    main = rows("origin/main"); cons = rows(REF_CONSOLIDA); pr = rows(branch)
    if pr is None: return ("SEM_CSV", [])
    regressoes, perdas = [], []
    for k, v in pr.items():
        alvo = cons.get(k) or main.get(k)
        if alvo is None: continue
        if rank(v) < rank(alvo):
            # a PR volta o item para um estado pior: adotar o consolidado no merge
            regressoes.append(k)
    return ("REGRIDE" if regressoes else "OK", regressoes)

if __name__ == "__main__":
    for b in sys.argv[1:]:
        st, p = verificar(b)
        print(f"{st}\t{b}\t{'|'.join(p[:6])}")