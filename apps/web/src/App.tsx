import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { User, UserPreferences } from '@core-planner/shared-types';
import { AppShell, type NavSection } from './shared/components/AppShell';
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
import { DashboardPage } from './modules/dashboard/DashboardPage';
import { FinancePage } from './modules/finance/FinancePage';
import { HabitsPage } from './modules/habits/HabitsPage';
import { loginAccount, registerAccount } from './modules/habits/habits.api';
import { MealsPage } from './modules/meals/MealsPage';
import { OnboardingFlow } from './modules/onboarding/OnboardingFlow';
import { fetchMyPreferencesApi } from './modules/onboarding/onboarding.api';
import { PersonalPage } from './modules/personal/PersonalPage';
import { ReadingPage } from './modules/reading/ReadingPage';
import { ShoppingPage } from './modules/shopping/ShoppingPage';

export function App() {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [preferences, setPreferences] = useState<UserPreferences | null>(null);
  const [preferencesLoaded, setPreferencesLoaded] = useState(false);
  const [onboardingSkipped, setOnboardingSkipped] = useState(false);
  const [onboardingReopened, setOnboardingReopened] = useState(false);
  const [bootstrapping, setBootstrapping] = useState(true);
  const [section, setSection] = useState<NavSection>('home');

  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const clearClientSession = useCallback(() => {
    clearAccessToken();
    clearMemoryCache();
    setActiveTimeZone(null);
    setToken(null);
    setUser(null);
    setPreferences(null);
    setPreferencesLoaded(false);
    setOnboardingSkipped(false);
    setOnboardingReopened(false);
    setSection('home');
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
    setSection('home');
    setAuthError(null);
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

  // Load user preferences (timezone + onboarding state) whenever authenticated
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

    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleAuthSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setAuthLoading(true);
    setAuthError(null);

    try {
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

  if (bootstrapping) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-slate-50 text-sm text-slate-500 dark:bg-slate-950 dark:text-slate-400">
        Verificando sessão...
      </div>
    );
  }

  if (!token) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-slate-50 px-4 py-8 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        <div className="mb-4 flex w-full max-w-sm items-center justify-between">
          <span className="text-lg font-semibold tracking-tight">Core Planner</span>
          <ThemeToggle />
        </div>

        <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <h1 className="text-lg font-semibold">
            {authMode === 'login' ? 'Entrar na sua conta' : 'Criar conta'}
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Organize hábitos, finanças e compras com isolamento por conta.
          </p>

          <form onSubmit={handleAuthSubmit} className="mt-5 space-y-3.5">
            {authMode === 'register' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Nome
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Seu nome"
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                E-mail
              </label>
              <input
                type="email"
                required
                maxLength={254}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="voce@exemplo.com"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Senha
              </label>
              <input
                type="password"
                required
                minLength={authMode === 'register' ? 8 : 1}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="••••••••"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            {authError && (
              <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="w-full rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700 disabled:opacity-50 dark:bg-indigo-500 dark:hover:bg-indigo-400"
            >
              {authLoading ? 'Aguarde...' : authMode === 'login' ? 'Entrar' : 'Cadastrar'}
            </button>
          </form>

          <button
            type="button"
            onClick={() => {
              setAuthMode((prev) => (prev === 'login' ? 'register' : 'login'));
              setAuthError(null);
            }}
            className="mt-4 w-full text-center text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
          >
            {authMode === 'login'
              ? 'Não tem conta? Criar cadastro'
              : 'Já tem conta? Fazer login'}
          </button>
        </div>
      </div>
    );
  }

  const shouldShowOnboarding =
    onboardingReopened ||
    (preferencesLoaded &&
      !onboardingSkipped &&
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

  return (
    <AppShell activeSection={section} onSelectSection={setSection}>
      <div key={preferences?.timezone ?? 'default'} className="min-w-0">
        {section === 'home' ? (
          <DashboardPage
            token={token}
            onNavigate={setSection}
            onUnauthorized={clearClientSession}
          />
        ) : section === 'habits' ? (
          <HabitsPage token={token} onUnauthorized={clearClientSession} />
        ) : section === 'finances' ? (
          <FinancePage token={token} onUnauthorized={clearClientSession} />
        ) : section === 'shopping' ? (
          <ShoppingPage token={token} onUnauthorized={clearClientSession} />
        ) : section === 'reading' ? (
          <ReadingPage token={token} onUnauthorized={clearClientSession} />
        ) : section === 'meals' ? (
          <MealsPage token={token} onUnauthorized={clearClientSession} />
        ) : section === 'personal' ? (
          <PersonalPage token={token} onUnauthorized={clearClientSession} />
        ) : (
          <AccountPage
            token={token}
            user={user}
            preferences={preferences}
            onPreferencesUpdated={(updated) => setPreferences(updated)}
            onReopenOnboarding={() => setOnboardingReopened(true)}
            onTokenUpdated={(nextToken) => setToken(nextToken)}
            onLogout={handleLogout}
            onUnauthorized={clearClientSession}
          />
        )}
      </div>
    </AppShell>
  );
}
