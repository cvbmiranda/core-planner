import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Dumbbell,
  Lock,
  Mail,
  MailWarning,
  Send,
  ShieldCheck,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import type {
  PlanOverviewResponse,
  ShareableModuleId,
  User,
  UserPreferences,
} from '@core-planner/shared-types';
import { AppShell, type NavSection } from './shared/components/AppShell';
import { BrandMark } from './shared/components/BrandMark';
import { PasswordInput } from './shared/components/PasswordInput';
import { ThemeToggle } from './shared/components/ThemeToggle';
import {
  clearAccessToken,
  logoutServerSession,
  refreshSession,
  setAccessToken,
  setSessionHandlers,
} from './shared/api/http';
import { clearMemoryCache } from './shared/cache/memoryCache';
import { setActiveTimeZone } from './shared/utils/date';
import { AccountPage } from './modules/account/AccountPage';
import { ResetPasswordView, VerifyEmailView } from './modules/auth/AuthActionView';
import { forgotPasswordApi, resendVerificationApi } from './modules/auth/auth.api';
import { DashboardPage } from './modules/dashboard/DashboardPage';
import { FinancePage } from './modules/finance/FinancePage';
import { FinanceVaultGate } from './modules/finance/FinanceVaultGate';
import { HabitsPage } from './modules/habits/HabitsPage';
import { loginAccount, registerAccount } from './modules/habits/habits.api';
import { MealsPage } from './modules/meals/MealsPage';
import { OnboardingFlow } from './modules/onboarding/OnboardingFlow';
import {
  applyAccentColor,
  fetchMyPreferencesApi,
} from './modules/onboarding/onboarding.api';
import { PersonalPage } from './modules/personal/PersonalPage';
import { PublicLanding } from './modules/public/PublicLanding';
import { ReadingPage } from './modules/reading/ReadingPage';
import { ShoppingPage } from './modules/shopping/ShoppingPage';
import { fetchPlanOverview } from './modules/workspaces/workspaces.api';

type UrlAction =
  | { type: 'reset-password'; token: string }
  | { type: 'verify-email'; token?: string; presetResult?: 'success' | 'error' };

function readInitialUrlAction(): UrlAction | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const rawToken = params.get('token')?.trim();
  const pathname = window.location.pathname.replace(/\/+$/, '');
  const actionParam = params.get('action');

  if (params.get('verified') === '1') {
    return { type: 'verify-email', presetResult: 'success' };
  }
  if (params.get('verify_error') === '1') {
    return { type: 'verify-email', presetResult: 'error' };
  }

  if (pathname === '/verify-email' || actionParam === 'verify-email') {
    return { type: 'verify-email', token: rawToken || undefined };
  }

  if (!rawToken) return null;

  if (pathname === '/reset-password' || actionParam === 'reset-password') {
    return { type: 'reset-password', token: rawToken };
  }
  return null;
}

