import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Eye,
  EyeOff,
  Layers,
  Loader2,
  Lock,
  Mail,
  Moon,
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
      setErrorMsg('Ambiente sem credenciais de conexão configuradas.');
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
          setErrorMsg('E-mail ou senha inválidos.');
        } else {
          setErrorMsg(error.message);
        }
      }
    } catch {
      setErrorMsg('Não foi possível conectar ao servidor de autenticação.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col justify-between bg-slate-50 px-4 py-8 dark:bg-surface-950">
      <div className="mx-auto flex w-full max-w-sm items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-950">
            <Layers className="h-4 w-4" />
          </div>
          <span className="font-display text-sm font-bold tracking-tight text-slate-900 dark:text-white">
            Lakan OS
          </span>
        </div>
        <button
          type="button"
          onClick={onToggleTheme}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 dark:border-white/[0.08] dark:bg-surface-900 dark:text-slate-300 dark:hover:bg-surface-800"
          title="Alternar tema"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </div>

      <div className="mx-auto my-8 w-full max-w-sm">
        <div className="lakan-card p-6 sm:p-7">
          <div className="mb-6">
            <h1 className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white">
              Acessar conta
            </h1>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Informe suas credenciais corporativas para continuar.
            </p>
          </div>

          {errorMsg && (
            <div className="mb-4 flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-50 p-3 text-xs text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                E-mail
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nome@empresa.com.br"
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 outline-none transition focus:border-slate-400 focus:ring-2 focus:ring-slate-400/15 dark:border-white/[0.1] dark:bg-surface-950 dark:text-white dark:focus:border-slate-500"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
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
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-10 text-sm text-slate-900 outline-none transition focus:border-slate-400 focus:ring-2 focus:ring-slate-400/15 dark:border-white/[0.1] dark:bg-surface-950 dark:text-white dark:focus:border-slate-500"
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
              className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Entrando...
                </>
              ) : (
                'Entrar'
              )}
            </button>
          </form>

          {!isSupabaseConfigured && (
            <div className="mt-4 border-t border-slate-100 pt-4 dark:border-white/[0.06]">
              <button
                type="button"
                onClick={onEnterDemo}
                className="flex h-9 w-full items-center justify-center rounded-lg border border-slate-200 bg-slate-50 px-4 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-white/[0.08] dark:bg-surface-850 dark:text-slate-200 dark:hover:bg-surface-800"
              >
                Acessar modo demonstração
              </button>
            </div>
          )}
        </div>
      </div>

      <p className="text-center text-[11px] text-slate-400 dark:text-slate-500">
        Lakan OS — Gestão Comercial de Varejo
      </p>
    </div>
  );
}
