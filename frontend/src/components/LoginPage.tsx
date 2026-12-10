import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Eye,
  EyeOff,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  Mail,
  MailCheck,
  Moon,
  PackageSearch,
  RefreshCw,
  Sun,
  User,
} from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { ThemeMode } from '../hooks/useTheme';

type AuthMode = 'login' | 'signup' | 'forgot' | 'verify' | 'reset';

interface LoginPageProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onEnterDemo: () => void;
  initialMode?: 'login' | 'reset';
  onPasswordUpdated?: () => void;
}

function translateAuthError(message: string): { text: string; unconfirmedEmail?: boolean } {
  const m = message.toLowerCase();
  if (m.includes('invalid login credentials') || m.includes('invalid_credentials')) {
    return { text: 'E-mail ou senha incorretos.' };
  }
  if (m.includes('email not confirmed')) {
    return {
      text: 'Seu e-mail ainda não foi confirmado. Verifique sua caixa de entrada ou spam.',
      unconfirmedEmail: true,
    };
  }
  if (
    m.includes('user already registered') ||
    m.includes('already been registered') ||
    m.includes('already exists')
  ) {
    return { text: 'Este e-mail já possui conta cadastrada. Acesse pela aba Entrar.' };
  }
  if (m.includes('password should be at least') || m.includes('weak password')) {
    return { text: 'A senha deve ter pelo menos 6 caracteres.' };
  }
  if (m.includes('unable to validate email') || m.includes('invalid format') || m.includes('invalid email')) {
    return { text: 'Informe um endereço de e-mail válido.' };
  }
  if (
    m.includes('rate limit') ||
    m.includes('too many requests') ||
    m.includes('for security purposes')
  ) {
    return { text: 'Muitas tentativas em sequência. Aguarde alguns instantes e tente novamente.' };
  }
  if (m.includes('signups not allowed') || m.includes('signup is disabled')) {
    return { text: 'O cadastro de novas contas está desativado nas configurações do projeto.' };
  }
  if (m.includes('same password') || m.includes('different from the old password')) {
    return { text: 'A nova senha precisa ser diferente da senha atual.' };
  }
  return { text: message };
}

function getPasswordStrength(password: string): { score: number; label: string; color: string } {
  if (!password) return { score: 0, label: '', color: '' };
  let score = 0;
  if (password.length >= 6) score += 1;
  if (password.length >= 10) score += 1;
  if (/[A-Za-z]/.test(password) && /\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password) || (/[a-z]/.test(password) && /[A-Z]/.test(password))) {
    score += 1;
  }

  if (score <= 1) return { score: 1, label: 'Curta', color: 'bg-rose-500' };
  if (score === 2) return { score: 2, label: 'Razoável', color: 'bg-amber-500' };
  if (score === 3) return { score: 3, label: 'Boa', color: 'bg-emerald-500' };
  return { score: 4, label: 'Forte', color: 'bg-emerald-500' };
}

const CAPABILITIES = [
  {
    icon: PackageSearch,
    title: 'Catálogo completo em tempo real',
    description: 'Busca instantânea por código, EAN, marca, departamento e margem comercial.',
  },
  {
    icon: ClipboardList,
    title: 'Coleta rápida +1 e pedidos de rebaixa',
    description: 'Leitor de código de barras contínuo para contagem, quebras e validade.',
  },
  {
    icon: BarChart3,
    title: 'Indicadores comerciais por filtro',
    description: 'Visão consolidada de sortimento ativo, cobertura de EAN e faixas de margem.',
  },
];

