import {
  BarChart3,
  ClipboardList,
  Layers,
  LogOut,
  Moon,
  PackageSearch,
  ShoppingBasket,
  Sun,
} from 'lucide-react';
import type { ActiveTab } from '../types/erp';
import type { ThemeMode } from '../hooks/useTheme';

interface SidebarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  activeListCount: number;
  onOpenDrawer: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  userEmail: string;
  onLogout: () => void;
}

const NAV_ITEMS: Array<{ id: ActiveTab; label: string; icon: typeof PackageSearch }> = [
  { id: 'catalogo', label: 'Catálogo de Produtos', icon: PackageSearch },
  { id: 'listas', label: 'Listas & Pedidos de Rebaixa', icon: ClipboardList },
  { id: 'status', label: 'Dashboard & Saúde do Catálogo', icon: BarChart3 },
];

export function Sidebar({
  activeTab,
  onSelectTab,
  activeListCount,
  onOpenDrawer,
  theme,
  onToggleTheme,
  userEmail,
  onLogout,
}: SidebarProps) {
  return (
    <>
      {/* Desktop Narrow Icon-Only Sidebar (68px) */}
      <aside className="hidden md:sticky md:top-0 md:flex md:h-screen md:w-[68px] md:shrink-0 md:flex-col md:items-center md:justify-between md:border-r md:border-slate-200/90 md:bg-white md:py-4 dark:md:border-slate-800/90 dark:md:bg-surface-900">
        <div className="flex flex-col items-center gap-5">
          {/* Logo */}
          <button
            type="button"
            onClick={() => onSelectTab('catalogo')}
            className="group relative flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm shadow-emerald-600/30 transition hover:bg-emerald-500"
            title="Lakan OS"
          >
            <Layers className="h-5 w-5" />
            <span className="pointer-events-none absolute left-14 z-50 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white opacity-0 shadow-lg transition group-hover:opacity-100 dark:bg-slate-800">
              Lakan OS • ERP Varejo
            </span>
          </button>

          {/* Main Nav */}
          <nav className="flex flex-col items-center gap-2">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`group relative flex h-10 w-10 items-center justify-center rounded-xl transition ${
                    isActive
                      ? 'bg-emerald-500/15 text-emerald-600 ring-1 ring-inset ring-emerald-500/30 dark:bg-emerald-500/20 dark:text-emerald-400'
                      : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-surface-800 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  {item.id === 'listas' && activeListCount > 0 && (
                    <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-emerald-600 px-1 text-[10px] font-bold text-white">
                      {activeListCount}
                    </span>
                  )}
                  <span className="pointer-events-none absolute left-14 z-50 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white opacity-0 shadow-lg transition group-hover:opacity-100 dark:bg-slate-800">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Controls */}
        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={onOpenDrawer}
            className="group relative flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 transition hover:border-emerald-500/50 hover:text-emerald-600 dark:border-slate-700/80 dark:bg-surface-850 dark:text-slate-300 dark:hover:text-emerald-400"
          >
            <ShoppingBasket className="h-5 w-5" />
            {activeListCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-emerald-600 px-1 text-[10px] font-bold text-white">
                {activeListCount}
              </span>
            )}
            <span className="pointer-events-none absolute left-14 z-50 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white opacity-0 shadow-lg transition group-hover:opacity-100 dark:bg-slate-800">
              Abrir Gaveta da Lista Ativa
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            className="group relative flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-surface-800 dark:hover:text-white"
          >
            {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            <span className="pointer-events-none absolute left-14 z-50 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white opacity-0 shadow-lg transition group-hover:opacity-100 dark:bg-slate-800">
              {theme === 'dark' ? 'Modo Claro' : 'Modo Escuro'}
            </span>
          </button>

          <button
            type="button"
            onClick={onLogout}
            className="group relative flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 transition hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
          >
            <LogOut className="h-5 w-5" />
            <span className="pointer-events-none absolute left-14 z-50 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white opacity-0 shadow-lg transition group-hover:opacity-100 dark:bg-slate-800">
              Sair ({userEmail})
            </span>
          </button>
        </div>
      </aside>

      {/* Mobile Bottom Navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-around border-t border-slate-200/90 bg-white/95 px-2 py-1.5 backdrop-blur-md md:hidden dark:border-slate-800 dark:bg-surface-900/95">
        <button
          type="button"
          onClick={() => onSelectTab('catalogo')}
          className={`flex flex-col items-center gap-0.5 rounded-lg px-3 py-1 text-[11px] font-medium ${
            activeTab === 'catalogo'
              ? 'text-emerald-600 dark:text-emerald-400'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <PackageSearch className="h-5 w-5" />
          Catálogo
        </button>

        <button
          type="button"
          onClick={onOpenDrawer}
          className="relative flex flex-col items-center gap-0.5 rounded-lg px-3 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300"
        >
          <ShoppingBasket className="h-5 w-5" />
          Lista Ativa
          {activeListCount > 0 && (
            <span className="absolute right-1.5 top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-emerald-600 px-1 text-[10px] font-bold text-white">
              {activeListCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('listas')}
          className={`flex flex-col items-center gap-0.5 rounded-lg px-3 py-1 text-[11px] font-medium ${
            activeTab === 'listas'
              ? 'text-emerald-600 dark:text-emerald-400'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <ClipboardList className="h-5 w-5" />
          Pedidos
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('status')}
          className={`flex flex-col items-center gap-0.5 rounded-lg px-3 py-1 text-[11px] font-medium ${
            activeTab === 'status'
              ? 'text-emerald-600 dark:text-emerald-400'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <BarChart3 className="h-5 w-5" />
          Dashboard
        </button>
      </nav>
    </>
  );
}
