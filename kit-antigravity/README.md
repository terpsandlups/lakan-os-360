# TalaCore ERP — Consulta de Produtos, Contagens e Rebaixas

Aplicação web profissional para consulta ultra-rápida de cadastro de varejo (28.823 SKUs), contagens de estoque e pedidos de rebaixa.

## Como iniciar no Google Antigravity
1. Descompacte este kit em uma pasta local e abra a pasta no **Google Antigravity**.
2. Copie `.env.example` para `.env` e preencha suas credenciais do **Supabase**.
3. Execute `sql/01_schema_varejo.sql` no SQL Editor do Supabase.
4. Rode a carga inicial:
   ```bash
   pip install -r etl/requirements.txt
   python etl/importar_cadastro.py
   ```
5. Abra o arquivo `PROMPT_ANTIGRAVITY.md`, copie o prompt e cole no agente do Antigravity para gerar o frontend completo em `/frontend`.
