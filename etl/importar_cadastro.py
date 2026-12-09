#!/usr/bin/env python3
"""
LAKAN OS - Pipeline ETL de Importação do Cadastro Padronizado de Varejo
========================================================================
Lê a planilha `cadastro_padronizado_varejo-v2.xlsx` (ou um arquivo `.zip`
que a contenha), aba `Cadastro Padronizado`, higieniza os dados e executa
upsert em lotes de 1.000 registros na tabela `cad_produtos` do Supabase,
registrando auditoria na tabela `op_cargas_log`.
"""

from __future__ import annotations

import argparse
import io
import math
import os
import re
import sys
import time
import unicodedata
import zipfile
from datetime import date, datetime
from pathlib import Path
from typing import Any

import pandas as pd
from dotenv import load_dotenv
from supabase import Client, create_client

# Diretório raiz do projeto (um nível acima de /etl)
PROJECT_ROOT = Path(__file__).resolve().parent.parent

# Mapeamento oficial Planilha -> Banco de Dados (cad_produtos)
COLUNAS_MAP: dict[str, str] = {
    "Código": "codigo",
    "Cod Barras": "ean",
    "Descrição": "descricao",
    "Descr Pdv": "descr_pdv",
    "Marca Padronizada": "marca",
    "Novo Dpto": "dpto",
    "Novo Grupo": "grupo",
    "Novo Subgrupo": "subgrupo",
    "Unidade Medida": "unidade",
    "Peso Liq": "peso_liq",
    "Pr Venda": "pr_venda",
    "Custo Empresa": "custo_empresa",
    "Margem": "margem",
    "Pr Sug": "pr_sug",
    "Pr Min": "pr_min",
    "Ult Comp": "ult_comp",
    "Fornec": "fornec",
    "Status Classificação": "status_classif",
}

COLUNAS_NUMERICAS = {
    "peso_liq": 4,
    "pr_venda": 2,
    "custo_empresa": 4,
    "margem": 4,
    "pr_sug": 2,
    "pr_min": 2,
}

COLUNAS_TEXTO = [
    "descricao",
    "descr_pdv",
    "marca",
    "dpto",
    "grupo",
    "subgrupo",
    "unidade",
    "fornec",
    "status_classif",
]


def normalizar_chave_coluna(nome: str) -> str:
    """Remove acentos, espaços extras e converte para minúsculo para fallback seguro."""
    sem_acento = "".join(
        ch for ch in unicodedata.normalize("NFKD", str(nome)) if not unicodedata.combining(ch)
    )
    return re.sub(r"\s+", " ", sem_acento).strip().lower()


def limpar_codigo(valor: Any) -> int | None:
    if valor is None or (isinstance(valor, float) and (math.isnan(valor) or math.isinf(valor))):
        return None
    texto = str(valor).strip()
    if not texto or texto.lower() in {"nan", "none", "null", "nat"}:
        return None
    texto = re.sub(r"\.0+$", "", texto)
    apenas_digitos = re.sub(r"[^\d]", "", texto)
    if not apenas_digitos:
        return None
    try:
        return int(apenas_digitos)
    except ValueError:
        return None


def limpar_ean(valor: Any) -> str | None:
    """Limpa EAN/Cod Barras removendo sufixo `.0`, notação científica e espaços."""
    if valor is None or (isinstance(valor, float) and (math.isnan(valor) or math.isinf(valor))):
        return None
    if isinstance(valor, int):
        ean = str(valor).strip()
    elif isinstance(valor, float):
        ean = f"{valor:.0f}"
    else:
        texto = str(valor).strip()
        if not texto or texto.lower() in {"nan", "none", "null", "nat", "-"}:
            return None
        # Trata notação científica (ex.: 7.891000100103E+12)
        if re.match(r"^\d+([.,]\d+)?[eE][+\-]?\d+$", texto):
            try:
                ean = f"{float(texto.replace(',', '.')):.0f}"
            except ValueError:
                ean = texto
        else:
            ean = re.sub(r"\.0+$", "", texto)
            ean = re.sub(r"\s+", "", ean)
    return ean if ean and ean != "0" else None


def limpar_texto(valor: Any) -> str | None:
    if valor is None or (isinstance(valor, float) and (math.isnan(valor) or math.isinf(valor))):
        return None
    texto = re.sub(r"\s+", " ", str(valor)).strip()
    if not texto or texto.lower() in {"nan", "none", "null", "nat"}:
        return None
    return texto


