import { useState } from 'react';
import type { User } from '@core-planner/shared-types';
import { getLocalTodayKey } from '../../shared/utils/date';
import { ApiError } from '../habits/habits.api';
import { deleteMyAccountApi, exportMyDataApi } from './account.api';

interface AccountPageProps {
  token: string;
  user: User | null;
  onLogout: () => void;
  onUnauthorized: () => void;
}

export function AccountPage({
  token,
  user,
  onLogout,
  onUnauthorized,
}: AccountPageProps) {
  const [exporting, setExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleteConfirmationText, setDeleteConfirmationText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleExport = async () => {
    setExporting(true);
    setError(null);
    setExportMessage(null);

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
      setExportMessage('Exportação concluída. O arquivo JSON foi baixado.');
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

  const handleDeleteAccount = async () => {
    if (deleteConfirmationText.trim().toUpperCase() !== 'EXCLUIR') {
      return;
    }

    setDeleting(true);
    setError(null);
    try {
      await deleteMyAccountApi(token);
      onLogout();
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : 'Erro ao excluir conta.');
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Conta</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Gerencie seus dados, exporte uma cópia completa ou encerre sua conta.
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

      {exportMessage && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-200"
        >
          {exportMessage}
        </div>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-base font-semibold tracking-tight">Perfil</h2>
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
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Sessão ativa.
          </p>
        )}

        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onLogout}
            className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Sair
          </button>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-base font-semibold tracking-tight">Portabilidade de Dados</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Baixe um arquivo JSON com seu perfil, hábitos, registros, finanças e listas de compras.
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
          Excluir sua conta apaga permanentemente todos os seus hábitos, transações e listas de compras. Esta ação não pode ser desfeita.
        </p>

        {!confirmingDelete ? (
          <div className="mt-4">
            <button
              type="button"
              onClick={() => {
                setConfirmingDelete(true);
                setDeleteConfirmationText('');
              }}
              className="rounded-lg border border-rose-300 px-4 py-2 text-sm font-medium text-rose-700 transition-colors hover:bg-rose-50 dark:border-rose-800 dark:text-rose-400 dark:hover:bg-rose-950/60"
            >
              Excluir minha conta
            </button>
          </div>
        ) : (
          <div className="mt-4 space-y-3 rounded-xl border border-rose-200 bg-rose-50/50 p-4 dark:border-rose-900/60 dark:bg-rose-950/30">
            <label className="block text-xs font-medium text-rose-800 dark:text-rose-200">
              Digite <span className="font-bold">EXCLUIR</span> para confirmar a exclusão permanente:
            </label>
            <input
              type="text"
              value={deleteConfirmationText}
              onChange={(event) => setDeleteConfirmationText(event.target.value)}
              placeholder="EXCLUIR"
              className="w-full max-w-xs rounded-lg border border-rose-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-rose-500 focus:outline-none dark:border-rose-800 dark:bg-slate-900 dark:text-slate-100"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => {
                  setConfirmingDelete(false);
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
