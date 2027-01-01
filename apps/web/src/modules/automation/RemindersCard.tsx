import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Bell, BellOff, BellRing, CheckCircle2, Mail, Plus, Trash2 } from 'lucide-react';
import type {
  Reminder,
  ReminderChannel,
  ReminderModule,
} from '@core-planner/shared-types';
import { getCached, setCached } from '../../shared/cache/memoryCache';
import { formatLocalDatePtBR, getLocalTodayKey } from '../../shared/utils/date';
import {
  getBrowserNotificationState,
  requestBrowserNotificationPermission,
  showBrowserReminderNotification,
  type BrowserNotificationState,
} from '../../shared/utils/notifications';
import { ApiError } from '../habits/habits.api';
import {
  createReminderApi,
  deleteReminderApi,
  fetchReminders,
  sendReminderEmailApi,
  updateReminderApi,
} from './automation.api';
import { AppSelect } from '../../shared/components/AppSelect';
import { AppDatePicker } from '../../shared/components/AppDatePicker';
import { AppTimePicker } from '../../shared/components/AppTimePicker';

interface RemindersCardProps {
  token: string;
  onUnauthorized: () => void;
}

const MODULE_OPTIONS: Array<{ value: ReminderModule; label: string }> = [
  { value: 'general', label: 'Geral' },
  { value: 'habits', label: 'Hábitos' },
  { value: 'finances', label: 'Finanças' },
  { value: 'shopping', label: 'Compras' },
  { value: 'meals', label: 'Saúde' },
  { value: 'reading', label: 'Mídia & Lazer' },
  { value: 'personal', label: 'Pessoal' },
];

