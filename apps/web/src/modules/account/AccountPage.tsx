import { useState, type FormEvent } from 'react';
import type { User, UserPreferences } from '@core-planner/shared-types';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';
import { COMMON_TIMEZONES, getLocalTodayKey } from '../../shared/utils/date';
import { ApiError } from '../habits/habits.api';
import { updateMyPreferencesApi } from '../onboarding/onboarding.api';
import {
  changeMyPasswordApi,
  deleteMyAccountApi,
  exportMyDataApi,
  logoutAllSessionsApi,
} from './account.api';

interface AccountPageProps {
  token: string;
  user: User | null;
  preferences: UserPreferences | null;
  onPreferencesUpdated: (preferences: UserPreferences) => void;
  onReopenOnboarding: () => void;
  onTokenUpdated: (nextToken: string) => void;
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
  onLogout,
  onUnauthorized,
}: AccountPageProps) {
  const [exporting, setExporting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Preferences state
  const [timezoneInput, setTimezoneInput] = useState<string>(
    preferences?.timezone ?? 'America/Sao_Paulo'
  );
  const [savingTimezone, setSavingTimezone] = useState(false);

  // Change password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);

  // Logout all state
  const [loggingOutAll, setLoggingOutAll] = useState(false);

  // Delete account state
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirmationText, setDeleteConfirmationText] = useState('');
  const [deleting, setDeleting] = useState(false);

  const handleSaveTimezone = async (event: FormEvent) => {
    event.preventDefault();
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

  const handleExport = async () => {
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

  const handleLogoutAll = async () => {
    setLoggingOutAll(true);
    setError(null);
    try {
      await logoutAllSessionsApi(token);
      onUnauthorized();
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : 'Erro ao encerrar todas as sessões.');
      setLoggingOutAll(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmationText.trim().toUpperCase() !== 'EXCLUIR' || !deletePassword) {
      return;
    }

    setDeleting(true);
    setError(null);
    try {
      await deleteMyAccountApi(token, deletePassword);
      onUnauthorized();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao excluir conta.');
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Conta</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Gerencie sua segurança, sessões ativas, exportação de dados ou exclusão da
          conta.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
        >
          {error}
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-200"
        >
          {statusMessage}
        </div>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-base font-semibold tracking-tight">Perfil e Sessões</h2>
        {user ? (
          <dl className="mt-3 grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Nome
              </dt>
              <dd className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">
                {user.name}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                E-mail
              </dt>
              <dd className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">
                {user.email}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Plano
              </dt>
              <dd className="mt-0.5">
                <span className="inline-flex rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold uppercase text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                  {user.plan_tier}
                </span>
              </dd>
            </div>
          </dl>
        ) : (
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Sessão ativa.</p>
        )}

        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onLogout}
            className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Sair deste dispositivo
          </button>
          <button
            type="button"
            disabled={loggingOutAll}
            onClick={() => void handleLogoutAll()}
            className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {loggingOutAll ? 'Encerrando...' : 'Encerrar todas as sessões'}
          </button>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold tracking-tight">
              Preferências e Onboarding
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Ajuste seu fuso horário ou reabra o fluxo inicial para revisar foco e meta.
            </p>
          </div>
          <button
            type="button"
            onClick={onReopenOnboarding}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Reabrir onboarding
          </button>
        </div>

        {preferences && (
          <dl className="mt-4 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Foco inicial
              </dt>
              <dd className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">
                {preferences.onboarding_focus
                  ? MODULE_THEMES[preferences.onboarding_focus].label
                  : 'Não definido'}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Meta atual
              </dt>
              <dd className="mt-0.5 text-slate-700 dark:text-slate-200">
                {preferences.onboarding_goal || 'Não definida'}
              </dd>
            </div>
          </dl>
        )}

        <form
          onSubmit={handleSaveTimezone}
          className="mt-4 flex flex-wrap items-end gap-2"
        >
          <div className="min-w-0 flex-1 sm:max-w-sm">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Fuso horário
            </label>
            <select
              value={timezoneInput}
              onChange={(event) => setTimezoneInput(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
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
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700 disabled:opacity-50 dark:bg-indigo-500 dark:hover:bg-indigo-400"
          >
            {savingTimezone ? 'Salvando...' : 'Salvar fuso'}
          </button>
        </form>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-base font-semibold tracking-tight">Alterar Senha</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Ao trocar sua senha, todas as outras sessões ativas serão encerradas
          automaticamente.
        </p>

        <form onSubmit={handleChangePassword} className="mt-4 max-w-md space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Senha atual
            </label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Nova senha (mínimo 8 caracteres)
            </label>
            <input
              type="password"
              required
              minLength={8}
              maxLength={128}
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <button
            type="submit"
            disabled={changingPassword}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700 disabled:opacity-50 dark:bg-indigo-500 dark:hover:bg-indigo-400"
          >
            {changingPassword ? 'Atualizando...' : 'Atualizar senha'}
          </button>
        </form>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-base font-semibold tracking-tight">Portabilidade de Dados</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Baixe um arquivo JSON com seu perfil, hábitos, registros, finanças, compras,
          leitura, alimentação e desenvolvimento pessoal.
        </p>
        <div className="mt-4">
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExport()}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700 disabled:opacity-50 dark:bg-indigo-500 dark:hover:bg-indigo-400"
          >
            {exporting ? 'Exportando...' : 'Exportar meus dados'}
          </button>
        </div>
      </section>

      <section className="rounded-xl border border-rose-200 bg-white p-5 shadow-xs dark:border-rose-900/60 dark:bg-slate-900">
        <h2 className="text-base font-semibold tracking-tight text-rose-700 dark:text-rose-400">
          Zona de Perigo
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Excluir sua conta apaga permanentemente todos os seus dados e encerra todas as
          sessões. Esta ação não pode ser desfeita.
        </p>

        {!confirmingDelete ? (
          <div className="mt-4">
            <button
              type="button"
              onClick={() => {
                setConfirmingDelete(true);
                setDeletePassword('');
                setDeleteConfirmationText('');
              }}
              className="rounded-lg border border-rose-300 px-4 py-2 text-sm font-medium text-rose-700 transition-colors hover:bg-rose-50 dark:border-rose-800 dark:text-rose-400 dark:hover:bg-rose-950/60"
            >
              Excluir minha conta
            </button>
          </div>
        ) : (
          <div className="mt-4 space-y-3 rounded-xl border border-rose-200 bg-rose-50/50 p-4 dark:border-rose-900/60 dark:bg-rose-950/30">
            <div>
              <label className="block text-xs font-medium text-rose-800 dark:text-rose-200">
                Informe sua senha atual:
              </label>
              <input
                type="password"
                required
                value={deletePassword}
                onChange={(event) => setDeletePassword(event.target.value)}
                placeholder="Sua senha atual"
                className="mt-1 w-full max-w-xs rounded-lg border border-rose-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-rose-500 focus:outline-none dark:border-rose-800 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-rose-800 dark:text-rose-200">
                Digite <span className="font-bold">EXCLUIR</span> para confirmar:
              </label>
              <input
                type="text"
                value={deleteConfirmationText}
                onChange={(event) => setDeleteConfirmationText(event.target.value)}
                placeholder="EXCLUIR"
                className="mt-1 w-full max-w-xs rounded-lg border border-rose-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-rose-500 focus:outline-none dark:border-rose-800 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => {
                  setConfirmingDelete(false);
                  setDeletePassword('');
                  setDeleteConfirmationText('');
                }}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={
                  deleting ||
                  !deletePassword ||
                  deleteConfirmationText.trim().toUpperCase() !== 'EXCLUIR'
                }
                onClick={() => void handleDeleteAccount()}
                className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-rose-700 disabled:opacity-50"
              >
                {deleting ? 'Excluindo...' : 'Confirmar exclusão'}
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