def normalizar_unidade_venda(
    descricao: str | None,
    unidade_bruta: str | None,
    ean: str | None,
    peso_liq: float | None,
    dpto: str | None,
) -> str:
    """Classifica unidade de venda: KG apenas para pesáveis de balança; embalados/unitários são UN."""
    desc = (descricao or "").upper()
    clean_ean = (ean or "").strip()
    un = (unidade_bruta or "").strip().upper()
    dep = (dpto or "").strip()

    has_standalone_kg = bool(re.search(r"(?:^|[^A-Z0-9])(KG|QUILO)(?:$|[^A-Z0-9])", desc)) and not bool(
        re.search(r"[0-9]+(?:[.,][0-9]+)?\s*(KG|QUILO)(?:$|[^A-Z0-9])", desc)
    )
    has_granel = bool(re.search(r"(?:^|[^A-Z0-9])GRANEL(?:$|[^A-Z0-9])", desc))
    has_fixed_unit_cue = bool(
        re.search(r"(?:^|[^A-Z])(UN|UND|UNID|CADA|MACO|PCT\s*[0-9]|PTE\s*[0-9]|C/[0-9]+)(?:[^A-Z0-9]|$)", desc)
    )

    if (has_standalone_kg or has_granel) and not has_fixed_unit_cue:
        return "KG"

    is_plu_or_no_ean = clean_ean == "" or len(clean_ean) <= 7 or clean_ean.startswith("2")
    has_fixed_measure = bool(
        re.search(r"[0-9]+(?:[.,][0-9]+)?\s*(G|GR|KG|ML|L|LT|UN|UND)(?:$|[^A-Z0-9])", desc)
    )
    has_pack_term = bool(
        re.search(
            r"(?:^|[^A-Z])(UN|UND|UNID|PCT|PTE|PT|CX|CAIXA|BDJ|BANDEJA|KIT|CADA|LTA|LATA|GFA|PET|FD|SC)(?:[^A-Z]|$)",
            desc,
        )
    )

    if (
        dep in {"Açougue", "Peixaria"}
        and is_plu_or_no_ean
        and un in {"", "KG"}
        and (peso_liq is None or peso_liq in {0, 0.0, 1, 1.0})
        and not has_fixed_measure
        and not has_pack_term
    ):
        return "KG"

    return "UN"


def limpar_numero(valor: Any, casas: int = 2) -> float | None:
    if valor is None:
        return None
    if isinstance(valor, (int, float)):
        if math.isnan(valor) or math.isinf(valor):
            return None
        return round(float(valor), casas)

    texto = str(valor).strip()
    if not texto or texto.lower() in {"nan", "none", "null", "nat", "-", "n/a"}:
        return None

    texto = texto.replace("R$", "").replace("%", "").replace(" ", "")
    # Formato brasileiro: 1.234,56 -> 1234.56
    if "," in texto and "." in texto:
        if texto.rfind(",") > texto.rfind("."):
            texto = texto.replace(".", "").replace(",", ".")
        else:
            texto = texto.replace(",", "")
    elif "," in texto:
        texto = texto.replace(",", ".")

    try:
        num = float(texto)
        if math.isnan(num) or math.isinf(num):
            return None
        return round(num, casas)
    except ValueError:
        return None


def limpar_data(valor: Any) -> str | None:
    if valor is None or pd.isna(valor):
        return None
    if isinstance(valor, (datetime, pd.Timestamp)):
        return valor.strftime("%Y-%m-%d")
    if isinstance(valor, date):
        return valor.isoformat()

    texto = str(valor).strip()
    if not texto or texto.lower() in {"nan", "none", "null", "nat", "-"}:
        return None

    # Tenta padrão brasileiro (dd/mm/yyyy) e ISO (yyyy-mm-dd)
    for fmt in ("%d/%m/%Y", "%Y-%m-%d", "%d-%m-%Y", "%d/%m/%y", "%Y/%m/%d"):
        try:
            return datetime.strptime(texto[:10], fmt).strftime("%Y-%m-%d")
        except ValueError:
            continue

    convertido = pd.to_datetime(texto, dayfirst=True, errors="coerce")
    if pd.isna(convertido):
        return None
    return convertido.strftime("%Y-%m-%d")


