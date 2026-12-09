# Lakan OS — ERP de Consulta Ultra-Rápida, Contagens e Pedidos de Rebaixa

Sistema web corporativo para operação de varejo alimentar (~28.823+ SKUs), projetado para **consultas abaixo de 50 ms**, gestão de contagens de estoque, simulação financeira de **pedidos de rebaixa em tempo real** e leitura de **código de barras (EAN) pela câmera** no chão de loja.

---

## Arquitetura do Projeto

```text
lakan-os-360/
├── sql/
│   └── 01_schema_varejo.sql       # Schema PostgreSQL/Supabase, índices GIN trigram, RPCs e RLS
├── etl/
│   ├── importar_cadastro.py       # Pipeline Python (.xlsx ou .zip) com upsert em lotes de 1.000
│   └── requirements.txt           # Dependências Python (Pandas, OpenPyXL, Supabase, dotenv)
├── frontend/
│   ├── src/
│   │   ├── components/            # Login, Sidebar, Filtros Cascata, Tabela/Cards, Scanner EAN, Gaveta e Listas
│   │   ├── services/              # Camada de acesso às RPCs e tabelas Supabase (+ Modo Demo)
│   │   ├── lib/                   # Cliente Supabase, formatadores BRL, margem projetada, WhatsApp & CSV
│   │   └── types/                 # Tipagem TypeScript completa do ERP
│   ├── public/_redirects          # Roteamento SPA para Netlify
│   └── vercel.json                # Roteamento SPA para Vercel
├── .env.example                   # Modelo de variáveis de ambiente
└── .gitignore
```

---

## Recursos Criados no Banco de Dados (`sql/01_schema_varejo.sql`)

| Recurso | Descrição |
| --- | --- |
| **Extensões** | `pg_trgm`, `unaccent`, `pgcrypto` + função imutável `public.f_unaccent(text)` |
| **`cad_produtos`** | Catálogo mestre (`codigo` PK, `ean`, `descricao`, `marca`, hierarquia `dpto/grupo/subgrupo`, preços, `custo_empresa`, `margem`, `ult_comp`, `fornec`) + coluna gerada `busca_norm` indexada com **`GIN (gin_trgm_ops)`** |
| **`op_listas`** | Cabeçalho de listas operacionais (`contagem`, `rebaixa`, `orcamento`, `auditoria`) com status (`aberta`, `enviada`, `concluida`, `cancelada`) |
| **`op_lista_itens`** | Itens vinculados às listas com quantidade, preço atual, preço sugerido de rebaixa, validade e motivo |
| **`op_cargas_log`** | Auditoria de todas as importações ETL executadas |
| **RPC `buscar_produtos`** | Busca exata prioritária por `codigo`/`ean` seguida de busca parcial normalizada multi-palavra em `busca_norm`, ordenada por `ult_comp DESC NULLS LAST` |
| **RPC `listar_filtros_cascata`** | Carrega opções distintas em cascata (`Departamento > Grupo > Subgrupo > Marca`) diretamente no banco |
| **RPC `resumo_catalogo`** | KPIs executivos do catálogo (total de SKUs, ativos, sem compra, com EAN, margem média) |
| **Segurança (RLS)** | Ativo em todas as tabelas; acesso bloqueado para `anon` (protegendo `custo_empresa` e `margem`) e liberado somente para `authenticated` |

---

## Passo a Passo: Banco de Dados, Variáveis e Carga Inicial

### 1. Criar o banco no Supabase
1. Acesse seu projeto no [Supabase](https://supabase.com/dashboard) → **SQL Editor** → **New query**.
2. Cole todo o conteúdo de [`sql/01_schema_varejo.sql`](sql/01_schema_varejo.sql) e clique em **Run**.
3. Crie o primeiro usuário operador em **Authentication → Users → Add user** (e-mail e senha).

### 2. Configurar as variáveis de ambiente (`.env`)
Copie o modelo e preencha suas chaves (encontradas em **Project Settings → API** no Supabase):

```bash
cp .env.example .env
cp .env.example frontend/.env
```

Preencha:
- **Na raiz (`.env` — usado pelo ETL Python):**
  - `SUPABASE_URL`
  - `SUPABASE_SERVICE_ROLE_KEY` *(chave secreta — nunca use no frontend)*
- **Em `frontend/.env` (usado pelo React/Vite):**
  - `VITE_SUPABASE_URL`
  - `VITE_SUPABASE_ANON_KEY`

### 3. Importar a planilha `.xlsx` ou `.zip` (ETL em lotes de 1.000)

Coloque `cadastro_padronizado_varejo-v2.xlsx` (ou o arquivo `.zip` contendo a planilha) na raiz do projeto e execute:

```bash
# Se ainda não criou o ambiente virtual Python:
python3 -m venv etl/.venv
etl/.venv/bin/pip install -r etl/requirements.txt

# Opcional: validar a planilha/zip sem gravar no banco (--dry-run)
etl/.venv/bin/python etl/importar_cadastro.py --arquivo cadastro_padronizado_varejo-v2.xlsx --dry-run

# Carga real a partir do .xlsx (upsert de 1.000 em 1.000 linhas + log em op_cargas_log)
etl/.venv/bin/python etl/importar_cadastro.py --arquivo cadastro_padronizado_varejo-v2.xlsx

# Ou carga direta a partir de um arquivo .zip contendo a planilha:
etl/.venv/bin/python etl/importar_cadastro.py --arquivo seu_pacote.zip
```

> **Windows (PowerShell):** substitua `etl/.venv/bin/python` por `etl\.venv\Scripts\python.exe`.

### 4. Executar o Frontend localmente

```bash
cd frontend
npm install
npm run dev
```

Acesse `http://localhost:5173` e entre com o usuário criado no Supabase Auth.
> **Dica:** Enquanto `frontend/.env` não estiver preenchido, a tela de login oferece um botão **Modo Demonstração** com dados simulados para explorar toda a interface imediatamente.

---

## Deploy em Produção (Vercel / Netlify)

### Vercel
- **Root Directory:** `frontend`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Environment Variables:** `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`

### Netlify
- **Base directory:** `frontend`
- **Build command:** `npm run build`
- **Publish directory:** `frontend/dist`
- **Environment Variables:** `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`
- *(O arquivo `frontend/public/_redirects` já garante o roteamento SPA e HTTPS para a câmera do leitor EAN).*
