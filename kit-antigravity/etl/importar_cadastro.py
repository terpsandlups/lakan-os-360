import os
import math
import pandas as pd
from dotenv import load_dotenv
from supabase import create_client, Client

load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY")
ARQUIVO_EXCEL = os.getenv("ARQUIVO_CADASTRO", "cadastro_padronizado_varejo-v2.xlsx")

def limpar_ean(val):
    if pd.isna(val):
        return None
    s = str(val).strip()
    if s.endswith(".0"):
        s = s[:-2]
    return s if s and s != "0" else None

def limpar_num(val, default=0.0):
    if pd.isna(val):
        return default
    try:
        v = float(val)
        return default if math.isnan(v) or math.isinf(v) else round(v, 4)
    except Exception:
        return default

def limpar_data(val):
    if pd.isna(val):
        return None
    dt = pd.to_datetime(val, errors="coerce")
    return dt.strftime("%Y-%m-%d") if pd.notna(dt) else None

def main():
    if not SUPABASE_URL or not SUPABASE_KEY:
        raise ValueError("Configure SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no arquivo .env")

    supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)

    print(f"Lendo planilha: {ARQUIVO_EXCEL}...")
    df = pd.read_excel(ARQUIVO_EXCEL, sheet_name="Cadastro Padronizado")
    print(f"Total de registros carregados: {len(df):,}")

    registros = []
    for r in df.itertuples(index=False):
        registros.append({
            "codigo": int(r.Código),
            "ean": limpar_ean(getattr(r, "Cod Barras", None)),
            "descricao": str(r.Descrição).strip(),
            "descr_pdv": str(getattr(r, "Descr Pdv", "")).strip() if pd.notna(getattr(r, "Descr Pdv", None)) else None,
            "marca": str(getattr(r, "Marca Padronizada", "Sem Marca")).strip(),
            "dpto": str(getattr(r, "Novo Dpto", "Outros")).strip(),
            "grupo": str(getattr(r, "Novo Grupo", "Diversos")).strip(),
            "subgrupo": str(getattr(r, "Novo Subgrupo", "Diversos")).strip(),
            "unidade": str(getattr(r, "Unidade Medida", "UN")).strip() if pd.notna(getattr(r, "Unidade Medida", None)) else "UN",
            "peso_liq": limpar_num(getattr(r, "Peso Liq", 0)),
            "pr_venda": limpar_num(getattr(r, "Pr Venda", 0)),
            "custo_empresa": limpar_num(getattr(r, "Custo Empresa", 0)),
            "margem": limpar_num(getattr(r, "Margem", 0)),
            "pr_sug": limpar_num(getattr(r, "Pr Sug", 0)),
            "pr_min": limpar_num(getattr(r, "Pr Min", 0)),
            "ult_comp": limpar_data(getattr(r, "Ult Comp", None)),
            "fornec": str(getattr(r, "Fornec", "")).strip() if pd.notna(getattr(r, "Fornec", None)) else None,
            "status_classif": str(getattr(r, "Status Classificação", "")).strip(),
        })

    batch_size = 1000
    total_lotes = math.ceil(len(registros) / batch_size)

    for i in range(0, len(registros), batch_size):
        lote = registros[i : i + batch_size]
        lote_num = (i // batch_size) + 1
        supabase.table("cad_produtos").upsert(lote, on_conflict="codigo").execute()
        print(f"Lote {lote_num}/{total_lotes} enviado ({min(i + batch_size, len(registros)):,}/{len(registros):,})")

    supabase.table("op_cargas_log").insert({
        "arquivo": os.path.basename(ARQUIVO_EXCEL),
        "total_linhas": len(registros)
    }).execute()

    print("Carga concluída com sucesso!")

if __name__ == "__main__":
    main()
