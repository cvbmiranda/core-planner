import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AlertTriangle, MonitorOff, X } from 'lucide-react';
import { PasswordInput } from '../../shared/components/PasswordInput';

export type AccountConfirmModalMode = 'logout-all' | 'delete-account';

interface AccountConfirmModalProps {
  mode: AccountConfirmModalMode;
  onClose: () => void;
  onConfirmLogoutAll: () => Promise<void>;
  onConfirmDeleteAccount: (password: string) => Promise<void>;
}

export function AccountConfirmModal({
  mode,
  onClose,
  onConfirmLogoutAll,
  onConfirmDeleteAccount,
}: AccountConfirmModalProps) {
  const [password, setPassword] = useState('');
  const [confirmationText, setConfirmationText] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const passwordInputRef = useRef<HTMLInputElement | null>(null);
  const cancelButtonRef = useRef<HTMLButtonElement | null>(null);

  const isDelete = mode === 'delete-account';
  const canConfirmDelete =
    Boolean(password) && confirmationText.trim().toUpperCase() === 'EXCLUIR';

  useEffect(() => {
    if (isDelete) {
      passwordInputRef.current?.focus();
    } else {
      cancelButtonRef.current?.focus();
    }
  }, [isDelete]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !pending) {
        event.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose, pending]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (pending) return;

    if (isDelete && !canConfirmDelete) {
      setError('Informe sua senha atual e digite EXCLUIR para confirmar.');
      return;
    }

    setPending(true);
    setError(null);
    try {
      if (isDelete) {
        await onConfirmDeleteAccount(password);
      } else {
        await onConfirmLogoutAll();
      }
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : isDelete
            ? 'Não foi possível excluir a conta.'
            : 'Não foi possível encerrar as sessões.'
      );
      setPending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4 backdrop-blur-[2px] dark:bg-black/70"
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-confirm-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget && !pending) {
          onClose();
        }
      }}
    >
      <div className="cp-section-enter w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                isDelete
                  ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400'
                  : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {isDelete ? (
                <AlertTriangle className="h-4 w-4" strokeWidth={1.75} />
              ) : (
                <MonitorOff className="h-4 w-4" strokeWidth={1.75} />
              )}
            </span>
            <div>
              <h2
                id="account-confirm-modal-title"
                className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100"
              >
                {isDelete ? 'Excluir conta permanentemente' : 'Encerrar todas as sessões'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {isDelete
                  ? 'Todos os seus dados serão removidos de forma irreversível.'
                  : 'Você será desconectado deste e de todos os outros dispositivos.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={pending}
            onClick={onClose}
            aria-label="Fechar confirmação"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-500 disabled:opacity-40 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          {isDelete ? (
            <>
              <div>
                <label
                  htmlFor="delete-account-password"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Senha atual
                </label>
                <PasswordInput
                  inputRef={passwordInputRef}
                  id="delete-account-password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Informe sua senha atual"
                  className="mt-1 min-h-11 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="delete-account-confirm-text"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Digite <span className="font-bold">EXCLUIR</span> para confirmar
                </label>
                <input
                  id="delete-account-confirm-text"
                  type="text"
                  required
                  value={confirmationText}
                  onChange={(event) => setConfirmationText(event.target.value)}
                  placeholder="EXCLUIR"
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-rose-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </>
          ) : (
            <p className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-300">
              Todas as sessões ativas serão revogadas imediatamente e você precisará
              entrar novamente com seu e-mail e senha.
            </p>
          )}

          {error && (
            <p
              role="alert"
              className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
            >
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              ref={cancelButtonRef}
              type="button"
              disabled={pending}
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-500 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={pending || (isDelete && !canConfirmDelete)}
              className={`rounded-lg px-4 py-2 text-sm font-medium text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50 ${
                isDelete
                  ? 'bg-rose-600 hover:bg-rose-700 focus-visible:outline-rose-500 dark:bg-rose-600 dark:hover:bg-rose-500'
                  : 'bg-slate-800 hover:bg-slate-900 focus-visible:outline-slate-500 dark:bg-slate-700 dark:hover:bg-slate-600'
              }`}
            >
              {pending
                ? isDelete
                  ? 'Excluindo...'
                  : 'Encerrando...'
                : isDelete
                  ? 'Confirmar exclusão'
                  : 'Encerrar sessões'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