def carregar_planilha(caminho: Path, aba: str) -> tuple[pd.DataFrame, str]:
    """
    Lê um arquivo `.xlsx` diretamente ou extrai automaticamente o `.xlsx`
    de dentro de um arquivo `.zip`.
    """
    if not caminho.exists():
        raise FileNotFoundError(
            f"Arquivo não encontrado: {caminho}\n"
            "Coloque 'cadastro_padronizado_varejo-v2.xlsx' (ou um .zip contendo-a) na raiz do projeto "
            "ou informe o caminho via --arquivo."
        )

    if caminho.suffix.lower() == ".zip":
        with zipfile.ZipFile(caminho, "r") as zf:
            candidatos = [
                nome
                for nome in zf.namelist()
                if nome.lower().endswith(".xlsx") and not Path(nome).name.startswith("~$")
            ]
            if not candidatos:
                raise ValueError(f"Nenhum arquivo .xlsx encontrado dentro de {caminho.name}.")
            preferido = next(
                (n for n in candidatos if "cadastro_padronizado" in n.lower()),
                candidatos[0],
            )
            print(f"[ETL] Extraindo '{preferido}' de '{caminho.name}'...")
            conteudo = io.BytesIO(zf.read(preferido))
            df = pd.read_excel(conteudo, sheet_name=aba, dtype={"Cod Barras": str})
            return df, f"{caminho.name}::{preferido}"

    df = pd.read_excel(caminho, sheet_name=aba, dtype={"Cod Barras": str})
    return df, caminho.name


def resolver_mapeamento_colunas(df: pd.DataFrame) -> dict[str, str]:
    """Mapeia colunas da planilha aceitando correspondência exata ou normalizada."""
    colunas_norm_df = {normalizar_chave_coluna(c): c for c in df.columns}
    rename_map: dict[str, str] = {}
    ausentes: list[str] = []

    for col_excel, col_db in COLUNAS_MAP.items():
        if col_excel in df.columns:
            rename_map[col_excel] = col_db
        else:
            chave = normalizar_chave_coluna(col_excel)
            if chave in colunas_norm_df:
                rename_map[colunas_norm_df[chave]] = col_db
            else:
                ausentes.append(col_excel)

    if "codigo" not in rename_map.values() or "descricao" not in rename_map.values():
        raise ValueError(
            f"Colunas obrigatórias ausentes na planilha. Encontradas: {list(df.columns)}"
        )

    if ausentes:
        print(f"[ETL] Aviso: colunas opcionais não encontradas e preenchidas com NULL: {ausentes}")

    return rename_map


