import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Loader2,
  LogOut,
  Moon,
  PackageX,
  ScanLine,
  Search,
  ShoppingBasket,
  Sun,
  X,
} from 'lucide-react';
import { supabase } from './lib/supabase';
import { useDebounce } from './hooks/useDebounce';
import { useTheme } from './hooks/useTheme';
import {
  adicionarItemLista,
  atualizarItemLista,
  atualizarOpLista,
  buscarProdutos,
  buscarProdutosPaginado,
  carregarItensLista,
  criarOpLista,
  excluirOpLista,
  listarFiltrosCascata,
  listarOpListas,
  removerItemLista,
} from './services/erpService';
import type {
  ActiveTab,
  FiltrosCascata,
  FiltrosCatalogoState,
  MotivoRebaixa,
  OpLista,
  OpListaItem,
  Produto,
  SortDirection,
  SortField,
  TipoLista,
} from './types/erp';
import { LoginPage } from './components/LoginPage';
import { Sidebar } from './components/Sidebar';
import { CascadeFilters } from './components/CascadeFilters';
import { ProductTable } from './components/ProductTable';
import { ProductCardsMobile } from './components/ProductCardsMobile';
import { ProductDetailModal } from './components/ProductDetailModal';
import { BarcodeScannerModal } from './components/BarcodeScannerModal';
import { ListDrawer } from './components/ListDrawer';
import { ListsPage } from './components/ListsPage';
import { StatusPage } from './components/StatusPage';
import { playScanBeep, type QuickAddFeedback } from './components/QuickAddBar';
import { formatNumber, isPesavel } from './lib/formatters';

