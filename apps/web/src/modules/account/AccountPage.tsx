import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Download,
  Globe,
  KeyRound,
  LogOut,
  MailCheck,
  MailWarning,
  MonitorOff,
  Palette,
  Plus,
  Quote,
  RotateCcw,
  Send,
  SlidersHorizontal,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import type {
  AccentColor,
  PersonalNote,
  User,
  UserPreferences,
} from '@core-planner/shared-types';
import { invalidateCachePrefix } from '../../shared/cache/memoryCache';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';
import { COMMON_TIMEZONES, getLocalTodayKey } from '../../shared/utils/date';
import { resendVerificationApi } from '../auth/auth.api';
import { ApiError } from '../habits/habits.api';
import { updateMyPreferencesApi } from '../onboarding/onboarding.api';
import { createPersonalNoteApi, fetchPersonalNotes } from '../personal/personal.api';
import {
  changeMyPasswordApi,
  deleteMyAccountApi,
  exportMyDataApi,
  logoutAllSessionsApi,
} from './account.api';
import { AccountConfirmModal, type AccountConfirmModalMode } from './AccountConfirmModal';

const ACCENT_OPTIONS: Array<{ value: AccentColor; label: string; dotClass: string }> = [
  { value: 'indigo', label: 'Índigo', dotClass: 'bg-indigo-600' },
  { value: 'emerald', label: 'Esmeralda', dotClass: 'bg-emerald-600' },
  { value: 'sky', label: 'Azul', dotClass: 'bg-sky-600' },
  { value: 'amber', label: 'Âmbar', dotClass: 'bg-amber-500' },
  { value: 'violet', label: 'Violeta', dotClass: 'bg-violet-600' },
  { value: 'rose', label: 'Rosa', dotClass: 'bg-rose-600' },
  { value: 'slate', label: 'Neutro', dotClass: 'bg-slate-600' },
];

interface AccountPageProps {
  token: string;
  user: User | null;
  preferences: UserPreferences | null;
  onPreferencesUpdated: (preferences: UserPreferences) => void;
  onReopenOnboarding: () => void;
  onTokenUpdated: (nextToken: string) => void;
  onUserEmailVerified: () => void;
  onLogout: () => void;
  onUnauthorized: () => void;
}