def transformar_dataframe(
    df: pd.DataFrame, manter_margem_bruta: bool = False
) -> tuple[list[dict[str, Any]], int, int]:
    """Higieniza, tipa e deduplica registros prontos para upsert no Supabase."""
    total_lido = len(df)
    rename_map = resolver_mapeamento_colunas(df)
    df_proc = df[list(rename_map.keys())].rename(columns=rename_map).copy()

    # Garante todas as colunas de destino presentes
    for col_db in COLUNAS_MAP.values():
        if col_db not in df_proc.columns:
            df_proc[col_db] = None

    df_proc["codigo"] = df_proc["codigo"].apply(limpar_codigo)
    df_proc["ean"] = df_proc["ean"].apply(limpar_ean)

    for col_txt in COLUNAS_TEXTO:
        df_proc[col_txt] = df_proc[col_txt].apply(limpar_texto)

    for col_num, casas in COLUNAS_NUMERICAS.items():
        df_proc[col_num] = df_proc[col_num].apply(lambda v, c=casas: limpar_numero(v, c))

    df_proc["ult_comp"] = df_proc["ult_comp"].apply(limpar_data)
    df_proc["unidade"] = df_proc.apply(
        lambda row: normalizar_unidade_venda(
            row.get("descricao"),
            row.get("unidade"),
            row.get("ean"),
            row.get("peso_liq"),
            row.get("dpto"),
        ),
        axis=1,
    )

    # Detecta se a margem veio em formato decimal do Excel (ex.: 0.285 = 28.5%)
    if not manter_margem_bruta:
        margens_validas = df_proc["margem"].dropna()
        margens_nao_zero = margens_validas[margens_validas != 0].abs()
        if len(margens_nao_zero) > 0:
            p90 = float(margens_nao_zero.quantile(0.90))
            mediana = float(margens_nao_zero.median())
            if p90 <= 1.2 and mediana <= 0.95:
                print(
                    f"[ETL] Margem detectada em escala decimal (mediana={mediana:.4f}, p90={p90:.4f}). "
                    "Convertendo para percentual (x100). Use --manter-margem-bruta para desativar."
                )
                df_proc["margem"] = df_proc["margem"].apply(
                    lambda v: round(v * 100.0, 2) if v is not None else None
                )

    # Filtra linhas sem código ou sem descrição
    invalidos = int(df_proc["codigo"].isna().sum() + df_proc["descricao"].isna().sum())
    df_valido = df_proc.dropna(subset=["codigo", "descricao"]).copy()
    df_valido["codigo"] = df_valido["codigo"].astype(int)

    # Deduplica mantendo a última ocorrência de cada SKU
    antes_dedup = len(df_valido)
    df_valido = df_valido.drop_duplicates(subset=["codigo"], keep="last")
    duplicados = antes_dedup - len(df_valido)
    if duplicados > 0:
        print(f"[ETL] Removidos {duplicados} códigos duplicados (mantida última ocorrência).")

    # Converte NaN/pd.NA para None para serialização JSON limpa
    registros: list[dict[str, Any]] = []
    colunas_destino = list(COLUNAS_MAP.values())
    for row in df_valido[colunas_destino].to_dict(orient="records"):
        limpo = {}
        for k, v in row.items():
            if v is None or (isinstance(v, float) and (math.isnan(v) or math.isinf(v))):
                limpo[k] = None
            elif pd.isna(v):
                limpo[k] = None
            else:
                limpo[k] = v
        registros.append(limpo)

    return registros, total_lido, invalidos


def enviar_em_lotes(
    supabase: Client,
    registros: list[dict[str, Any]],
    tamanho_lote: int = 1000,
) -> tuple[int, int, list[str]]:
    """Executa upsert em lotes com retry exponencial para máxima confiabilidade."""
    total = len(registros)
    enviados = 0
    erros = 0
    mensagens_erro: list[str] = []

    total_lotes = math.ceil(total / tamanho_lote) if total else 0

    for idx in range(0, total, tamanho_lote):
        lote_num = (idx // tamanho_lote) + 1
        lote = registros[idx : idx + tamanho_lote]

        sucesso = False
        ultimo_erro = ""
        for tentativa in range(1, 4):
            try:
                supabase.table("cad_produtos").upsert(lote, on_conflict="codigo").execute()
                enviados += len(lote)
                sucesso = True
                break
            except Exception as exc:  # noqa: BLE001
                ultimo_erro = str(exc)
                espera = 2**tentativa
                print(
                    f"[ETL] Erro no lote {lote_num}/{total_lotes} (tentativa {tentativa}/3): "
                    f"{ultimo_erro}. Aguardando {espera}s..."
                )
                time.sleep(espera)

        if not sucesso:
            erros += len(lote)
            mensagens_erro.append(f"Lote {lote_num}: {ultimo_erro}")
        else:
            pct = (enviados / total) * 100 if total else 100.0
            print(f"[ETL] Lote {lote_num:>3}/{total_lotes} enviado ({enviados:,}/{total:,} - {pct:5.1f}%)")

    return enviados, erros, mensagens_erro


def registrar_log_carga(
    supabase: Client,
    arquivo: str,
    aba: str,
    total_lido: int,
    total_enviado: int,
    total_erros: int,
    duracao_segundos: float,
    status: str,
    mensagem: str,
) -> None:
    payload = {
        "arquivo": arquivo,
        "aba": aba,
        "total_lido": total_lido,
        "total_enviado": total_enviado,
        "total_erros": total_erros,
        "duracao_segundos": round(duracao_segundos, 2),
        "status": status,
        "mensagem": mensagem[:1000],
    }
    try:
        supabase.table("op_cargas_log").insert(payload).execute()
        print("[ETL] Log de auditoria registrado em 'op_cargas_log'.")
    except Exception as exc:  # noqa: BLE001
        print(f"[ETL] Aviso: não foi possível gravar em 'op_cargas_log': {exc}")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Lakan OS - Importação ETL do Cadastro Padronizado de Varejo para o Supabase"
    )
    parser.add_argument(
        "--arquivo",
        default=os.getenv("EXCEL_PATH", str(PROJECT_ROOT / "cadastro_padronizado_varejo-v2.xlsx")),
        help="Caminho da planilha .xlsx ou arquivo .zip contendo a planilha.",
    )
    parser.add_argument(
        "--aba",
        default=os.getenv("EXCEL_SHEET", "Cadastro Padronizado"),
        help="Nome da aba do Excel (padrão: 'Cadastro Padronizado').",
    )
    parser.add_argument(
        "--lote",
        type=int,
        default=int(os.getenv("ETL_BATCH_SIZE", "1000")),
        help="Quantidade de registros por upsert (padrão: 1000).",
    )
    parser.add_argument(
        "--manter-margem-bruta",
        action="store_true",
        help="Desativa a conversão automática de margem decimal (ex.: 0.25 -> 25.0).",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Valida e transforma a planilha sem gravar no Supabase.",
    )
    return parser.parse_args()