export function LoginPage({
  theme,
  onToggleTheme,
  onEnterDemo,
  initialMode = 'login',
  onPasswordUpdated,
}: LoginPageProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showResendAction, setShowResendAction] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [pendingEmail, setPendingEmail] = useState('');

  const strength = useMemo(() => getPasswordStrength(password), [password]);
  const passwordsMismatch =
    (mode === 'signup' || mode === 'reset') &&
    confirmPassword.length > 0 &&
    password !== confirmPassword;

  function switchMode(next: AuthMode) {
    setMode(next);
    setErrorMsg(null);
    setSuccessMsg(null);
    setShowResendAction(false);
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setShowConfirmPassword(false);
  }

  async function handleResendConfirmation(targetEmail: string) {
    if (!supabase || !targetEmail.trim()) return;
    setResending(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: targetEmail.trim(),
        options: {
          emailRedirectTo: window.location.origin,
        },
      });
      if (error) {
        setErrorMsg(translateAuthError(error.message).text);
      } else {
        setSuccessMsg('Novo e-mail de confirmação enviado. Verifique sua caixa de entrada e spam.');
        setShowResendAction(false);
      }
    } catch {
      setErrorMsg('Não foi possível reenviar o e-mail de confirmação.');
    } finally {
      setResending(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setShowResendAction(false);

    if (!supabase) {
      setErrorMsg('Ambiente sem credenciais de conexão configuradas.');
      return;
    }

    const cleanEmail = email.trim();

    if (mode === 'login') {
      setLoading(true);
      try {
        const { error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (error) {
          const translated = translateAuthError(error.message);
          setErrorMsg(translated.text);
          if (translated.unconfirmedEmail) {
            setShowResendAction(true);
          }
        }
      } catch {
        setErrorMsg('Não foi possível conectar ao servidor de autenticação.');
      } finally {
        setLoading(false);
      }
      return;
    }

    if (mode === 'signup') {
      const cleanName = fullName.trim();
      if (cleanName.length < 2) {
        setErrorMsg('Informe seu nome completo para criar a conta.');
        return;
      }
      if (password.length < 6) {
        setErrorMsg('A senha deve ter pelo menos 6 caracteres.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('As senhas digitadas não conferem.');
        return;
      }

      setLoading(true);
      try {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: {
              full_name: cleanName,
            },
          },
        });

        if (error) {
          setErrorMsg(translateAuthError(error.message).text);
          return;
        }

        // Quando a confirmação de e-mail está ativa e o e-mail já existe,
        // o Supabase retorna identities vazio por segurança.
        if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          setErrorMsg('Este e-mail já possui conta cadastrada. Faça login ou recupere sua senha.');
          return;
        }

        // Se a confirmação por e-mail estiver desativada, data.session já vem preenchida
        // e o listener onAuthStateChange redireciona automaticamente para o sistema.
        if (!data.session) {
          setPendingEmail(cleanEmail);
          setMode('verify');
        }
      } catch {
        setErrorMsg('Não foi possível criar a conta no momento. Tente novamente.');
      } finally {
        setLoading(false);
      }
      return;
    }

    if (mode === 'forgot') {
      setLoading(true);
      try {
        const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
          redirectTo: window.location.origin,
        });
        if (error) {
          setErrorMsg(translateAuthError(error.message).text);
        } else {
          setSuccessMsg(
            'Se o e-mail estiver cadastrado, enviamos um link para redefinir sua senha.'
          );
        }
      } catch {
        setErrorMsg('Não foi possível enviar o link de recuperação.');
      } finally {
        setLoading(false);
      }
      return;
    }

    if (mode === 'reset') {
      if (password.length < 6) {
        setErrorMsg('A nova senha deve ter pelo menos 6 caracteres.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('As senhas digitadas não conferem.');
        return;
      }

      setLoading(true);
      try {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) {
          setErrorMsg(translateAuthError(error.message).text);
        } else {
          setSuccessMsg('Senha atualizada com sucesso.');
          onPasswordUpdated?.();
        }
      } catch {
        setErrorMsg('Não foi possível atualizar sua senha.');
      } finally {
        setLoading(false);
      }
    }
  }

  return (
    <div className="grid min-h-screen w-full overflow-x-clip bg-slate-50 text-slate-900 lg:grid-cols-[1.05fr_1fr] dark:bg-surface-950 dark:text-slate-100">
      {/* Left Enterprise Brand Panel (Desktop) */}
      <aside className="relative hidden flex-col justify-between border-r border-slate-200/90 bg-white p-10 lg:flex xl:p-14 dark:border-white/[0.08] dark:bg-surface-900">
        {/* Top Brand */}
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-950">
            <Layers className="h-4 w-4" />
          </div>
          <div>
            <div className="font-display text-base font-bold leading-none tracking-tight text-slate-900 dark:text-white">
              Lakan OS
            </div>
            <div className="mt-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Operação Comercial
            </div>
          </div>
        </div>

        {/* Center Operational Summary */}
        <div className="my-auto max-w-md py-10">
          <h2 className="font-display text-2xl font-bold leading-snug tracking-tight text-slate-900 xl:text-[28px] dark:text-white">
            Catálogo, margens e rotina de loja em um único painel.
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
            Consulte produtos em segundos, registre contagens e rebaixas direto pelo celular ou
            coletor e acompanhe a saúde comercial do sortimento.
          </p>

          <div className="mt-8 space-y-4">
            {CAPABILITIES.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="flex items-start gap-3.5">
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200/90 bg-slate-50 text-slate-700 dark:border-white/[0.08] dark:bg-surface-850 dark:text-slate-300">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {item.title}
                    </div>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                      {item.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Bottom Footer */}
        <div className="flex items-center justify-between border-t border-slate-200/80 pt-5 text-[11px] text-slate-400 dark:border-white/[0.06] dark:text-slate-500">
          <span>Lakan OS — Gestão Comercial de Varejo</span>
          <span className="font-mono">v360</span>
        </div>
      </aside>

      {/* Right Authentication Area */}
      <main className="flex min-h-screen flex-col justify-between px-4 py-6 sm:px-8 sm:py-8">
        {/* Top Bar (Mobile Logo + Theme Toggle) */}
        <div className="mx-auto flex w-full max-w-[400px] items-center justify-between lg:max-w-none">
          <div className="flex items-center gap-2.5 lg:invisible">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-950">
              <Layers className="h-4 w-4" />
            </div>
            <div>
              <div className="font-display text-sm font-bold leading-none tracking-tight text-slate-900 dark:text-white">
                Lakan OS
              </div>
              <div className="mt-0.5 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                Operação Comercial
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Ativar tema claro' : 'Ativar tema escuro'}
            title={theme === 'dark' ? 'Tema claro' : 'Tema escuro'}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 dark:border-white/[0.08] dark:bg-surface-900 dark:text-slate-300 dark:hover:bg-surface-800"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>

        {/* Auth Card */}
        <div className="mx-auto my-6 w-full max-w-[400px]">
          <div className="lakan-card p-6 sm:p-7">
            {/* Primary Tabs: Entrar | Criar conta */}
            {(mode === 'login' || mode === 'signup') && (
              <div
                role="tablist"
                aria-label="Tipo de acesso"
                className="mb-6 grid grid-cols-2 rounded-lg border border-slate-200/90 bg-slate-100/80 p-1 dark:border-white/[0.08] dark:bg-surface-950"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'login'}
                  onClick={() => switchMode('login')}
                  className={`h-8 rounded-md text-xs font-semibold transition ${
                    mode === 'login'
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-surface-800 dark:text-white'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  Entrar
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'signup'}
                  onClick={() => switchMode('signup')}
                  className={`h-8 rounded-md text-xs font-semibold transition ${
                    mode === 'signup'
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-surface-800 dark:text-white'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  Criar conta
                </button>
              </div>
            )}

            {/* Back link for Forgot Password */}
            {mode === 'forgot' && (
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Voltar para login
              </button>
            )}

            {/* Verification Confirmation View */}
            {mode === 'verify' ? (
              <div className="space-y-5">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  <MailCheck className="h-5 w-5" />
                </div>

                <div>
                  <h1 className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                    Confirme seu e-mail
                  </h1>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    Enviamos um link de confirmação para{' '}
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {pendingEmail}
                    </span>
                    . Abra o e-mail para ativar sua conta e acessar o sistema.
                  </p>
                </div>

                {errorMsg && (
                  <div className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-50 p-3 text-xs text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {successMsg && (
                  <div className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-50 p-3 text-xs text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{successMsg}</span>
                  </div>
                )}

                <div className="space-y-2.5 pt-1">
                  <button
                    type="button"
                    disabled={resending}
                    onClick={() => void handleResendConfirmation(pendingEmail)}
                    className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-white/[0.1] dark:bg-surface-950 dark:text-slate-200 dark:hover:bg-surface-850"
                  >
                    {resending ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Reenviando...
                      </>
                    ) : (
                      <>
                        <RefreshCw className="h-3.5 w-3.5" />
                        Reenviar e-mail de confirmação
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setEmail(pendingEmail);
                      switchMode('login');
                    }}
                    className="flex h-10 w-full items-center justify-center rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white transition hover:bg-emerald-500"
                  >
                    Ir para login
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Title & Subtitle */}
                <div className="mb-5">
                  <h1 className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                    {mode === 'login' && 'Acessar conta'}
                    {mode === 'signup' && 'Criar nova conta'}
                    {mode === 'forgot' && 'Recuperar senha'}
                    {mode === 'reset' && 'Definir nova senha'}
                  </h1>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {mode === 'login' && 'Informe seu e-mail e senha para acessar o painel.'}
                    {mode === 'signup' && 'Preencha os dados abaixo para cadastrar seu acesso.'}
                    {mode === 'forgot' &&
                      'Informe o e-mail da conta para receber o link de redefinição.'}
                    {mode === 'reset' && 'Escolha uma nova senha para concluir a recuperação.'}
                  </p>
                </div>

                {/* Missing Environment Notice */}
                {!isSupabaseConfigured && (
                  <div className="mb-4 flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-50 p-3 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      Conexão com o banco não configurada neste ambiente (
                      <code className="font-mono text-[11px]">VITE_SUPABASE_URL</code> e{' '}
                      <code className="font-mono text-[11px]">VITE_SUPABASE_ANON_KEY</code>).
                    </span>
                  </div>
                )}

                {/* Error Alert */}
                {errorMsg && (
                  <div className="mb-4 rounded-lg border border-rose-500/30 bg-rose-50 p-3 text-xs text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{errorMsg}</span>
                    </div>
                    {showResendAction && email.trim() && (
                      <button
                        type="button"
                        disabled={resending}
                        onClick={() => void handleResendConfirmation(email)}
                        className="mt-2 ml-6 inline-flex items-center gap-1.5 font-semibold text-rose-800 underline underline-offset-2 hover:text-rose-950 disabled:opacity-50 dark:text-rose-200 dark:hover:text-white"
                      >
                        {resending ? 'Reenviando...' : 'Reenviar e-mail de confirmação'}
                      </button>
                    )}
                  </div>
                )}

                {/* Success Alert */}
                {successMsg && (
                  <div className="mb-4 flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-50 p-3 text-xs text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{successMsg}</span>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                  {/* Full Name (Signup only) */}
                  {mode === 'signup' && (
                    <div>
                      <label
                        htmlFor="auth-name"
                        className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        Nome completo
                      </label>
                      <div className="relative">
                        <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                          id="auth-name"
                          type="text"
                          required
                          autoComplete="name"
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="Seu nome"
                          className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-slate-400 focus:ring-2 focus:ring-slate-400/15 dark:border-white/[0.1] dark:bg-surface-950 dark:text-white dark:focus:border-slate-500"
                        />
                      </div>
                    </div>
                  )}

                  {/* Email (Login, Signup, Forgot) */}
                  {mode !== 'reset' && (
                    <div>
                      <label
                        htmlFor="auth-email"
                        className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        E-mail
                      </label>
                      <div className="relative">
                        <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                          id="auth-email"
                          type="email"
                          inputMode="email"
                          required
                          autoComplete="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="nome@empresa.com.br"
                          className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-slate-400 focus:ring-2 focus:ring-slate-400/15 dark:border-white/[0.1] dark:bg-surface-950 dark:text-white dark:focus:border-slate-500"
                        />
                      </div>
                    </div>
                  )}

                  {/* Password (Login, Signup, Reset) */}
                  {mode !== 'forgot' && (
                    <div>
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <label
                          htmlFor="auth-password"
                          className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                        >
                          {mode === 'reset' ? 'Nova senha' : 'Senha'}
                        </label>
                        {mode === 'login' && (
                          <button
                            type="button"
                            onClick={() => switchMode('forgot')}
                            className="text-[11px] font-medium text-slate-500 transition hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                          >
                            Esqueci minha senha
                          </button>
                        )}
                      </div>
                      <div className="relative">
                        {mode === 'reset' ? (
                          <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        ) : (
                          <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        )}
                        <input
                          id="auth-password"
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={mode === 'login' ? undefined : 6}
                          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder={mode === 'login' ? '••••••••' : 'Mínimo 6 caracteres'}
                          className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-10 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-slate-400 focus:ring-2 focus:ring-slate-400/15 dark:border-white/[0.1] dark:bg-surface-950 dark:text-white dark:focus:border-slate-500"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-slate-600 dark:hover:text-slate-200"
                          tabIndex={-1}
                        >
                          {showPassword ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>

                      {/* Password strength indicator for Signup & Reset */}
                      {(mode === 'signup' || mode === 'reset') && password.length > 0 && (
                        <div className="mt-2 flex items-center gap-2">
                          <div className="grid flex-1 grid-cols-4 gap-1">
                            {[1, 2, 3, 4].map((step) => (
                              <span
                                key={step}
                                className={`h-1 rounded-full transition-colors ${
                                  step <= strength.score
                                    ? strength.color
                                    : 'bg-slate-200 dark:bg-surface-800'
                                }`}
                              />
                            ))}
                          </div>
                          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            {strength.label}
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Confirm Password (Signup & Reset) */}
                  {(mode === 'signup' || mode === 'reset') && (
                    <div>
                      <label
                        htmlFor="auth-confirm-password"
                        className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        Confirmar senha
                      </label>
                      <div className="relative">
                        <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                          id="auth-confirm-password"
                          type={showConfirmPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          autoComplete="new-password"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Repita a senha"
                          className={`h-10 w-full rounded-lg border bg-white pl-9 pr-10 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:ring-2 dark:bg-surface-950 dark:text-white ${
                            passwordsMismatch
                              ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15 dark:border-rose-500/60'
                              : 'border-slate-200 focus:border-slate-400 focus:ring-slate-400/15 dark:border-white/[0.1] dark:focus:border-slate-500'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword((v) => !v)}
                          aria-label={
                            showConfirmPassword ? 'Ocultar confirmação' : 'Mostrar confirmação'
                          }
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-slate-600 dark:hover:text-slate-200"
                          tabIndex={-1}
                        >
                          {showConfirmPassword ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                      {passwordsMismatch && (
                        <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">
                          As senhas não conferem.
                        </p>
                      )}
                    </div>
                  )}

                  {/* Submit Button */}
                  <button
                    type="submit"
                    disabled={loading || !isSupabaseConfigured || passwordsMismatch}
                    className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        {mode === 'login' && 'Entrando...'}
                        {mode === 'signup' && 'Criando conta...'}
                        {mode === 'forgot' && 'Enviando...'}
                        {mode === 'reset' && 'Salvando...'}
                      </>
                    ) : (
                      <>
                        {mode === 'login' && 'Entrar'}
                        {mode === 'signup' && 'Criar conta'}
                        {mode === 'forgot' && 'Enviar link de recuperação'}
                        {mode === 'reset' && 'Salvar nova senha'}
                      </>
                    )}
                  </button>
                </form>

                {/* Subtle Bottom Switcher */}
                {mode === 'login' && (
                  <p className="mt-5 text-center text-xs text-slate-500 dark:text-slate-400">
                    Ainda não tem acesso?{' '}
                    <button
                      type="button"
                      onClick={() => switchMode('signup')}
                      className="font-semibold text-slate-900 underline-offset-2 hover:underline dark:text-white"
                    >
                      Criar conta
                    </button>
                  </p>
                )}

                {mode === 'signup' && (
                  <p className="mt-5 text-center text-xs text-slate-500 dark:text-slate-400">
                    Já possui conta?{' '}
                    <button
                      type="button"
                      onClick={() => switchMode('login')}
                      className="font-semibold text-slate-900 underline-offset-2 hover:underline dark:text-white"
                    >
                      Entrar
                    </button>
                  </p>
                )}

                {/* Demo Fallback (only when Supabase env vars are missing) */}
                {!isSupabaseConfigured && (
                  <div className="mt-5 border-t border-slate-100 pt-4 dark:border-white/[0.06]">
                    <button
                      type="button"
                      onClick={onEnterDemo}
                      className="flex h-9 w-full items-center justify-center rounded-lg border border-slate-200 bg-slate-50 px-4 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-white/[0.08] dark:bg-surface-850 dark:text-slate-200 dark:hover:bg-surface-800"
                    >
                      Acessar modo demonstração
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* Mobile Footer */}
        <p className="text-center text-[11px] text-slate-400 lg:invisible dark:text-slate-500">
          Lakan OS — Gestão Comercial de Varejo
        </p>
      </main>
    </div>
  );
}
