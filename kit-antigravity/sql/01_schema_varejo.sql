-- ============================================================================
-- TalaCore ERP — Schema PostgreSQL / Supabase
-- ============================================================================

-- 1. EXTENSÕES DE BUSCA RÁPIDA (PADRÃO ERP)
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;

-- Função imutável para normalizar texto em índices
CREATE OR REPLACE FUNCTION f_unaccent(text)
RETURNS text AS $$
  SELECT unaccent($1);
$$ LANGUAGE sql IMMUTABLE PARALLEL SAFE;

-- 2. TABELA MESTRE DE PRODUTOS (28.823 SKUs)
CREATE TABLE IF NOT EXISTS public.cad_produtos (
    codigo              BIGINT PRIMARY KEY,
    ean                 TEXT,
    descricao           TEXT NOT NULL,
    descr_pdv           TEXT,
    marca               TEXT NOT NULL DEFAULT 'Sem Marca',
    dpto                TEXT NOT NULL,
    grupo               TEXT NOT NULL,
    subgrupo            TEXT NOT NULL,
    unidade             TEXT DEFAULT 'UN',
    peso_liq            NUMERIC(10,3) DEFAULT 0,
    pr_venda            NUMERIC(12,2) DEFAULT 0,
    custo_empresa       NUMERIC(12,4) DEFAULT 0,
    margem              NUMERIC(8,2)  DEFAULT 0,
    pr_sug              NUMERIC(12,2) DEFAULT 0,
    pr_min              NUMERIC(12,2) DEFAULT 0,
    ult_comp            DATE,
    fornec              TEXT,
    status_classif      TEXT,
    atualizado_em       TIMESTAMPTZ DEFAULT NOW(),
    busca_norm          TEXT GENERATED ALWAYS AS (
        lower(f_unaccent(
            coalesce(codigo::text, '') || ' ' ||
            coalesce(ean, '') || ' ' ||
            coalesce(descricao, '') || ' ' ||
            coalesce(marca, '')
        ))
    ) STORED
);

-- Índices de alta performance
CREATE INDEX IF NOT EXISTS idx_prod_ean        ON public.cad_produtos (ean);
CREATE INDEX IF NOT EXISTS idx_prod_dpto       ON public.cad_produtos (dpto, grupo, subgrupo);
CREATE INDEX IF NOT EXISTS idx_prod_marca      ON public.cad_produtos (marca);
CREATE INDEX IF NOT EXISTS idx_prod_busca_trgm ON public.cad_produtos USING gin (busca_norm gin_trgm_ops);

-- 3. MÓDULO OPERACIONAL: LISTAS, CONTAGENS E PEDIDOS DE REBAIXA
CREATE TABLE IF NOT EXISTS public.op_listas (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    titulo          TEXT NOT NULL,
    tipo            TEXT NOT NULL CHECK (tipo IN ('contagem', 'rebaixa', 'orcamento', 'auditoria')),
    loja            TEXT DEFAULT 'Loja Principal',
    status          TEXT NOT NULL DEFAULT 'aberta' CHECK (status IN ('aberta', 'enviada', 'concluida', 'cancelada')),
    observacao      TEXT,
    criado_por      UUID REFERENCES auth.users(id) DEFAULT auth.uid(),
    criado_em       TIMESTAMPTZ DEFAULT NOW(),
    atualizado_em   TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.op_lista_itens (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lista_id                UUID NOT NULL REFERENCES public.op_listas(id) ON DELETE CASCADE,
    produto_codigo          BIGINT NOT NULL REFERENCES public.cad_produtos(codigo),
    quantidade              NUMERIC(12,3) NOT NULL DEFAULT 1,
    preco_atual             NUMERIC(12,2),
    preco_sugerido_rebaixa  NUMERIC(12,2),
    motivo_rebaixa          TEXT,
    data_validade           DATE,
    observacao              TEXT,
    adicionado_em           TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (lista_id, produto_codigo)
);

-- Log de cargas do Excel
CREATE TABLE IF NOT EXISTS public.op_cargas_log (
    id              BIGSERIAL PRIMARY KEY,
    arquivo         TEXT NOT NULL,
    total_linhas    INT NOT NULL,
    executado_em    TIMESTAMPTZ DEFAULT NOW()
);

-- 4. RPC DE BUSCA ULTRA-RÁPIDA (CÓDIGO, EAN, DESCRIÇÃO E FILTROS)
CREATE OR REPLACE FUNCTION public.buscar_produtos(
    termo       TEXT DEFAULT '',
    p_dpto      TEXT DEFAULT NULL,
    p_grupo     TEXT DEFAULT NULL,
    p_marca     TEXT DEFAULT NULL,
    p_limite    INT  DEFAULT 50
)
RETURNS TABLE (
    codigo          BIGINT,
    ean             TEXT,
    descricao       TEXT,
    descr_pdv       TEXT,
    marca           TEXT,
    dpto            TEXT,
    grupo           TEXT,
    subgrupo        TEXT,
    unidade         TEXT,
    pr_venda        NUMERIC,
    custo_empresa   NUMERIC,
    margem          NUMERIC,
    ult_comp        DATE
) AS $$
DECLARE
    t_norm TEXT := lower(f_unaccent(trim(coalesce(termo, ''))));
BEGIN
    RETURN QUERY
    SELECT
        p.codigo, p.ean, p.descricao, p.descr_pdv, p.marca,
        p.dpto, p.grupo, p.subgrupo, p.unidade,
        p.pr_venda, p.custo_empresa, p.margem, p.ult_comp
    FROM public.cad_produtos p
    WHERE
        (p_dpto  IS NULL OR p.dpto  = p_dpto)
        AND (p_grupo IS NULL OR p.grupo = p_grupo)
        AND (p_marca IS NULL OR p.marca = p_marca)
        AND (
            t_norm = ''
            OR p.codigo::text = t_norm
            OR p.ean = t_norm
            OR p.busca_norm LIKE '%' || replace(t_norm, ' ', '%') || '%'
        )
    ORDER BY
        (p.codigo::text = t_norm OR p.ean = t_norm) DESC,
        p.ult_comp DESC NULLS LAST,
        p.descricao ASC
    LIMIT p_limite;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- 5. SEGURANÇA (ROW LEVEL SECURITY — EXIGE LOGIN AUTENTICADO)
ALTER TABLE public.cad_produtos   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.op_listas      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.op_lista_itens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.op_cargas_log  ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Autenticados leem produtos"
    ON public.cad_produtos FOR SELECT
    TO authenticated USING (true);

CREATE POLICY "Autenticados gerenciam listas"
    ON public.op_listas FOR ALL
    TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Autenticados gerenciam itens de listas"
    ON public.op_lista_itens FOR ALL
    TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Autenticados leem log de cargas"
    ON public.op_cargas_log FOR SELECT
    TO authenticated USING (true);