export function AccountPage({
  token,
  user,
  preferences,
  onPreferencesUpdated,
  onReopenOnboarding,
  onTokenUpdated,
  onUserEmailVerified,
  onLogout,
  onUnauthorized,
}: AccountPageProps) {
  const [exporting, setExporting] = useState(false);
  const [resendingVerification, setResendingVerification] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Preferences state
  const [timezoneInput, setTimezoneInput] = useState<string>(
    preferences?.timezone ?? 'America/Sao_Paulo'
  );
  const [savingTimezone, setSavingTimezone] = useState(false);
  const [savingAccent, setSavingAccent] = useState(false);

  // Own phrases state (reuses /personal/notes motivation & affirmation)
  const [phrases, setPhrases] = useState<PersonalNote[]>([]);
  const [phraseKind, setPhraseKind] = useState<'motivation' | 'affirmation'>(
    'motivation'
  );
  const [phraseText, setPhraseText] = useState('');
  const [savingPhrase, setSavingPhrase] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchPersonalNotes(token)
      .then((notes) => {
        if (cancelled) return;
        setPhrases(
          notes.filter((n) => n.kind === 'motivation' || n.kind === 'affirmation')
        );
      })
      .catch(() => {
        // Non-blocking in Account
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  // Change password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);

  // Accessible destructive confirmation modal state + focus restoration
  const [activeModal, setActiveModal] = useState<AccountConfirmModalMode | null>(null);
  const lastTriggerRef = useRef<HTMLButtonElement | null>(null);

  const openModal = (
    mode: AccountConfirmModalMode,
    triggerElement: HTMLButtonElement | null
  ) => {
    lastTriggerRef.current = triggerElement;
    setActiveModal(mode);
  };

  const closeModal = useCallback(() => {
    setActiveModal(null);
    requestAnimationFrame(() => {
      lastTriggerRef.current?.focus();
    });
  }, []);

  const handleSaveTimezone = async (event: FormEvent) => {
    event.preventDefault();
    if (savingTimezone) return;

    setSavingTimezone(true);
    setError(null);
    setStatusMessage(null);
    try {
      const updated = await updateMyPreferencesApi(token, { timezone: timezoneInput });
      onPreferencesUpdated(updated);
      setStatusMessage('Fuso horário atualizado com sucesso.');
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : 'Erro ao salvar fuso horário.');
    } finally {
      setSavingTimezone(false);
    }
  };

  const handleSaveAccent = async (nextAccent: AccentColor) => {
    if (savingAccent || preferences?.accent_color === nextAccent) return;
    setSavingAccent(true);
    setError(null);
    setStatusMessage(null);
    try {
      const updated = await updateMyPreferencesApi(token, { accent_color: nextAccent });
      onPreferencesUpdated(updated);
      setStatusMessage('Paleta de destaque atualizada.');
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : 'Erro ao salvar paleta.');
    } finally {
      setSavingAccent(false);
    }
  };

  const handleAddPhrase = async (event: FormEvent) => {
    event.preventDefault();
    if (savingPhrase) return;
    const trimmed = phraseText.trim();
    if (!trimmed) {
      setError('Digite uma frase antes de adicionar.');
      return;
    }

    setSavingPhrase(true);
    setError(null);
    setStatusMessage(null);
    try {
      const created = await createPersonalNoteApi(token, {
        kind: phraseKind,
        title: phraseKind === 'motivation' ? 'Motivação' : 'Afirmação',
        content: trimmed,
      });
      invalidateCachePrefix('personal:');
      invalidateCachePrefix('dashboard:');
      setPhrases((prev) => [created, ...prev]);
      setPhraseText('');
      setStatusMessage('Frase adicionada à sua rotação diária.');
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : 'Erro ao salvar frase.');
    } finally {
      setSavingPhrase(false);
    }
  };

  const handleExport = async () => {
    if (exporting) return;

    setExporting(true);
    setError(null);
    setStatusMessage(null);

    try {
      const exported = await exportMyDataApi(token);
      const blob = new Blob([JSON.stringify(exported, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      try {
        const link = document.createElement('a');
        link.href = url;
        link.download = `core-planner-export-${getLocalTodayKey()}.json`;
        document.body.appendChild(link);
        link.click();
        link.remove();
      } finally {
        URL.revokeObjectURL(url);
      }
      setStatusMessage('Exportação concluída. O arquivo JSON foi baixado.');
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : 'Erro ao exportar dados.');
    } finally {
      setExporting(false);
    }
  };

  const handleChangePassword = async (event: FormEvent) => {
    event.preventDefault();
    if (changingPassword) return;

    setChangingPassword(true);
    setError(null);
    setStatusMessage(null);

    try {
      const nextToken = await changeMyPasswordApi(token, currentPassword, newPassword);
      onTokenUpdated(nextToken);
      setCurrentPassword('');
      setNewPassword('');
      setStatusMessage('Senha alterada com sucesso. As demais sessões foram encerradas.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao alterar senha.');
    } finally {
      setChangingPassword(false);
    }
  };

  const handleResendVerification = async () => {
    if (resendingVerification) return;

    setResendingVerification(true);
    setError(null);
    setStatusMessage(null);
    try {
      const res = await resendVerificationApi(token);
      if (res.alreadyVerified) {
        onUserEmailVerified();
      }
      setStatusMessage(res.message);
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(
        err instanceof Error ? err.message : 'Erro ao reenviar o e-mail de verificação.'
      );
    } finally {
      setResendingVerification(false);
    }
  };

  const handleConfirmLogoutAll = async () => {
    try {
      await logoutAllSessionsApi(token);
      onUnauthorized();
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      throw err;
    }
  };

  const handleConfirmDeleteAccount = async (password: string) => {
    await deleteMyAccountApi(token, password);
    onUnauthorized();
  };

  const AccountIcon = MODULE_THEMES.account.icon;
  const focusTheme = preferences?.onboarding_focus
    ? MODULE_THEMES[preferences.onboarding_focus]
    : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span
            aria-hidden="true"
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${MODULE_THEMES.account.iconPill}`}
          >
            <AccountIcon className="h-5 w-5" strokeWidth={1.75} />
          </span>
          <div className="min-w-0">
            <h1 className="text-xl font-semibold tracking-tight">Conta</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Perfil, preferências de rotina, segurança, exportação e controle da conta.
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
          <span>{error}</span>
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-200"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* 1. Perfil e Sessões */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.account.iconPill}`}
          >
            <UserIcon className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <div>
            <h2 className="text-base font-semibold tracking-tight">Perfil e Sessões</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Informações da conta autenticada e controle dos dispositivos conectados.
            </p>
          </div>
        </div>

        {user ? (
          <dl className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 text-sm sm:grid-cols-3 dark:border-slate-800/80 dark:bg-slate-950/40">
            <div className="min-w-0">
              <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Nome
              </dt>
              <dd className="mt-0.5 truncate font-medium text-slate-900 dark:text-slate-100">
                {user.name}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                E-mail
              </dt>
              <dd className="mt-0.5 break-all font-medium text-slate-900 dark:text-slate-100">
                {user.email}
              </dd>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                {user.emailVerified ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                    <MailCheck className="h-3 w-3" strokeWidth={1.75} />
                    Verificado
                  </span>
                ) : (
                  <>
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                      <MailWarning className="h-3 w-3" strokeWidth={1.75} />
                      Pendente
                    </span>
                    <button
                      type="button"
                      disabled={resendingVerification}
                      onClick={() => void handleResendVerification()}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-500 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Send className="h-3 w-3" strokeWidth={1.75} />
                      {resendingVerification ? 'Enviando...' : 'Reenviar verificação'}
                    </button>
                  </>
                )}
              </div>
            </div>
            <div className="min-w-0">
              <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Plano
              </dt>
              <dd className="mt-1">
                <span
                  className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase ${MODULE_THEMES.account.badge}`}
                >
                  {user.plan_tier}
                </span>
              </dd>
            </div>
          </dl>
        ) : (
          <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">Sessão ativa.</p>
        )}

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-500 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <LogOut className="h-4 w-4" strokeWidth={1.75} />
            Sair deste dispositivo
          </button>
          <button
            type="button"
            onClick={(event) => openModal('logout-all', event.currentTarget)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-500 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <MonitorOff className="h-4 w-4" strokeWidth={1.75} />
            Encerrar todas as sessões
          </button>
        </div>
      </section>

      {/* 2. Preferências e Onboarding */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              aria-hidden="true"
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.account.iconPill}`}
            >
              <SlidersHorizontal className="h-4 w-4" strokeWidth={1.75} />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-semibold tracking-tight">
                Preferências e Onboarding
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Ajuste seu fuso horário ou reabra o fluxo inicial para revisar foco e
                meta.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onReopenOnboarding}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-500 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
            Reabrir onboarding
          </button>
        </div>

        {preferences && (
          <dl className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 text-sm sm:grid-cols-2 dark:border-slate-800/80 dark:bg-slate-950/40">
            <div className="min-w-0">
              <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Foco inicial
              </dt>
              <dd className="mt-1">
                {focusTheme ? (
                  <span
                    className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${focusTheme.badge}`}
                  >
                    {focusTheme.label}
                  </span>
                ) : (
                  <span className="text-slate-500 dark:text-slate-400">Não definido</span>
                )}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Meta atual
              </dt>
              <dd className="mt-0.5 break-words text-slate-700 dark:text-slate-200">
                {preferences.onboarding_goal || 'Não definida'}
              </dd>
            </div>
          </dl>
        )}

        <form
          onSubmit={handleSaveTimezone}
          className="mt-4 flex flex-wrap items-end gap-2.5"
        >
          <div className="min-w-0 flex-1 sm:max-w-sm">
            <label
              htmlFor="account-timezone"
              className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              <Globe className="h-3.5 w-3.5 text-slate-400" strokeWidth={1.75} />
              Fuso horário
            </label>
            <select
              id="account-timezone"
              value={timezoneInput}
              onChange={(event) => setTimezoneInput(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            >
              {COMMON_TIMEZONES.map((tz) => (
                <option key={tz.value} value={tz.value}>
                  {tz.label}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            disabled={savingTimezone}
            className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-500 disabled:opacity-50 dark:bg-slate-200 dark:text-slate-900 dark:hover:bg-white"
          >
            {savingTimezone ? 'Salvando...' : 'Salvar fuso'}
          </button>
        </form>

        {/* Paleta de destaque */}
        <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
          <p className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
            <Palette className="h-3.5 w-3.5 text-slate-400" strokeWidth={1.75} />
            Paleta de destaque
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {ACCENT_OPTIONS.map((opt) => {
              const active = (preferences?.accent_color ?? 'indigo') === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={savingAccent}
                  onClick={() => void handleSaveAccent(opt.value)}
                  aria-pressed={active}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                    active
                      ? 'border-slate-800 bg-slate-900 text-white dark:border-slate-200 dark:bg-slate-100 dark:text-slate-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`h-2.5 w-2.5 rounded-full ${opt.dotClass}`}
                  />
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Frases próprias */}
        <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
          <p className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
            <Quote className="h-3.5 w-3.5 text-slate-400" strokeWidth={1.75} />
            Frases próprias ({phrases.length})
          </p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Suas motivações e afirmações entram automaticamente na Frase do Dia.
          </p>

          <form
            onSubmit={handleAddPhrase}
            className="mt-3 flex flex-wrap items-center gap-2"
          >
            <select
              value={phraseKind}
              onChange={(event) =>
                setPhraseKind(event.target.value as 'motivation' | 'affirmation')
              }
              aria-label="Tipo de frase"
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs focus:border-slate-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="motivation">Motivação</option>
              <option value="affirmation">Afirmação</option>
            </select>
            <input
              type="text"
              required
              maxLength={240}
              value={phraseText}
              onChange={(event) => setPhraseText(event.target.value)}
              placeholder="Escreva uma frase para sua rotina..."
              aria-label="Nova frase própria"
              className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
            <button
              type="submit"
              disabled={savingPhrase}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-900 disabled:opacity-50 dark:bg-slate-200 dark:text-slate-900 dark:hover:bg-white"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2} />
              {savingPhrase ? 'Salvando...' : 'Adicionar'}
            </button>
          </form>

          {phrases.length > 0 && (
            <ul className="mt-3 space-y-1.5">
              {phrases.slice(0, 4).map((note) => (
                <li
                  key={note.id}
                  className="rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-200"
                >
                  “{note.content}”
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* 3. Segurança / Alterar Senha */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.account.iconPill}`}
          >
            <KeyRound className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <div>
            <h2 className="text-base font-semibold tracking-tight">Segurança e Senha</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Ao trocar sua senha, todas as outras sessões ativas são encerradas
              automaticamente.
            </p>
          </div>
        </div>

        <form onSubmit={handleChangePassword} className="mt-4 max-w-md space-y-3">
          <div>
            <label
              htmlFor="account-current-password"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Senha atual
            </label>
            <input
              id="account-current-password"
              type="password"
              required
              autoComplete="current-password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label
              htmlFor="account-new-password"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Nova senha (mínimo 8 caracteres)
            </label>
            <input
              id="account-new-password"
              type="password"
              required
              minLength={8}
              maxLength={128}
              autoComplete="new-password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <button
            type="submit"
            disabled={changingPassword}
            className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-500 disabled:opacity-50 dark:bg-slate-200 dark:text-slate-900 dark:hover:bg-white"
          >
            {changingPassword ? 'Atualizando...' : 'Atualizar senha'}
          </button>
        </form>
      </section>

      {/* 4. Portabilidade de Dados */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              aria-hidden="true"
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.account.iconPill}`}
            >
              <Download className="h-4 w-4" strokeWidth={1.75} />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-semibold tracking-tight">
                Portabilidade de Dados
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Baixe um JSON completo com perfil, hábitos, finanças, compras, leitura,
                alimentação e desenvolvimento pessoal.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExport()}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-slate-800 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-500 disabled:opacity-50 dark:bg-slate-200 dark:text-slate-900 dark:hover:bg-white"
          >
            <Download className="h-4 w-4" strokeWidth={1.75} />
            {exporting ? 'Exportando...' : 'Exportar meus dados'}
          </button>
        </div>
      </section>

      {/* 5. Zona de Perigo (sóbria) */}
      <section className="rounded-xl border border-rose-200/80 bg-white p-5 shadow-xs dark:border-rose-900/50 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              aria-hidden="true"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400"
            >
              <AlertTriangle className="h-4 w-4" strokeWidth={1.75} />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                Zona de Perigo
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Excluir sua conta remove permanentemente todos os dados e encerra todas as
                sessões.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={(event) => openModal('delete-account', event.currentTarget)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-rose-300/90 px-3.5 py-2 text-sm font-medium text-rose-700 transition-colors hover:bg-rose-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-500 dark:border-rose-800/80 dark:text-rose-300 dark:hover:bg-rose-950/50"
          >
            <Trash2 className="h-4 w-4" strokeWidth={1.75} />
            Excluir minha conta
          </button>
        </div>
      </section>

      {activeModal && (
        <AccountConfirmModal
          mode={activeModal}
          onClose={closeModal}
          onConfirmLogoutAll={handleConfirmLogoutAll}
          onConfirmDeleteAccount={handleConfirmDeleteAccount}
        />
      )}
    </div>
  );
}