export default function App() {
  const { theme, toggleTheme } = useTheme();

  // Auth state
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(Boolean(supabase));
  const [demoMode, setDemoMode] = useState(false);
  const [passwordRecoveryMode, setPasswordRecoveryMode] = useState(false);

  // Navigation & UI overlays
  const [activeTab, setActiveTab] = useState<ActiveTab>('catalogo');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerTarget, setScannerTarget] = useState<'catalog' | 'list'>('catalog');
  const [scannerSessionCount, setScannerSessionCount] = useState(0);
  const [selectedProduto, setSelectedProduto] = useState<Produto | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Automatic +1 collector mode for Lists & Drawer
  const [autoAddMode, setAutoAddMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('lakan-os-auto-add');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [lastScanFeedback, setLastScanFeedback] = useState<QuickAddFeedback | null>(null);
  const [highlightedCodigo, setHighlightedCodigo] = useState<number | null>(null);

  const handleToggleAutoAddMode = useCallback((next: boolean) => {
    setAutoAddMode(next);
    try {
      localStorage.setItem('lakan-os-auto-add', String(next));
    } catch {
      // ignore storage errors
    }
  }, []);

  // Search & Catalog state
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const debouncedTerm = useDebounce(searchTerm, 180);
  const [filtros, setFiltros] = useState<FiltrosCatalogoState>({
    dpto: '',
    grupo: '',
    subgrupo: '',
    marca: '',
    unidade: '',
    apenasAtivos: false,
  });
  const [opcoesFiltros, setOpcoesFiltros] = useState<FiltrosCascata>({
    dptos: [],
    grupos: [],
    subgrupos: [],
    marcas: [],
  });
  const [loadingFiltros, setLoadingFiltros] = useState(false);

  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [totalProdutos, setTotalProdutos] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(100);
  const [loadingProdutos, setLoadingProdutos] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [sortField, setSortField] = useState<SortField>('ult_comp');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');

  // Lists & Rebaixa state
  const [listas, setListas] = useState<OpLista[]>([]);
  const [activeListaId, setActiveListaId] = useState<string | null>(null);
  const [activeItens, setActiveItens] = useState<OpListaItem[]>([]);

  // Refs & serialized queue for rapid barcode scans (prevents duplicate SKUs & stale state)
  const activeItensRef = useRef<OpListaItem[]>([]);
  const listasRef = useRef<OpLista[]>([]);
  const activeListaIdRef = useRef<string | null>(null);
  const addQueueRef = useRef<Promise<unknown>>(Promise.resolve());

  useEffect(() => {
    activeItensRef.current = activeItens;
  }, [activeItens]);

  useEffect(() => {
    listasRef.current = listas;
  }, [listas]);

  useEffect(() => {
    activeListaIdRef.current = activeListaId;
  }, [activeListaId]);

  const isAuthenticated = Boolean(session) || demoMode;

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 2800);
  }, []);

  // 1. Subscribe to Supabase Auth session
  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false);
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession);
      if (event === 'PASSWORD_RECOVERY') {
        setPasswordRecoveryMode(true);
      } else if (event === 'SIGNED_OUT') {
        setPasswordRecoveryMode(false);
      }
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  // 2. Global Ctrl+K / Cmd+K shortcut for search bar
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setActiveTab('catalogo');
        window.setTimeout(() => {
          searchInputRef.current?.focus();
          searchInputRef.current?.select();
        }, 30);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // 3. Load cascading filter options
  useEffect(() => {
    if (!isAuthenticated) return;
    let active = true;
    setLoadingFiltros(true);

    listarFiltrosCascata(filtros.dpto, filtros.grupo, filtros.subgrupo, demoMode)
      .then((res) => {
        if (active) setOpcoesFiltros(res);
      })
      .catch(() => {
        // Falha silenciosa se o banco ainda estiver vazio
      })
      .finally(() => {
        if (active) setLoadingFiltros(false);
      });

    return () => {
      active = false;
    };
  }, [isAuthenticated, demoMode, filtros.dpto, filtros.grupo, filtros.subgrupo]);

  // Reset to page 1 when search, filters, sorting, or pageSize change
  useEffect(() => {
    setPage(1);
  }, [debouncedTerm, filtros, sortField, sortDir, pageSize]);

  // 4. Query products with real server-side pagination & sorting across all 28k+ SKUs
  useEffect(() => {
    if (!isAuthenticated) return;
    let active = true;
    setLoadingProdutos(true);
    setSearchError(null);

    buscarProdutosPaginado({
      termo: debouncedTerm,
      filtros,
      sortField,
      sortDir,
      limite: pageSize,
      offset: (page - 1) * pageSize,
      demoMode,
    })
      .then((res) => {
        if (!active) return;
        setProdutos(res.produtos);
        setTotalProdutos(res.total);
      })
      .catch((err) => {
        if (!active) return;
        setSearchError(err instanceof Error ? err.message : 'Falha na busca.');
      })
      .finally(() => {
        if (active) setLoadingProdutos(false);
      });

    return () => {
      active = false;
    };
  }, [isAuthenticated, demoMode, debouncedTerm, filtros, sortField, sortDir, page, pageSize]);

  // 5. Load saved operational lists
  const reloadListas = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const data = await listarOpListas(demoMode);
      setListas(data);
      setActiveListaId((prev) => {
        if (prev && data.some((l) => l.id === prev)) return prev;
        return data[0]?.id ?? null;
      });
    } catch {
      // ignore initial load error if tables aren't created yet
    }
  }, [isAuthenticated, demoMode]);

  useEffect(() => {
    void reloadListas();
  }, [reloadListas]);

  // 6. Load items of active list
  useEffect(() => {
    if (!isAuthenticated || !activeListaId) {
      setActiveItens([]);
      return;
    }
    let active = true;
    carregarItensLista(activeListaId, demoMode)
      .then((items) => {
        if (active) setActiveItens(items);
      })
      .catch((err) => {
        showToast(err instanceof Error ? err.message : 'Erro ao carregar itens da lista.');
      });

    return () => {
      active = false;
    };
  }, [isAuthenticated, demoMode, activeListaId, showToast]);

  const activeLista = useMemo(
    () => listas.find((l) => l.id === activeListaId) ?? null,
    [listas, activeListaId]
  );

  const addedCodes = useMemo(
    () => new Set(activeItens.map((item) => item.produto_codigo)),
    [activeItens]
  );

  const totalPages = Math.max(1, Math.ceil(totalProdutos / pageSize));
  const rangeStart = totalProdutos === 0 ? 0 : (page - 1) * pageSize + 1;
  const rangeEnd = Math.min(page * pageSize, totalProdutos);

  // Server already sorts across the full 28k+ dataset
  const sortedProdutos = produtos;

  function handleSort(field: SortField) {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(field === 'descricao' || field === 'marca' ? 'asc' : 'desc');
    }
  }

  // Ensure an active list exists before adding an item (ref-safe for rapid scans)
  const ensureActiveLista = useCallback(async (): Promise<OpLista> => {
    const currentId = activeListaIdRef.current;
    const existingLista = listasRef.current.find((l) => l.id === currentId);
    if (existingLista) return existingLista;

    const nova = await criarOpLista(
      {
        titulo: `Contagem ${new Date().toLocaleDateString('pt-BR')}`,
        tipo: 'contagem',
        loja: 'Loja 01',
      },
      demoMode
    );
    listasRef.current = [nova, ...listasRef.current];
    activeListaIdRef.current = nova.id;
    setListas(listasRef.current);
    setActiveListaId(nova.id);
    return nova;
  }, [demoMode]);

  const enqueueListAdd = useCallback(
    (params: {
      produto: Produto;
      quantidade: number;
      preco_sugerido_rebaixa?: number | null;
      motivo_rebaixa?: MotivoRebaixa | null;
      data_validade?: string | null;
      observacao?: string | null;
      silentToast?: boolean;
    }): Promise<QuickAddFeedback | null> => {
      const task = addQueueRef.current
        .catch(() => null)
        .then(async (): Promise<QuickAddFeedback | null> => {
          try {
            const targetLista = await ensureActiveLista();
            const currentItems = activeItensRef.current;
            const existing = currentItems.find(
              (i) => i.produto_codigo === params.produto.codigo
            );
            const unitLabel = isPesavel(params.produto.unidade) ? 'KG' : 'UN';

            // Sempre soma a quantidade quando o SKU já existe na lista (10 bipes iguais = 1 SKU com qtd 10)
            if (existing) {
              const nextQty = Number((existing.quantidade + params.quantidade).toFixed(3));
              const updates: Partial<
                Pick<
                  OpListaItem,
                  | 'quantidade'
                  | 'preco_sugerido_rebaixa'
                  | 'motivo_rebaixa'
                  | 'data_validade'
                  | 'observacao'
                >
              > = { quantidade: nextQty };

              if (params.preco_sugerido_rebaixa !== undefined) {
                updates.preco_sugerido_rebaixa = params.preco_sugerido_rebaixa;
              }
              if (params.motivo_rebaixa !== undefined) {
                updates.motivo_rebaixa = params.motivo_rebaixa;
              }
              if (params.data_validade !== undefined) {
                updates.data_validade = params.data_validade;
              }
              if (params.observacao !== undefined) {
                updates.observacao = params.observacao;
              }

              await atualizarItemLista(existing.id, updates, demoMode);
              const updatedItem: OpListaItem = { ...existing, ...updates };
              // Move o SKU atualizado para o topo da lista para visualização imediata
              const nextList = [
                updatedItem,
                ...currentItems.filter((i) => i.id !== existing.id),
              ];
              activeItensRef.current = nextList;
              setActiveItens(nextList);

              const feedback: QuickAddFeedback = {
                codigo: params.produto.codigo,
                descricao: params.produto.descricao,
                quantidadeTotal: nextQty,
                unidade: unitLabel,
                delta: params.quantidade,
                timestamp: Date.now(),
              };
              setLastScanFeedback(feedback);
              setHighlightedCodigo(params.produto.codigo);
              window.setTimeout(() => {
                setHighlightedCodigo((prev) =>
                  prev === params.produto.codigo ? null : prev
                );
              }, 1400);

              if (!params.silentToast) {
                showToast(
                  `${params.produto.descricao} — Qtd: ${nextQty} ${unitLabel}`
                );
              }
              return feedback;
            }

            const defaultRebaixa =
              targetLista.tipo === 'rebaixa'
                ? (params.preco_sugerido_rebaixa ??
                  params.produto.pr_min ??
                  (params.produto.pr_venda
                    ? Number((params.produto.pr_venda * 0.85).toFixed(2))
                    : null))
                : null;

            const added = await adicionarItemLista(
              {
                lista_id: targetLista.id,
                produto: params.produto,
                quantidade: params.quantidade,
                preco_sugerido_rebaixa: defaultRebaixa,
                motivo_rebaixa:
                  targetLista.tipo === 'rebaixa'
                    ? (params.motivo_rebaixa ?? 'Validade Próxima')
                    : null,
                data_validade: params.data_validade ?? null,
                observacao: params.observacao ?? null,
              },
              demoMode
            );

            const nextList = [added, ...currentItems];
            activeItensRef.current = nextList;
            setActiveItens(nextList);

            const nextListas = listasRef.current.map((l) =>
              l.id === targetLista.id
                ? { ...l, itens_count: nextList.length, atualizado_em: new Date().toISOString() }
                : l
            );
            listasRef.current = nextListas;
            setListas(nextListas);

            const feedback: QuickAddFeedback = {
              codigo: params.produto.codigo,
              descricao: params.produto.descricao,
              quantidadeTotal: added.quantidade,
              unidade: unitLabel,
              delta: params.quantidade,
              timestamp: Date.now(),
            };
            setLastScanFeedback(feedback);
            setHighlightedCodigo(params.produto.codigo);
            window.setTimeout(() => {
              setHighlightedCodigo((prev) =>
                prev === params.produto.codigo ? null : prev
              );
            }, 1400);

            if (!params.silentToast) {
              showToast(`Adicionado: ${params.produto.descricao}`);
            }
            return feedback;
          } catch (err) {
            showToast(err instanceof Error ? err.message : 'Erro ao adicionar item.');
            return null;
          }
        });

      addQueueRef.current = task;
      return task;
    },
    [demoMode, ensureActiveLista, showToast]
  );

  async function handleAddToLista(params: {
    produto: Produto;
    quantidade: number;
    preco_sugerido_rebaixa?: number | null;
    motivo_rebaixa?: MotivoRebaixa | null;
    data_validade?: string | null;
    observacao?: string | null;
  }) {
    await enqueueListAdd(params);
  }

  async function handleQuickAdd(produto: Produto, quantidade = 1): Promise<QuickAddFeedback | null> {
    return enqueueListAdd({ produto, quantidade, silentToast: activeTab === 'listas' || drawerOpen });
  }

  async function handleCreateLista(payload: {
    titulo: string;
    tipo: TipoLista;
    loja?: string;
    observacao?: string;
  }) {
    try {
      const nova = await criarOpLista(payload, demoMode);
      listasRef.current = [nova, ...listasRef.current];
      activeListaIdRef.current = nova.id;
      activeItensRef.current = [];
      setListas(listasRef.current);
      setActiveListaId(nova.id);
      setActiveItens([]);
      showToast(`Lista "${nova.titulo}" criada`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao criar lista.');
    }
  }

  async function handleUpdateLista(
    listaId: string,
    updates: Partial<Pick<OpLista, 'titulo' | 'tipo' | 'loja' | 'status' | 'observacao'>>
  ) {
    try {
      const updated = await atualizarOpLista(listaId, updates, demoMode);
      setListas((prev) => prev.map((l) => (l.id === listaId ? { ...l, ...updated } : l)));
      showToast('Lista atualizada.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao atualizar lista.');
    }
  }

  async function handleDeleteLista(listaId: string) {
    try {
      await excluirOpLista(listaId, demoMode);
      const remaining = listas.filter((l) => l.id !== listaId);
      setListas(remaining);
      if (activeListaId === listaId) {
        setActiveListaId(remaining[0]?.id ?? null);
      }
      showToast('Lista excluída.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao excluir lista.');
    }
  }

  async function handleUpdateItem(
    itemId: string,
    updates: Partial<
      Pick<
        OpListaItem,
        'quantidade' | 'preco_sugerido_rebaixa' | 'motivo_rebaixa' | 'data_validade' | 'observacao'
      >
    >
  ) {
    try {
      await atualizarItemLista(itemId, updates, demoMode);
      const next = activeItensRef.current.map((i) =>
        i.id === itemId ? { ...i, ...updates } : i
      );
      activeItensRef.current = next;
      setActiveItens(next);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao salvar alteração.');
    }
  }

  async function handleRemoveItem(itemId: string) {
    try {
      await removerItemLista(itemId, demoMode);
      const next = activeItensRef.current.filter((i) => i.id !== itemId);
      activeItensRef.current = next;
      setActiveItens(next);
      if (activeListaIdRef.current) {
        const nextListas = listasRef.current.map((l) =>
          l.id === activeListaIdRef.current ? { ...l, itens_count: next.length } : l
        );
        listasRef.current = nextListas;
        setListas(nextListas);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao remover item.');
    }
  }

  // Handle Barcode Scanner result (Catalog lookup OR List +1 collector mode)
  const handleBarcodeScan = useCallback(
    async (ean: string) => {
      const clean = ean.trim();
      if (!clean) return;

      if (scannerTarget === 'list') {
        try {
          const res = await buscarProdutos(
            clean,
            { dpto: '', grupo: '', subgrupo: '', marca: '', unidade: '', apenasAtivos: false },
            5,
            demoMode
          );
          const exact =
            res.produtos.find((p) => p.ean === clean || String(p.codigo) === clean) ??
            res.produtos[0];

          if (!exact) {
            playScanBeep(false);
            showToast(`Código ${clean} não encontrado`);
            return;
          }

          if (autoAddMode) {
            const fb = await enqueueListAdd({ produto: exact, quantidade: 1, silentToast: true });
            if (fb) {
              setScannerSessionCount((c) => c + 1);
            }
          } else {
            setScannerOpen(false);
            setSelectedProduto(exact);
          }
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Erro ao consultar código.');
        }
        return;
      }

      setScannerOpen(false);
      setActiveTab('catalogo');
      setSearchTerm(clean);
      try {
        const res = await buscarProdutos(
          clean,
          { dpto: '', grupo: '', subgrupo: '', marca: '', unidade: '', apenasAtivos: false },
          10,
          demoMode
        );
        setProdutos(res.produtos);
        if (res.produtos.length > 0) {
          setSelectedProduto(res.produtos[0]);
          showToast(`Código ${clean} localizado`);
        } else {
          showToast(`Nenhum produto encontrado para ${clean}`);
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Erro ao consultar EAN.');
      }
    },
    [autoAddMode, demoMode, enqueueListAdd, scannerTarget, showToast]
  );

  const openListScanner = useCallback(() => {
    setScannerTarget('list');
    setScannerSessionCount(0);
    setScannerOpen(true);
  }, []);

  async function handleLogout() {
    if (demoMode) {
      setDemoMode(false);
      return;
    }
    if (supabase) {
      await supabase.auth.signOut();
    }
  }

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-surface-950">
        <Loader2 className="h-7 w-7 animate-spin text-emerald-500" />
      </div>
    );
  }

  if (!isAuthenticated || passwordRecoveryMode) {
    return (
      <LoginPage
        theme={theme}
        onToggleTheme={toggleTheme}
        onEnterDemo={() => setDemoMode(true)}
        initialMode={passwordRecoveryMode ? 'reset' : 'login'}
        onPasswordUpdated={() => {
          setPasswordRecoveryMode(false);
          showToast('Senha atualizada com sucesso.');
        }}
      />
    );
  }

  const userEmail = demoMode ? 'modo-demo@lakan.local' : (session?.user?.email ?? 'Operador');
  const rawFullName = session?.user?.user_metadata?.full_name;
  const userName = demoMode
    ? 'Modo Demo'
    : typeof rawFullName === 'string' && rawFullName.trim()
      ? rawFullName.trim()
      : undefined;

  return (
    <div className="flex min-h-screen w-full overflow-x-clip bg-slate-50 text-slate-900 dark:bg-surface-950 dark:text-slate-100">
      {/* Sidebar (Desktop Narrow Icon-Only + Mobile Bottom Nav) */}
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        activeListCount={activeItens.length}
        onOpenDrawer={() => setDrawerOpen(true)}
        theme={theme}
        onToggleTheme={toggleTheme}
        userEmail={userEmail}
        userName={userName}
        onLogout={() => void handleLogout()}
      />

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col pb-20 md:pb-0">
        {/* Sticky Top Header with Ctrl+K Global Search + Barcode Scanner */}
        <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 px-4 py-2.5 backdrop-blur-md sm:px-6 dark:border-white/[0.08] dark:bg-surface-900/95">
          <div className="mx-auto flex w-full min-w-0 max-w-[1520px] items-center gap-2.5">
            {/* Search Input */}
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchTerm}
                onFocus={() => {
                  if (activeTab !== 'catalogo') setActiveTab('catalogo');
                }}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  if (activeTab !== 'catalogo') setActiveTab('catalogo');
                }}
                placeholder="Buscar por código, EAN, descrição ou marca..."
                className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50/80 pl-9 pr-20 text-xs text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-slate-400 focus:bg-white focus:ring-2 focus:ring-slate-400/15 sm:text-sm dark:border-white/[0.1] dark:bg-surface-950 dark:text-white dark:focus:border-slate-500 dark:focus:ring-white/10"
              />
              <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1.5">
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm('')}
                    className="rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-surface-800 dark:hover:text-white"
                    title="Limpar busca"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
                <kbd className="hidden rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-400 sm:inline-block dark:border-white/[0.1] dark:bg-surface-850">
                  Ctrl K
                </kbd>
              </div>
            </div>

            {/* Camera Barcode Scanner Button */}
            <button
              type="button"
              onClick={() => {
                setScannerTarget(activeTab === 'listas' ? 'list' : 'catalog');
                setScannerSessionCount(0);
                setScannerOpen(true);
              }}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white transition hover:bg-emerald-500"
              title="Ler código de barras pela câmera"
            >
              <ScanLine className="h-4 w-4" />
              <span className="hidden sm:inline">Ler EAN</span>
            </button>

            {/* Active List Drawer Button (Desktop) */}
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="hidden h-9 shrink-0 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition hover:bg-slate-50 md:inline-flex dark:border-white/[0.1] dark:bg-surface-950 dark:text-slate-200 dark:hover:bg-surface-850"
            >
              <ShoppingBasket className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
              <span className="max-w-[150px] truncate">
                {activeLista ? activeLista.titulo : 'Lista ativa'}
              </span>
              <span className="flex h-5 min-w-[20px] items-center justify-center rounded-md bg-slate-100 px-1.5 font-mono text-[11px] font-semibold text-slate-700 dark:bg-white/[0.1] dark:text-slate-200">
                {activeItens.length}
              </span>
            </button>

            {/* Mobile Theme Toggle & Logout */}
            <button
              type="button"
              onClick={toggleTheme}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 md:hidden dark:border-white/[0.1] dark:bg-surface-950 dark:text-slate-300"
              title="Alternar tema"
              aria-label="Alternar tema"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:text-rose-600 md:hidden dark:border-white/[0.1] dark:bg-surface-950 dark:text-slate-300 dark:hover:text-rose-400"
              title={`Sair (${userEmail})`}
              aria-label="Sair da conta"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Demo Mode Banner */}
        {demoMode && (
          <div className="border-b border-amber-500/20 bg-amber-500/10 px-4 py-1.5 text-center text-xs font-medium text-amber-800 dark:text-amber-300">
            Ambiente de demonstração ativo.
          </div>
        )}

        {/* Workspace Container */}
        <main className="mx-auto w-full min-w-0 max-w-[1520px] flex-1 px-4 py-5 sm:px-6 sm:py-6">
          {activeTab === 'catalogo' && (
            <div className="space-y-3.5">
              {/* Cascade Filters */}
              <CascadeFilters
                opcoes={opcoesFiltros}
                filtros={filtros}
                loading={loadingFiltros}
                onChange={setFiltros}
              />

              {/* Results Status & Page Size Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 text-xs text-slate-500 dark:text-slate-400">
                <div className="flex items-center gap-2">
                  {loadingProdutos ? (
                    <span className="inline-flex items-center gap-1.5 font-medium text-slate-600 dark:text-slate-300">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Carregando catálogo...
                    </span>
                  ) : (
                    <span>
                      {totalProdutos > 0 ? (
                        <>
                          Exibindo{' '}
                          <strong className="font-mono font-semibold text-slate-900 tabular-nums dark:text-white">
                            {formatNumber(rangeStart)}–{formatNumber(rangeEnd)}
                          </strong>{' '}
                          de{' '}
                          <strong className="font-mono font-semibold text-slate-900 tabular-nums dark:text-white">
                            {formatNumber(totalProdutos)}
                          </strong>{' '}
                          {totalProdutos === 1 ? 'produto' : 'produtos'}
                        </>
                      ) : (
                        <>0 produtos</>
                      )}
                      {debouncedTerm ? (
                        <>
                          {' '}
                          para <span className="font-mono font-medium">"{debouncedTerm}"</span>
                        </>
                      ) : null}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <label className="hidden text-[11px] text-slate-400 sm:inline">Por página</label>
                  <select
                    value={pageSize}
                    onChange={(e) => setPageSize(Number(e.target.value))}
                    className="lakan-select !h-7 !w-auto !pr-7 text-[11px]"
                    aria-label="Itens por página"
                  >
                    <option value={50}>50</option>
                    <option value={100}>100</option>
                    <option value={250}>250</option>
                  </select>
                </div>
              </div>

              {/* Error State */}
              {searchError && (
                <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-50 p-4 text-xs text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <p className="font-bold">Erro ao consultar produtos</p>
                    <p className="mt-0.5 opacity-90">{searchError}</p>
                  </div>
                </div>
              )}

              {/* Empty State */}
              {!loadingProdutos && !searchError && produtos.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white py-16 text-center dark:border-slate-800 dark:bg-surface-900">
                  <PackageX className="h-10 w-10 text-slate-300 dark:text-slate-700" />
                  <h3 className="mt-3 text-sm font-bold text-slate-700 dark:text-slate-200">
                    Nenhum produto encontrado
                  </h3>
                  <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
                    Nenhum item corresponde aos filtros aplicados.
                  </p>
                </div>
              ) : (
                <>
                  {/* Desktop Dense Table */}
                  <ProductTable
                    produtos={sortedProdutos}
                    sortField={sortField}
                    sortDir={sortDir}
                    onSort={handleSort}
                    onSelectProduto={setSelectedProduto}
                    onQuickAdd={(p) => void handleQuickAdd(p)}
                    addedCodes={addedCodes}
                  />

                  {/* Mobile Floor Cards */}
                  <ProductCardsMobile
                    produtos={sortedProdutos}
                    onSelectProduto={setSelectedProduto}
                    onQuickAdd={(p) => void handleQuickAdd(p)}
                    addedCodes={addedCodes}
                  />

                  {/* Pagination Footer */}
                  {totalPages > 1 && (
                    <div className="lakan-card flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs">
                      <span className="text-slate-500 dark:text-slate-400">
                        Página{' '}
                        <strong className="font-mono text-slate-900 tabular-nums dark:text-white">
                          {formatNumber(page)}
                        </strong>{' '}
                        de{' '}
                        <strong className="font-mono text-slate-900 tabular-nums dark:text-white">
                          {formatNumber(totalPages)}
                        </strong>
                      </span>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={page <= 1 || loadingProdutos}
                          onClick={() => {
                            setPage(1);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          aria-label="Primeira página"
                          className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 disabled:opacity-40 dark:border-white/[0.1] dark:bg-surface-950 dark:text-slate-300 dark:hover:bg-surface-850"
                        >
                          <ChevronsLeft className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={page <= 1 || loadingProdutos}
                          onClick={() => {
                            setPage((p) => Math.max(1, p - 1));
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          aria-label="Página anterior"
                          className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-40 dark:border-white/[0.1] dark:bg-surface-950 dark:text-slate-200 dark:hover:bg-surface-850"
                        >
                          <ChevronLeft className="h-3.5 w-3.5" />
                          <span className="hidden sm:inline">Anterior</span>
                        </button>
                        <button
                          type="button"
                          disabled={page >= totalPages || loadingProdutos}
                          onClick={() => {
                            setPage((p) => Math.min(totalPages, p + 1));
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          aria-label="Próxima página"
                          className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-40 dark:border-white/[0.1] dark:bg-surface-950 dark:text-slate-200 dark:hover:bg-surface-850"
                        >
                          <span className="hidden sm:inline">Próxima</span>
                          <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={page >= totalPages || loadingProdutos}
                          onClick={() => {
                            setPage(totalPages);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          aria-label="Última página"
                          className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 disabled:opacity-40 dark:border-white/[0.1] dark:bg-surface-950 dark:text-slate-300 dark:hover:bg-surface-850"
                        >
                          <ChevronsRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {activeTab === 'listas' && (
            <ListsPage
              demoMode={demoMode}
              listas={listas}
              activeLista={activeLista}
              itens={activeItens}
              autoAddMode={autoAddMode}
              onToggleAutoAddMode={handleToggleAutoAddMode}
              lastFeedback={lastScanFeedback}
              highlightedCodigo={highlightedCodigo}
              onQuickAddProduto={handleQuickAdd}
              onOpenScanner={openListScanner}
              onSelectLista={setActiveListaId}
              onCreateLista={handleCreateLista}
              onUpdateLista={handleUpdateLista}
              onDeleteLista={handleDeleteLista}
              onUpdateItem={handleUpdateItem}
              onRemoveItem={handleRemoveItem}
              onToast={showToast}
            />
          )}

          {activeTab === 'status' && (
            <StatusPage
              demoMode={demoMode}
              onImportSuccess={() => {
                setFiltros({
                  dpto: '',
                  grupo: '',
                  subgrupo: '',
                  marca: '',
                  unidade: '',
                  apenasAtivos: false,
                });
                showToast('Base atualizada');
              }}
              onOpenInCatalog={(nextFiltros, nextSearch) => {
                setFiltros({
                  dpto: nextFiltros.dpto ?? '',
                  grupo: nextFiltros.grupo ?? '',
                  subgrupo: nextFiltros.subgrupo ?? '',
                  marca: nextFiltros.marca ?? '',
                  unidade: nextFiltros.unidade ?? '',
                  apenasAtivos: nextFiltros.apenasAtivos ?? false,
                });
                setSearchTerm(nextSearch ?? '');
                setActiveTab('catalogo');
              }}
            />
          )}
        </main>
      </div>

      {/* Product Detail + Quick Add Modal */}
      <ProductDetailModal
        produto={selectedProduto}
        activeLista={activeLista}
        onClose={() => setSelectedProduto(null)}
        onAddToLista={handleAddToLista}
      />

      {/* Camera EAN Scanner Modal */}
      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScan={(ean) => void handleBarcodeScan(ean)}
        continuous={scannerTarget === 'list' && autoAddMode}
        lastFeedback={lastScanFeedback}
        scanCount={scannerSessionCount}
      />

      {/* Slide-over Active List Drawer */}
      <ListDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        demoMode={demoMode}
        listas={listas}
        activeLista={activeLista}
        itens={activeItens}
        autoAddMode={autoAddMode}
        onToggleAutoAddMode={handleToggleAutoAddMode}
        lastFeedback={lastScanFeedback}
        highlightedCodigo={highlightedCodigo}
        onQuickAddProduto={handleQuickAdd}
        onOpenScanner={openListScanner}
        onSelectLista={setActiveListaId}
        onCreateLista={handleCreateLista}
        onUpdateItem={handleUpdateItem}
        onRemoveItem={handleRemoveItem}
        onOpenFullPage={() => setActiveTab('listas')}
        onToast={showToast}
      />

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-20 right-4 z-50 rounded-xl border border-emerald-500/30 bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-xl md:bottom-5 dark:bg-emerald-600">
          {toast}
        </div>
      )}
    </div>
  );
}