export function App() {
  const [urlAction, setUrlAction] = useState<UrlAction | null>(readInitialUrlAction);

  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [preferences, setPreferences] = useState<UserPreferences | null>(null);
  const [preferencesLoaded, setPreferencesLoaded] = useState(false);
  const [onboardingSkipped, setOnboardingSkipped] = useState(false);
  const [onboardingReopened, setOnboardingReopened] = useState(false);
  const [bootstrapping, setBootstrapping] = useState(true);
  const [section, setSection] = useState<NavSection>('home');
  const [financeVaultUnlocked, setFinanceVaultUnlocked] = useState(false);
  const [planOverview, setPlanOverview] = useState<PlanOverviewResponse | null>(null);

  const [publicView, setPublicView] = useState<'landing' | 'auth'>('landing');
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'forgot'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  // Optional non-blocking email verification banner state
  const [verificationBannerDismissed, setVerificationBannerDismissed] = useState<boolean>(
    () => {
      try {
        const until = Number(
          window.localStorage.getItem('core-planner:verify-banner-dismissed-until') ?? '0'
        );
        return Number.isFinite(until) && until > Date.now();
      } catch {
        return false;
      }
    }
  );
  const [resendingBanner, setResendingBanner] = useState(false);
  const [bannerFeedback, setBannerFeedback] = useState<string | null>(null);

  // Immediately strip sensitive action tokens from URL/history after capturing in memory
  useEffect(() => {
    if (urlAction && typeof window !== 'undefined') {
      window.history.replaceState({}, '', '/');
    }
  }, [urlAction]);

  const clearClientSession = useCallback(() => {
    clearAccessToken();
    clearMemoryCache();
    setActiveTimeZone(null);
    applyAccentColor('indigo');
    setToken(null);
    setUser(null);
    setPreferences(null);
    setPreferencesLoaded(false);
    setOnboardingSkipped(false);
    setOnboardingReopened(false);
    setVerificationBannerDismissed(false);
    setBannerFeedback(null);
    setFinanceVaultUnlocked(false);
    setPlanOverview(null);
    setSection('home');
    setPublicView('auth');
    setAuthMode('login');
  }, []);

  const handleAuthSuccess = useCallback((nextToken: string, nextUser: User) => {
    clearMemoryCache();
    setAccessToken(nextToken);
    setToken(nextToken);
    setUser(nextUser);
    setPreferences(null);
    setPreferencesLoaded(false);
    setOnboardingSkipped(false);
    setOnboardingReopened(false);
    setVerificationBannerDismissed(false);
    setBannerFeedback(null);
    setFinanceVaultUnlocked(false);
    setSection('home');
    setAuthError(null);
    setAuthNotice(null);
  }, []);

  const handleLogout = useCallback(() => {
    void logoutServerSession().finally(() => {
      clearClientSession();
    });
  }, [clearClientSession]);

  useEffect(() => {
    setSessionHandlers({
      onExpired: clearClientSession,
      onRefreshed: (session) => {
        setToken(session.token);
        setUser(session.user);
      },
    });
  }, [clearClientSession]);

  // Silent session restore on page load via httpOnly refresh cookie (StrictMode-safe)
  useEffect(() => {
    let cancelled = false;

    refreshSession()
      .then((session) => {
        if (cancelled) return;
        if (session) {
          setAccessToken(session.token);
          setToken(session.token);
          setUser(session.user);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setBootstrapping(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Load user preferences (timezone + onboarding state) and active plan/workspaces whenever authenticated
  useEffect(() => {
    if (!token) {
      return;
    }

    let cancelled = false;
    fetchMyPreferencesApi(token)
      .then((loaded) => {
        if (cancelled) return;
        setPreferences(loaded);
        setPreferencesLoaded(true);
      })
      .catch(() => {
        if (!cancelled) {
          setPreferencesLoaded(true);
        }
      });

    fetchPlanOverview(token)
      .then((overview) => {
        if (!cancelled) {
          setPlanOverview(overview);
        }
      })
      .catch(() => {
        // Non-blocking
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleAuthSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (authLoading) return;

    setAuthLoading(true);
    setAuthError(null);
    setAuthNotice(null);

    try {
      if (authMode === 'forgot') {
        const res = await forgotPasswordApi(email);
        setAuthNotice(res.message);
        return;
      }

      const response =
        authMode === 'register'
          ? await registerAccount({ name, email, password })
          : await loginAccount({ email, password });
      handleAuthSuccess(response.token, response.user);
      setPassword('');
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Falha na autenticação.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleBannerResend = async () => {
    if (!token || resendingBanner) return;
    setResendingBanner(true);
    setBannerFeedback(null);
    try {
      const res = await resendVerificationApi(token);
      if (res.alreadyVerified) {
        setUser((prev) => (prev ? { ...prev, emailVerified: true } : prev));
      } else {
        setBannerFeedback(res.message);
      }
    } catch (err: unknown) {
      setBannerFeedback(
        err instanceof Error ? err.message : 'Não foi possível reenviar a verificação.'
      );
    } finally {
      setResendingBanner(false);
    }
  };

  const handleEmailVerified = useCallback(() => {
    setUser((prev) => (prev ? { ...prev, emailVerified: true } : prev));
  }, []);

  const handlePlanOverviewUpdated = useCallback((overview: PlanOverviewResponse) => {
    setPlanOverview(overview);
    setUser((prev) =>
      prev && prev.plan_tier !== overview.plan_tier
        ? { ...prev, plan_tier: overview.plan_tier }
        : prev
    );
  }, []);

  if (urlAction?.type === 'reset-password') {
    return (
      <ResetPasswordView
        token={urlAction.token}
        onDone={() => {
          setUrlAction(null);
          clearClientSession();
          setAuthMode('login');
        }}
      />
    );
  }

  if (urlAction?.type === 'verify-email') {
    return (
      <VerifyEmailView
        token={urlAction.token}
        presetResult={urlAction.presetResult}
        isAuthenticated={Boolean(token)}
        onVerified={handleEmailVerified}
        onContinue={() => {
          setUrlAction(null);
          if (!token) {
            setPublicView('auth');
            setAuthMode('login');
          }
        }}
      />
    );
  }

  if (bootstrapping) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-slate-50 text-sm text-slate-500 dark:bg-slate-950 dark:text-slate-400">
        Verificando sessão...
      </div>
    );
  }

  if (!token) {
    if (publicView === 'landing') {
      return (
        <PublicLanding
          onOpenLogin={() => {
            setAuthMode('login');
            setAuthError(null);
            setAuthNotice(null);
            setPublicView('auth');
          }}
          onOpenRegister={() => {
            setAuthMode('register');
            setAuthError(null);
            setAuthNotice(null);
            setPublicView('auth');
          }}
        />
      );
    }

    return (
      <div className="grid min-h-dvh grid-cols-1 bg-slate-50 text-slate-900 lg:grid-cols-12 dark:bg-slate-950 dark:text-slate-100">
        {/* Left Editorial Panel (desktop) */}
        <aside className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-indigo-600 via-indigo-700 to-slate-900 p-10 text-white lg:col-span-5 lg:flex dark:from-indigo-950 dark:via-slate-900 dark:to-slate-950">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-sky-400/20 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 -left-24 h-80 w-80 rounded-full bg-emerald-400/15 blur-3xl"
          />

          <div className="relative z-10 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setPublicView('landing')}
              className="inline-flex items-center gap-2.5 text-left transition-opacity hover:opacity-85"
            >
              <BrandMark className="h-8 w-8 shrink-0" />
              <span className="text-lg font-bold tracking-tight">Core Planner</span>
            </button>
          </div>

          <div className="relative z-10 space-y-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-indigo-200">
                Planejamento pessoal
              </p>
              <h2 className="mt-2 text-3xl font-bold leading-tight tracking-tight">
                Sua rotina, finanças e saúde no mesmo compasso.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-indigo-100/85">
                Centralize compromissos, treinos, estudos, idiomas e finanças protegidas
                por cofre de PIN em uma experiência rápida e privada.
              </p>
            </div>

            <ul className="space-y-3 text-xs text-indigo-100/90">
              <li className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/5 p-3 backdrop-blur-xs">
                <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" />
                <span>
                  <strong className="font-semibold text-white">
                    Agenda &amp; Clima:
                  </strong>{' '}
                  calendário com visão horária, Spotify e Radar de notícias.
                </span>
              </li>
              <li className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/5 p-3 backdrop-blur-xs">
                <Dumbbell className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
                <span>
                  <strong className="font-semibold text-white">
                    Saúde, Estudos &amp; Idiomas:
                  </strong>{' '}
                  cardápio/treino por PDF, Pomodoro, tradutor com áudio e devocional.
                </span>
              </li>
              <li className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/5 p-3 backdrop-blur-xs">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                <span>
                  <strong className="font-semibold text-white">Privacidade real:</strong>{' '}
                  Cofre Financeiro com PIN e controle total para exportar seus dados.
                </span>
              </li>
            </ul>
          </div>

          <div className="relative z-10 flex items-center gap-2 text-xs text-indigo-200/80">
            <Lock className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>Sessão segura com renovação automática e isolamento por conta.</span>
          </div>
        </aside>

        {/* Right Auth Form Column */}
        <div className="relative flex flex-col justify-between px-4 py-6 sm:px-8 lg:col-span-7">
          <div className="mx-auto flex w-full max-w-md items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setPublicView('landing')}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl px-2 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-200/60 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2} />
              <span className="lg:hidden">Core Planner</span>
              <span className="hidden lg:inline">Voltar para apresentação</span>
            </button>
            <ThemeToggle />
          </div>

          <div className="mx-auto my-auto w-full max-w-md py-6">
            <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xl shadow-slate-900/5 sm:p-8 dark:border-slate-800 dark:bg-slate-900 dark:shadow-black/30">
              {/* Brand badge on mobile */}
              <div className="mb-4 flex items-center gap-2.5 lg:hidden">
                <BrandMark className="h-7 w-7 shrink-0" />
                <span className="text-base font-bold tracking-tight">Core Planner</span>
              </div>

              {/* Segmented mode switch (Login | Register) */}
              {authMode !== 'forgot' && (
                <div className="mb-5 grid grid-cols-2 rounded-2xl border border-slate-200 bg-slate-100/80 p-1 dark:border-slate-800 dark:bg-slate-950/70">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('login');
                      setAuthError(null);
                      setAuthNotice(null);
                    }}
                    className={`rounded-xl py-2 text-xs font-semibold transition-colors ${
                      authMode === 'login'
                        ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-800 dark:text-white'
                        : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    Já tenho conta
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('register');
                      setAuthError(null);
                      setAuthNotice(null);
                    }}
                    className={`rounded-xl py-2 text-xs font-semibold transition-colors ${
                      authMode === 'register'
                        ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-800 dark:text-white'
                        : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    Novo cadastro
                  </button>
                </div>
              )}

              <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                {authMode === 'login'
                  ? 'Entrar na sua conta'
                  : authMode === 'register'
                    ? 'Criar conta'
                    : 'Recuperar senha'}
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                {authMode === 'forgot'
                  ? 'Informe seu e-mail cadastrado e enviaremos um link seguro para redefinir sua senha.'
                  : authMode === 'register'
                    ? 'Comece gratuitamente em segundos e personalize seus módulos depois.'
                    : 'Bem-vindo de volta! Acesse seu painel diário com segurança.'}
              </p>

              <form onSubmit={handleAuthSubmit} className="mt-6 space-y-4">
                {authMode === 'register' && (
                  <div>
                    <label
                      htmlFor="auth-name"
                      className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Nome
                    </label>
                    <div className="relative">
                      <UserIcon
                        aria-hidden="true"
                        className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 text-slate-400"
                        strokeWidth={1.75}
                      />
                      <input
                        id="auth-name"
                        type="text"
                        required
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        placeholder="Seu nome"
                        className="min-h-11 w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pr-3.5 pl-10 text-sm text-slate-900 transition-colors focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-900"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="auth-email"
                    className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    E-mail
                  </label>
                  <div className="relative">
                    <Mail
                      aria-hidden="true"
                      className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 text-slate-400"
                      strokeWidth={1.75}
                    />
                    <input
                      id="auth-email"
                      type="email"
                      required
                      maxLength={254}
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      placeholder="voce@exemplo.com"
                      className="min-h-11 w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pr-3.5 pl-10 text-sm text-slate-900 transition-colors focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-900"
                    />
                  </div>
                </div>

                {authMode !== 'forgot' && (
                  <div>
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <label
                        htmlFor="auth-password"
                        className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                      >
                        Senha
                      </label>
                      {authMode === 'login' && (
                        <button
                          type="button"
                          onClick={() => {
                            setAuthMode('forgot');
                            setAuthError(null);
                            setAuthNotice(null);
                          }}
                          className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                        >
                          Esqueci minha senha
                        </button>
                      )}
                    </div>
                    <PasswordInput
                      id="auth-password"
                      required
                      minLength={authMode === 'register' ? 8 : 1}
                      autoComplete={
                        authMode === 'register' ? 'new-password' : 'current-password'
                      }
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      placeholder="••••••••"
                      className="min-h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 transition-colors focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-900"
                    />
                    {authMode === 'register' && (
                      <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">
                        Use pelo menos 8 caracteres.
                      </p>
                    )}
                  </div>
                )}

                {authError && (
                  <p
                    role="alert"
                    className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/60 dark:text-rose-300"
                  >
                    {authError}
                  </p>
                )}

                {authNotice && (
                  <p
                    role="status"
                    className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-200"
                  >
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0"
                      strokeWidth={1.75}
                    />
                    <span>{authNotice}</span>
                  </p>
                )}

                <button
                  type="submit"
                  disabled={authLoading}
                  className="min-h-11 w-full rounded-xl bg-gradient-to-r from-indigo-600 to-sky-600 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-indigo-600/20 transition-all hover:from-indigo-500 hover:to-sky-500 disabled:opacity-50 dark:from-indigo-500 dark:to-sky-500"
                >
                  {authLoading
                    ? 'Aguarde...'
                    : authMode === 'login'
                      ? 'Entrar'
                      : authMode === 'register'
                        ? 'Cadastrar'
                        : 'Enviar link de recuperação'}
                </button>
              </form>

              {authMode === 'forgot' && (
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setAuthError(null);
                    setAuthNotice(null);
                  }}
                  className="mt-4 inline-flex min-h-10 w-full items-center justify-center gap-1.5 text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2} />
                  Voltar para o login
                </button>
              )}
            </div>
          </div>

          <p className="text-center text-[11px] text-slate-400 dark:text-slate-500">
            Core Planner · Seus dados permanecem privados na sua conta.
          </p>
        </div>
      </div>
    );
  }

  if (!preferencesLoaded) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-slate-50 text-sm text-slate-500 dark:bg-slate-950 dark:text-slate-400">
        Carregando preferências...
      </div>
    );
  }

  const shouldShowOnboarding =
    onboardingReopened ||
    (!onboardingSkipped &&
      preferences !== null &&
      preferences.onboarding_completed_at === null);

  if (shouldShowOnboarding) {
    return (
      <OnboardingFlow
        token={token}
        initialPreferences={preferences}
        onSkip={() => {
          setOnboardingSkipped(true);
          setOnboardingReopened(false);
          setSection('home');
        }}
        onComplete={(updated) => {
          setPreferences(updated);
          setOnboardingReopened(false);
          setOnboardingSkipped(false);
          setSection(updated.onboarding_focus ?? 'home');
        }}
      />
    );
  }

  const effectiveSection: NavSection =
    section !== 'home' &&
    section !== 'account' &&
    preferences?.visible_modules &&
    !preferences.visible_modules.includes(section)
      ? 'home'
      : section;

  const sharedWorkspaceForSection =
    planOverview?.workspaces.find((ws) =>
      ws.shared_modules.includes(effectiveSection as ShareableModuleId)
    ) ?? null;

  return (
    <AppShell
      activeSection={effectiveSection}
      onSelectSection={setSection}
      user={user}
      avatarUrl={preferences?.avatar_url}
      visibleModules={preferences?.visible_modules}
    >
      {sharedWorkspaceForSection && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200/80 bg-indigo-50/60 px-3.5 py-2 text-xs text-indigo-900 dark:border-indigo-900/60 dark:bg-indigo-950/40 dark:text-indigo-200">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <Users className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
            Módulo compartilhado no espaço{' '}
            <strong>{sharedWorkspaceForSection.name}</strong> (
            {sharedWorkspaceForSection.plan_tier === 'family' ? 'Família' : 'Casal'}).
          </span>
          <span className="text-[11px] opacity-80">
            Dados pessoais e Cofre de Finanças permanecem privados.
          </span>
        </div>
      )}
      {user && !user.emailVerified && !verificationBannerDismissed && (
        <div
          role="status"
          className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200/90 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200"
        >
          <div className="flex min-w-0 items-center gap-2">
            <MailWarning className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            <span className="min-w-0">
              {bannerFeedback ??
                'Seu e-mail ainda não foi verificado. Você pode continuar usando o app normalmente.'}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              disabled={resendingBanner}
              onClick={() => void handleBannerResend()}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-100 disabled:opacity-50 dark:border-amber-800 dark:bg-slate-900 dark:text-amber-200 dark:hover:bg-amber-950"
            >
              <Send className="h-3 w-3" strokeWidth={1.75} />
              {resendingBanner ? 'Enviando...' : 'Reenviar verificação'}
            </button>
            <button
              type="button"
              aria-label="Dispensar aviso de verificação por 7 dias"
              onClick={() => {
                setVerificationBannerDismissed(true);
                try {
                  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
                  window.localStorage.setItem(
                    'core-planner:verify-banner-dismissed-until',
                    String(Date.now() + sevenDaysMs)
                  );
                } catch {
                  // Ignore storage errors
                }
              }}
              className="flex h-6 w-6 items-center justify-center rounded-md text-amber-800/80 hover:bg-amber-100 dark:text-amber-300 dark:hover:bg-amber-900/50"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
          </div>
        </div>
      )}

      <div key={preferences?.timezone ?? 'default'} className="min-w-0">
        {effectiveSection === 'home' ? (
          <DashboardPage
            token={token}
            userName={user?.name}
            financeVaultLocked={Boolean(
              preferences?.finance_vault_enabled && !financeVaultUnlocked
            )}
            onNavigate={setSection}
            onUnauthorized={clearClientSession}
          />
        ) : effectiveSection === 'habits' ? (
          <HabitsPage token={token} onUnauthorized={clearClientSession} />
        ) : effectiveSection === 'finances' ? (
          preferences?.finance_vault_enabled && !financeVaultUnlocked ? (
            <FinanceVaultGate
              token={token}
              onUnlocked={() => setFinanceVaultUnlocked(true)}
              onUnauthorized={clearClientSession}
            />
          ) : (
            <div className="space-y-3">
              {preferences?.finance_vault_enabled && (
                <div className="flex items-center justify-end">
                  <button
                    type="button"
                    onClick={() => setFinanceVaultUnlocked(false)}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Lock className="h-3.5 w-3.5" strokeWidth={1.75} />
                    Bloquear Finanças
                  </button>
                </div>
              )}
              <FinancePage token={token} onUnauthorized={clearClientSession} />
            </div>
          )
        ) : effectiveSection === 'shopping' ? (
          <ShoppingPage token={token} onUnauthorized={clearClientSession} />
        ) : effectiveSection === 'reading' ? (
          <ReadingPage token={token} onUnauthorized={clearClientSession} />
        ) : effectiveSection === 'meals' ? (
          <MealsPage token={token} onUnauthorized={clearClientSession} />
        ) : effectiveSection === 'personal' ? (
          <PersonalPage token={token} onUnauthorized={clearClientSession} />
        ) : (
          <AccountPage
            token={token}
            user={user}
            preferences={preferences}
            onPreferencesUpdated={(updated) => setPreferences(updated)}
            onVaultStatusChanged={() => setFinanceVaultUnlocked(false)}
            onPlanOverviewUpdated={handlePlanOverviewUpdated}
            onReopenOnboarding={() => setOnboardingReopened(true)}
            onTokenUpdated={(nextToken) => setToken(nextToken)}
            onUserEmailVerified={handleEmailVerified}
            onLogout={handleLogout}
            onUnauthorized={clearClientSession}
          />
        )}
      </div>
    </AppShell>
  );
}
