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
  userName?: string;
  onLogout: () => void;
}

const NAV_ITEMS: Array<{ id: ActiveTab; label: string; shortLabel: string; icon: typeof PackageSearch }> = [
  { id: 'catalogo', label: 'Catálogo', shortLabel: 'Catálogo', icon: PackageSearch },
  { id: 'listas', label: 'Listas e Rebaixas', shortLabel: 'Listas', icon: ClipboardList },
  { id: 'status', label: 'Dashboard', shortLabel: 'Dashboard', icon: BarChart3 },
];

export function Sidebar({
  activeTab,
  onSelectTab,
  activeListCount,
  onOpenDrawer,
  theme,
  onToggleTheme,
  userEmail,
  userName,
  onLogout,
}: SidebarProps) {
  const displayName =
    userName?.trim() || (userEmail.includes('@') ? userEmail.split('@')[0] : userEmail);
  const userInitial = (displayName[0] || 'O').toUpperCase();
  return (
    <>
      {/* Desktop Sidebar: compact rail on md-lg, labeled enterprise sidebar on xl+ */}
      <aside className="hidden md:sticky md:top-0 md:flex md:h-screen md:w-16 md:shrink-0 md:flex-col md:justify-between md:border-r md:border-slate-200/90 md:bg-white md:py-4 xl:w-56 xl:px-3 dark:md:border-white/[0.08] dark:md:bg-surface-900">
        <div className="flex flex-col items-center gap-5 xl:items-stretch">
          {/* Brand */}
          <button
            type="button"
            onClick={() => onSelectTab('catalogo')}
            className="flex items-center justify-center gap-2.5 rounded-lg px-1 py-1 text-left transition xl:justify-start xl:px-2"
            title="Lakan OS"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-950">
              <Layers className="h-4 w-4" />
            </div>
            <div className="hidden min-w-0 xl:block">
              <div className="font-display text-sm font-bold leading-none tracking-tight text-slate-900 dark:text-white">
                Lakan OS
              </div>
              <div className="mt-1 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                Operação Comercial
              </div>
            </div>
          </button>

          {/* Navigation */}
          <nav className="flex w-full flex-col items-center gap-1 xl:items-stretch">
            <span className="mb-1 hidden px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 xl:block">
              Módulos
            </span>
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  title={item.label}
                  className={`group relative flex h-9 w-10 items-center justify-center rounded-lg text-xs font-medium transition xl:w-full xl:justify-between xl:px-2.5 ${
                    isActive
                      ? 'bg-slate-900 text-white dark:bg-white/[0.1] dark:text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.05] dark:hover:text-slate-100'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="hidden truncate xl:inline">{item.label}</span>
                  </span>

                  {item.id === 'listas' && activeListCount > 0 && (
                    <span
                      className={`flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 font-mono text-[10px] font-semibold xl:static xl:ml-2 ${
                        isActive
                          ? 'bg-emerald-500 text-white'
                          : 'bg-slate-200 text-slate-700 dark:bg-surface-800 dark:text-slate-200'
                      } absolute -right-0.5 -top-0.5 xl:right-auto xl:top-auto`}
                    >
                      {activeListCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Controls */}
        <div className="flex flex-col items-center gap-1.5 border-t border-slate-200/80 pt-3 xl:items-stretch dark:border-white/[0.07]">
          <button
            type="button"
            onClick={onOpenDrawer}
            title="Lista ativa"
            className="relative flex h-9 w-10 items-center justify-center rounded-lg text-xs font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 xl:w-full xl:justify-between xl:px-2.5 dark:text-slate-400 dark:hover:bg-white/[0.05] dark:hover:text-slate-100"
          >
            <span className="flex items-center gap-2.5">
              <ShoppingBasket className="h-4 w-4 shrink-0" />
              <span className="hidden truncate xl:inline">Lista ativa</span>
            </span>
            {activeListCount > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-emerald-600 px-1 font-mono text-[10px] font-semibold text-white xl:static">
                {activeListCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            title={theme === 'dark' ? 'Tema claro' : 'Tema escuro'}
            className="flex h-9 w-10 items-center justify-center gap-2.5 rounded-lg text-xs font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 xl:w-full xl:justify-start xl:px-2.5 dark:text-slate-400 dark:hover:bg-white/[0.05] dark:hover:text-slate-100"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4 shrink-0" /> : <Moon className="h-4 w-4 shrink-0" />}
            <span className="hidden truncate xl:inline">
              {theme === 'dark' ? 'Tema claro' : 'Tema escuro'}
            </span>
          </button>

          <div className="mt-1 hidden items-center justify-between gap-2 rounded-lg border border-slate-200/70 bg-slate-50/70 px-2 py-1.5 xl:flex dark:border-white/[0.06] dark:bg-surface-950/70">
            <div className="flex min-w-0 items-center gap-2" title={userEmail}>
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-200 font-mono text-[11px] font-bold uppercase text-slate-700 dark:bg-surface-800 dark:text-slate-200">
                {userInitial}
              </span>
              <span className="truncate text-xs font-medium text-slate-700 dark:text-slate-300">
                {displayName}
              </span>
            </div>
            <button
              type="button"
              onClick={onLogout}
              title={`Sair (${userEmail})`}
              className="shrink-0 rounded-md p-1 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={onLogout}
            title={`Sair (${userEmail})`}
            className="flex h-9 w-10 items-center justify-center rounded-lg text-slate-500 transition hover:bg-rose-50 hover:text-rose-600 xl:hidden dark:text-slate-400 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </aside>

      {/* Mobile Bottom Navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-around border-t border-slate-200/90 bg-white/95 px-2 py-1.5 backdrop-blur-md md:hidden dark:border-white/[0.08] dark:bg-surface-900/95">
        <button
          type="button"
          onClick={() => onSelectTab('catalogo')}
          className={`flex flex-col items-center gap-0.5 rounded-lg px-3 py-1 text-[11px] font-medium ${
            activeTab === 'catalogo'
              ? 'text-slate-900 dark:text-white'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <PackageSearch className="h-5 w-5" />
          Catálogo
        </button>

        <button
          type="button"
          onClick={onOpenDrawer}
          className="relative flex flex-col items-center gap-0.5 rounded-lg px-3 py-1 text-[11px] font-medium text-slate-500 dark:text-slate-400"
        >
          <ShoppingBasket className="h-5 w-5" />
          Lista
          {activeListCount > 0 && (
            <span className="absolute right-1.5 top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-emerald-600 px-1 text-[10px] font-semibold text-white">
              {activeListCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('listas')}
          className={`flex flex-col items-center gap-0.5 rounded-lg px-3 py-1 text-[11px] font-medium ${
            activeTab === 'listas'
              ? 'text-slate-900 dark:text-white'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <ClipboardList className="h-5 w-5" />
          Listas
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('status')}
          className={`flex flex-col items-center gap-0.5 rounded-lg px-3 py-1 text-[11px] font-medium ${
            activeTab === 'status'
              ? 'text-slate-900 dark:text-white'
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
