# Prompt Mestre — TalaCore ERP (Google Antigravity)

Cole o texto abaixo no chat do agente do Antigravity após abrir esta pasta:

---

Atue como Arquiteto de Software Sênior e Especialista em ERPs de Varejo Alimentar.
Os arquivos de banco (`sql/01_schema_varejo.sql`), ETL (`etl/importar_cadastro.py`) e a planilha base (`cadastro_padronizado_varejo-v2.xlsx`) já estão nesta pasta.

Agora construa o **Frontend completo do TalaCore** dentro da pasta `/frontend` em **React + Vite + Tailwind CSS + Lucide Icons + Supabase JS + html5-qrcode**, pronto para rodar em Desktop e Mobile:

1. **Autenticação:** Tela de Login limpa (e-mail e senha via Supabase Auth) com proteção de rotas.
2. **Layout Desktop:** Sidebar lateral estreita (icon-only com tooltips), barra de busca global com atalho `Ctrl + K` chamando a RPC `buscar_produtos`, tabela densa com ordenação, badges coloridos de margem e alerta visual para itens sem compra recente. Modo Dark/Light.
3. **Layout Mobile:** Cards limpos de fácil toque, busca fixa no topo e botão de **Leitor de Código de Barras pela Câmera (`html5-qrcode`)** que lê o EAN e abre o produto na hora.
4. **Filtros em Cascata:** Departamento > Grupo > Subgrupo > Marca + filtro rápido de itens ativos.
5. **Módulo de Contagens, Listas e Pedidos de Rebaixa (Gaveta Lateral + Página Dedicada):**
   - Botão `+` em cada produto para adicionar à lista ativa com quantidade.
   - No modo **Pedido de Rebaixa**, informar: `quantidade`, `preço sugerido de rebaixa`, `data de validade` e `motivo` (`Validade Próxima`, `Avaria`, `Giro Baixo`).
   - **Cálculo em tempo real:** nova margem projetada `(preco_rebaixa - custo_empresa) / preco_rebaixa` e impacto total.
   - Salvar/carregar listas no Supabase (`op_listas` e `op_lista_itens`).
   - Botões de exportação rápida: **Copiar resumo formatado para WhatsApp** e **Exportar CSV**.
6. Instale as dependências (`npm install`), valide o build (`npm run build`) garantindo zero erros e inicialize o repositório Git (`git init`).