def main() -> int:
    # Carrega variáveis do .env da raiz e fallback em etl/.env
    load_dotenv(PROJECT_ROOT / ".env")
    load_dotenv(Path(__file__).resolve().parent / ".env")

    args = parse_args()
    inicio = time.perf_counter()

    caminho = Path(args.arquivo)
    if not caminho.is_absolute():
        caminho = (PROJECT_ROOT / caminho).resolve()

    print("=" * 72)
    print("LAKAN OS - Pipeline ETL | Cadastro Padronizado Varejo")
    print("=" * 72)
    print(f"[ETL] Origem : {caminho}")
    print(f"[ETL] Aba    : {args.aba}")
    print(f"[ETL] Lote   : {args.lote} registros/upsert")

    try:
        df, nome_origem = carregar_planilha(caminho, args.aba)
        print(f"[ETL] Linhas lidas do Excel: {len(df):,}")

        registros, total_lido, invalidos = transformar_dataframe(
            df, manter_margem_bruta=args.manter_margem_bruta
        )
        print(f"[ETL] Registros válidos prontos para upsert: {len(registros):,} (ignorados: {invalidos})")

        if args.dry_run:
            duracao = time.perf_counter() - inicio
            print(f"[ETL] DRY-RUN concluído em {duracao:.2f}s. Amostra dos 2 primeiros registros:")
            for item in registros[:2]:
                print(" ", item)
            return 0

        supabase_url = os.getenv("SUPABASE_URL") or os.getenv("VITE_SUPABASE_URL")
        service_key = os.getenv("SUPABASE_SERVICE_ROLE_KEY")

        if not supabase_url or not service_key:
            print(
                "[ETL] ERRO: Defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no arquivo .env na raiz do projeto.",
                file=sys.stderr,
            )
            return 1

        supabase = create_client(supabase_url, service_key)

        enviados, erros_envio, msgs_erro = enviar_em_lotes(
            supabase, registros, tamanho_lote=max(1, args.lote)
        )
        duracao = time.perf_counter() - inicio
        total_erros = invalidos + erros_envio

        if erros_envio == 0:
            status = "sucesso"
            mensagem = f"Carga concluída: {enviados:,} SKUs atualizados em {duracao:.2f}s."
        elif enviados > 0:
            status = "parcial"
            mensagem = f"Carga parcial: {enviados:,} enviados, {erros_envio:,} falhas. {' | '.join(msgs_erro)}"
        else:
            status = "erro"
            mensagem = f"Falha total na carga. {' | '.join(msgs_erro)}"

        registrar_log_carga(
            supabase=supabase,
            arquivo=nome_origem,
            aba=args.aba,
            total_lido=total_lido,
            total_enviado=enviados,
            total_erros=total_erros,
            duracao_segundos=duracao,
            status=status,
            mensagem=mensagem,
        )

        print("-" * 72)
        print(f"[ETL] Status : {status.upper()}")
        print(f"[ETL] Resumo : {mensagem}")
        print("=" * 72)
        return 0 if status in {"sucesso", "parcial"} else 1

    except Exception as exc:  # noqa: BLE001
        duracao = time.perf_counter() - inicio
        print(f"[ETL] FALHA CRÍTICA ({duracao:.2f}s): {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