export function RemindersCard({ token, onUnauthorized }: RemindersCardProps) {
  const cacheKey = 'automation:reminders';
  const [reminders, setReminders] = useState<Reminder[]>(
    () => getCached<Reminder[]>(cacheKey) ?? []
  );
  const [title, setTitle] = useState('');
  const [module, setModule] = useState<ReminderModule>('general');
  const [remindDate, setRemindDate] = useState<string>(getLocalTodayKey);
  const [remindTime, setRemindTime] = useState('09:00');
  const [channel, setChannel] = useState<ReminderChannel>('in_app');
  const [submitting, setSubmitting] = useState(false);
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notifState, setNotifState] = useState<BrowserNotificationState>(
    getBrowserNotificationState
  );
  const notifiedIdsRef = useRef<Set<string>>(new Set());

  const loadReminders = useCallback(async () => {
    try {
      const loaded = await fetchReminders(token);
      setCached(cacheKey, loaded);
      setReminders(loaded);
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : 'Erro ao carregar lembretes.');
    }
  }, [token, onUnauthorized]);

  useEffect(() => {
    let cancelled = false;
    fetchReminders(token)
      .then((loaded) => {
        if (cancelled) return;
        setCached(cacheKey, loaded);
        setReminders(loaded);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          onUnauthorized();
          return;
        }
        setError(err instanceof Error ? err.message : 'Erro ao carregar lembretes.');
      });
    return () => {
      cancelled = true;
    };
  }, [token, onUnauthorized]);

  const pendingReminders = reminders.filter((r) => r.status === 'pending');

  // Check due reminders for today when browser notifications are granted (deduplicated per session)
  useEffect(() => {
    if (notifState !== 'granted' || pendingReminders.length === 0) return;

    const todayKey = getLocalTodayKey();
    const now = new Date();
    const currentHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    for (const rem of pendingReminders) {
      if (notifiedIdsRef.current.has(rem.id)) continue;
      if (rem.remind_date === todayKey && rem.remind_time <= currentHHMM) {
        notifiedIdsRef.current.add(rem.id);
        void showBrowserReminderNotification(
          `Core Planner: ${rem.title}`,
          `Lembrete agendado para ${rem.remind_time}.`,
          `reminder-${rem.id}`
        );
      }
    }
  }, [notifState, pendingReminders]);

  const handleEnableNotifications = async () => {
    const next = await requestBrowserNotificationPermission();
    setNotifState(next);
    if (next === 'granted') {
      setNotice('Notificações do navegador ativadas para seus lembretes.');
    } else if (next === 'denied') {
      setNotice(
        'Notificações bloqueadas pelo navegador. Os lembretes continuam funcionando normalmente no app e por e-mail.'
      );
    } else if (next === 'unsupported') {
      setNotice(
        'Este navegador não suporta notificações. Use os avisos no app ou envio por e-mail.'
      );
    }
  };

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    const trimmed = title.trim();
    if (!trimmed) {
      setError('Informe um título para o lembrete.');
      return;
    }

    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      await createReminderApi(token, {
        module,
        title: trimmed,
        remind_date: remindDate,
        remind_time: remindTime,
        channel,
      });
      setTitle('');
      await loadReminders();
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : 'Erro ao criar lembrete.');
    } finally {
      setSubmitting(false);
    }
  };

  const withBusy = async (reminderId: string, action: () => Promise<void>) => {
    setBusyIds((prev) => new Set(prev).add(reminderId));
    setError(null);
    setNotice(null);
    try {
      await action();
      await loadReminders();
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : 'Erro ao atualizar lembrete.');
    } finally {
      setBusyIds((prev) => {
        const next = new Set(prev);
        next.delete(reminderId);
        return next;
      });
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            aria-hidden="true"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300"
          >
            <Bell className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <div className="min-w-0">
            <h2 className="text-base font-semibold tracking-tight">
              Lembretes ({pendingReminders.length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Avisos no app, notificações do navegador/PWA e envio opcional por e-mail.
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {notifState === 'granted' ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
              <BellRing className="h-3 w-3" strokeWidth={1.75} />
              Notificações ativas
            </span>
          ) : notifState === 'default' ? (
            <button
              type="button"
              onClick={() => void handleEnableNotifications()}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 transition-colors hover:bg-indigo-100 dark:border-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:bg-indigo-950"
            >
              <BellRing className="h-3.5 w-3.5" strokeWidth={1.75} />
              Ativar notificações
            </button>
          ) : (
            <span
              title={
                notifState === 'denied'
                  ? 'Permissão negada no navegador; usando fallback no app e e-mail.'
                  : 'Navegador sem suporte a notificações; usando fallback no app e e-mail.'
              }
              className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300"
            >
              <BellOff className="h-3 w-3" strokeWidth={1.75} />
              {notifState === 'denied' ? 'Bloqueadas (fallback ativo)' : 'Apenas no app'}
            </span>
          )}
        </div>
      </div>

      <form
        onSubmit={handleCreate}
        className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-12"
      >
        <input
          type="text"
          required
          maxLength={160}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Ex.: Pagar boleto do condomínio"
          aria-label="Título do lembrete"
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none sm:col-span-4 dark:border-slate-700 dark:bg-slate-800"
        />
        <AppSelect
          value={module}
          onChange={(event) => setModule(event.target.value as ReminderModule)}
          aria-label="Módulo do lembrete"
          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs focus:border-indigo-500 focus:outline-none sm:col-span-2 dark:border-slate-700 dark:bg-slate-800"
        >
          {MODULE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </AppSelect>
        <AppDatePicker
          required
          value={remindDate}
          onChange={(event) => {
            if (event.target.value) setRemindDate(event.target.value);
          }}
          aria-label="Data do lembrete"
          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs focus:border-indigo-500 focus:outline-none sm:col-span-2 dark:border-slate-700 dark:bg-slate-800"
        />
        <AppTimePicker
          required
          value={remindTime}
          onChange={(event) => {
            if (event.target.value) setRemindTime(event.target.value);
          }}
          aria-label="Horário do lembrete"
          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs focus:border-indigo-500 focus:outline-none sm:col-span-2 dark:border-slate-700 dark:bg-slate-800"
        />
        <AppSelect
          value={channel}
          onChange={(event) => setChannel(event.target.value as ReminderChannel)}
          aria-label="Canal do lembrete"
          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs focus:border-indigo-500 focus:outline-none sm:col-span-2 dark:border-slate-700 dark:bg-slate-800"
        >
          <option value="in_app">No app</option>
          <option value="email">E-mail</option>
        </AppSelect>
        <div className="flex justify-end sm:col-span-12">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-indigo-700 disabled:opacity-50 dark:bg-indigo-500 dark:hover:bg-indigo-400"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2} />
            {submitting ? 'Salvando...' : 'Agendar lembrete'}
          </button>
        </div>
      </form>

      {error && (
        <p
          role="alert"
          className="mt-2.5 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
        >
          {error}
        </p>
      )}

      {notice && (
        <p
          role="status"
          className="mt-2.5 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200"
        >
          {notice}
        </p>
      )}

      {pendingReminders.length === 0 ? (
        <p className="mt-4 rounded-lg border border-dashed border-slate-200 px-4 py-5 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          Nenhum lembrete pendente no momento.
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800/80">
          {pendingReminders.slice(0, 6).map((rem) => {
            const busy = busyIds.has(rem.id);
            const moduleLabel =
              MODULE_OPTIONS.find((m) => m.value === rem.module)?.label ?? rem.module;
            return (
              <li
                key={rem.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                    {rem.title}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {moduleLabel} • {formatLocalDatePtBR(rem.remind_date)} às{' '}
                    {rem.remind_time}
                    {rem.email_sent_at ? ' • E-mail enviado' : ''}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {notifState === 'granted' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        void showBrowserReminderNotification(
                          `Core Planner: ${rem.title}`,
                          `${moduleLabel} • ${formatLocalDatePtBR(rem.remind_date)} às ${rem.remind_time}`,
                          `reminder-${rem.id}`
                        ).then((shown) => {
                          setNotice(
                            shown
                              ? `Notificação exibida para "${rem.title}".`
                              : 'Não foi possível exibir notificação no navegador.'
                          );
                        });
                      }}
                      aria-label={`Notificar lembrete ${rem.title} agora`}
                      title="Disparar notificação no navegador"
                      className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-indigo-50 hover:text-indigo-600 disabled:opacity-40 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-300"
                    >
                      <BellRing className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void withBusy(rem.id, async () => {
                        await sendReminderEmailApi(token, rem.id);
                        setNotice(`Aviso de "${rem.title}" enviado por e-mail.`);
                      })
                    }
                    aria-label={`Enviar lembrete ${rem.title} por e-mail`}
                    title="Enviar aviso agora por e-mail"
                    className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-indigo-50 hover:text-indigo-600 disabled:opacity-40 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-300"
                  >
                    <Mail className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void withBusy(rem.id, async () => {
                        await updateReminderApi(token, rem.id, { status: 'done' });
                      })
                    }
                    aria-label={`Concluir lembrete ${rem.title}`}
                    title="Marcar como concluído"
                    className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-emerald-50 hover:text-emerald-600 disabled:opacity-40 dark:hover:bg-emerald-950/60 dark:hover:text-emerald-400"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void withBusy(rem.id, async () => {
                        await deleteReminderApi(token, rem.id);
                      })
                    }
                    aria-label={`Excluir lembrete ${rem.title}`}
                    className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
