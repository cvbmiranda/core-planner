import { useState, type FormEvent } from 'react';
import type { User } from '@core-planner/shared-types';
import { AppShell, type NavSection } from './shared/components/AppShell';
import { ThemeToggle } from './shared/components/ThemeToggle';
import { clearMemoryCache } from './shared/cache/memoryCache';
import { AccountPage } from './modules/account/AccountPage';
import { DashboardPage } from './modules/dashboard/DashboardPage';
import { FinancePage } from './modules/finance/FinancePage';
import { HabitsPage } from './modules/habits/HabitsPage';
import { loginAccount, registerAccount } from './modules/habits/habits.api';
import { MealsPage } from './modules/meals/MealsPage';
import { PersonalPage } from './modules/personal/PersonalPage';
import { ReadingPage } from './modules/reading/ReadingPage';
import { ShoppingPage } from './modules/shopping/ShoppingPage';

const TOKEN_STORAGE_KEY = 'core-planner-token';
const USER_STORAGE_KEY = 'core-planner-user';

function readStoredUser(): User | null {
  try {
    const raw = window.localStorage.getItem(USER_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}

export function App() {
  const [token, setToken] = useState<string | null>(() =>
    window.localStorage.getItem(TOKEN_STORAGE_KEY)
  );
  const [user, setUser] = useState<User | null>(readStoredUser);
  const [section, setSection] = useState<NavSection>('home');

  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const handleAuthSuccess = (nextToken: string, nextUser: User) => {
    clearMemoryCache();
    window.localStorage.setItem(TOKEN_STORAGE_KEY, nextToken);
    window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(nextUser));
    setToken(nextToken);
    setUser(nextUser);
    setSection('home');
    setAuthError(null);
  };

  const handleLogout = () => {
    clearMemoryCache();
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    window.localStorage.removeItem(USER_STORAGE_KEY);
    setToken(null);
    setUser(null);
    setSection('home');
  };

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
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Falha na autenticação.');
    } finally {
      setAuthLoading(false);
    }
  };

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
              {authLoading
                ? 'Aguarde...'
                : authMode === 'login'
                  ? 'Entrar'
                  : 'Cadastrar'}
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

  return (
    <AppShell activeSection={section} onSelectSection={setSection}>
      {section === 'home' ? (
        <DashboardPage
          token={token}
          onNavigate={setSection}
          onUnauthorized={handleLogout}
        />
      ) : section === 'habits' ? (
        <HabitsPage token={token} onUnauthorized={handleLogout} />
      ) : section === 'finances' ? (
        <FinancePage token={token} onUnauthorized={handleLogout} />
      ) : section === 'shopping' ? (
        <ShoppingPage token={token} onUnauthorized={handleLogout} />
      ) : section === 'reading' ? (
        <ReadingPage token={token} onUnauthorized={handleLogout} />
      ) : section === 'meals' ? (
        <MealsPage token={token} onUnauthorized={handleLogout} />
      ) : section === 'personal' ? (
        <PersonalPage token={token} onUnauthorized={handleLogout} />
      ) : (
        <AccountPage
          token={token}
          user={user}
          onLogout={handleLogout}
          onUnauthorized={handleLogout}
        />
      )}
    </AppShell>
  );
}
