import { useState, type FormEvent } from 'react';
import { AlertCircle, Lock, ShieldCheck } from 'lucide-react';
import { PasswordInput } from '../../shared/components/PasswordInput';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';
import { verifyFinanceVaultPinApi } from '../account/account.api';
import { ApiError } from '../habits/habits.api';

interface FinanceVaultGateProps {
  token: string;
  onUnlocked: () => void;
  onUnauthorized: () => void;
}

export function FinanceVaultGate({
  token,
  onUnlocked,
  onUnauthorized,
}: FinanceVaultGateProps) {
  const [pin, setPin] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    if (pin.trim().length < 4) {
      setError('Informe seu PIN ou senha do cofre (mínimo 4 caracteres).');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await verifyFinanceVaultPinApi(token, pin);
      setPin('');
      onUnlocked();
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        if (err.message.toLowerCase().includes('pin')) {
          setError(err.message);
        } else {
          onUnauthorized();
        }
        return;
      }
      setError(
        err instanceof Error ? err.message : 'Não foi possível validar o PIN do cofre.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md py-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${MODULE_THEMES.finances.iconPill}`}
          >
            <Lock className="h-5 w-5" strokeWidth={1.75} />
          </span>
          <div className="min-w-0">
            <h1 className="text-lg font-semibold tracking-tight">Finanças protegidas</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Digite o PIN do cofre financeiro para desbloquear nesta sessão.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
          <div>
            <label
              htmlFor="finance-vault-pin"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              PIN ou senha do cofre
            </label>
            <PasswordInput
              id="finance-vault-pin"
              required
              minLength={4}
              maxLength={32}
              autoComplete="off"
              value={pin}
              onChange={(event) => setPin(event.target.value)}
              placeholder="Digite seu PIN"
              className="mt-1 min-h-11 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
              <span>{error}</span>
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-sky-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 disabled:opacity-50 dark:bg-sky-500 dark:hover:bg-sky-400"
          >
            <ShieldCheck className="h-4 w-4" strokeWidth={1.75} />
            {submitting ? 'Verificando...' : 'Desbloquear Finanças'}
          </button>
        </form>

        <p className="mt-4 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
          O desbloqueio vale apenas em memória nesta aba. Ao sair ou recarregar a página,
          o cofre volta a ser solicitado.
        </p>
      </div>
    </div>
  );
}
