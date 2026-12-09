import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Database,
  Eye,
  EyeOff,
  Layers,
  Loader2,
  Lock,
  Mail,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
} from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { ThemeMode } from '../hooks/useTheme';

interface LoginPageProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onEnterDemo: () => void;
}

export function LoginPage({ theme, onToggleTheme, onEnterDemo }: LoginPageProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (!supabase) {
      setErrorMsg(
        'Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY em frontend/.env ou use o Modo Demonstração abaixo.'
      );
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        if (error.message.toLowerCase().includes('invalid login')) {
          setErrorMsg('E-mail ou senha inválidos. Verifique suas credenciais.');
        } else {
          setErrorMsg(error.message);
        }
      }
    } catch {
      setErrorMsg('Falha de conexão com o servidor Supabase.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative flex min-h-screen flex-col justify-between bg-slate-50 px-4 py-8 dark:bg-surface-950">
      {/* Subtle radial glow */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/2 h-[420px] w-[720px] -translate-x-1/2 rounded-full bg-emerald-500/10 blur-3xl dark:bg-emerald-500/10" />
      </div>

      {/* Top Bar */}
      <div className="relative mx-auto flex w-full max-w-md items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm shadow-emerald-600/30">
            <Layers className="h-5 w-5" />
          </div>
          <div>
            <span className="text-sm font-bold tracking-tight text-slate-900 dark:text-white">
              LAKAN OS
            </span>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Varejo Alimentar • ERP Rápido
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onToggleTheme}
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 dark:border-slate-800 dark:bg-surface-900 dark:text-slate-300 dark:hover:bg-surface-800"
          title="Alternar tema"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </div>

      {/* Main Auth Card */}
      <div className="relative mx-auto my-8 w-full max-w-md">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-7 shadow-xl shadow-slate-200/40 dark:border-slate-800 dark:bg-surface-900 dark:shadow-none">
          <div className="mb-6">
            <div className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
              <ShieldCheck className="h-3.5 w-3.5" />
              Acesso Restrito • Protegido por RLS
            </div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              Entrar na operação
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Consulta ultra-rápida de SKUs, contagens e pedidos de rebaixa.
            </p>
          </div>

          {!isSupabaseConfigured && (
            <div className="mb-5 rounded-xl border border-amber-500/30 bg-amber-50 p-3.5 text-xs text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
              <div className="flex items-start gap-2.5">
                <Database className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <div>
                  <p className="font-semibold">Supabase ainda não configurado neste ambiente</p>
                  <p className="mt-0.5 leading-relaxed opacity-90">
                    Preencha <code className="font-mono font-semibold">frontend/.env</code> com{' '}
                    <code className="font-mono">VITE_SUPABASE_URL</code> e{' '}
                    <code className="font-mono">VITE_SUPABASE_ANON_KEY</code> ou explore o sistema
                    agora no modo demonstração.
                  </p>
                </div>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="mb-4 flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-50 p-3 text-xs text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                E-mail corporativo
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="operacao@suaempresa.com.br"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-surface-950 dark:text-white dark:focus:border-emerald-500"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Senha
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-10 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-surface-950 dark:text-white dark:focus:border-emerald-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || !isSupabaseConfigured}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-emerald-600/25 transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Autenticando...
                </>
              ) : (
                <>
                  Acessar Lakan OS
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          {!isSupabaseConfigured && (
            <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">
              <button
                type="button"
                onClick={onEnterDemo}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:border-emerald-500/40 hover:bg-emerald-50/60 hover:text-emerald-700 dark:border-slate-700 dark:bg-surface-850 dark:text-slate-200 dark:hover:border-emerald-500/40 dark:hover:text-emerald-400"
              >
                <Sparkles className="h-4 w-4 text-emerald-500" />
                Explorar em Modo Demonstração (dados simulados)
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Footer */}
      <p className="relative text-center text-[11px] text-slate-400 dark:text-slate-500">
        Lakan OS • Dados de custo e margem protegidos por autenticação Supabase Auth + RLS
      </p>
    </div>
  );
}
