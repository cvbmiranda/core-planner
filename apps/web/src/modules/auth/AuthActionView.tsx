import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, KeyRound, MailCheck } from 'lucide-react';
import { PasswordInput } from '../../shared/components/PasswordInput';
import { ThemeToggle } from '../../shared/components/ThemeToggle';
import { resetPasswordApi, verifyEmailApi } from './auth.api';

interface ResetPasswordViewProps {
  token: string;
  onDone: () => void;
}

export function ResetPasswordView({ token, onDone }: ResetPasswordViewProps) {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;

    if (newPassword.length < 8) {
      setError('A nova senha deve ter pelo menos 8 caracteres.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('As senhas informadas não conferem.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const response = await resetPasswordApi(token, newPassword);
      setSuccessMessage(response.message);
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Não foi possível redefinir a senha.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-slate-50 px-4 py-8 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="mb-4 flex w-full max-w-sm items-center justify-between">
        <span className="text-lg font-semibold tracking-tight">Core Planner</span>
        <ThemeToggle />
      </div>

      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-400"
          >
            <KeyRound className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <div>
            <h1 className="text-lg font-semibold">Redefinir senha</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Escolha uma nova senha para acessar sua conta.
            </p>
          </div>
        </div>

        {successMessage ? (
          <div className="mt-5 space-y-4">
            <div
              role="status"
              className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-xs text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-200"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>{successMessage}</span>
            </div>
            <button
              type="button"
              onClick={onDone}
              className="w-full rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400"
            >
              Ir para o login
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
            <div>
              <label
                htmlFor="reset-new-password"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Nova senha (mínimo 8 caracteres)
              </label>
              <PasswordInput
                id="reset-new-password"
                required
                minLength={8}
                maxLength={128}
                autoComplete="new-password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                placeholder="••••••••"
                className="mt-1 min-h-11 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div>
              <label
                htmlFor="reset-confirm-password"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Confirmar nova senha
              </label>
              <PasswordInput
                id="reset-confirm-password"
                required
                minLength={8}
                maxLength={128}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                placeholder="••••••••"
                className="mt-1 min-h-11 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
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
              className="w-full rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700 disabled:opacity-50 dark:bg-indigo-500 dark:hover:bg-indigo-400"
            >
              {submitting ? 'Redefinindo...' : 'Salvar nova senha'}
            </button>

            <button
              type="button"
              onClick={onDone}
              className="w-full text-center text-xs font-medium text-slate-500 hover:underline dark:text-slate-400"
            >
              Voltar para o login
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

interface VerifyEmailViewProps {
  token?: string;
  presetResult?: 'success' | 'error';
  isAuthenticated: boolean;
  onVerified: () => void;
  onContinue: () => void;
}

export function VerifyEmailView({
  token,
  presetResult,
  isAuthenticated,
  onVerified,
  onContinue,
}: VerifyEmailViewProps) {
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>(() => {
    if (presetResult === 'success') return 'success';
    if (presetResult === 'error') return 'error';
    if (!token) return 'error';
    return 'loading';
  });
  const [message, setMessage] = useState<string>(() => {
    if (presetResult === 'success') return 'E-mail verificado com sucesso.';
    if (presetResult === 'error') {
      return 'Link de verificação inválido ou expirado. Solicite um novo link na tela Conta.';
    }
    if (!token) {
      return 'Token de verificação ausente ou inválido. Solicite um novo link na tela Conta.';
    }
    return 'Confirmando seu e-mail...';
  });
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;

    if (presetResult === 'success') {
      onVerified();
      return;
    }
    if (presetResult === 'error' || !token) {
      return;
    }

    verifyEmailApi(token)
      .then((response) => {
        setStatus('success');
        setMessage(response.message);
        onVerified();
      })
      .catch((err: unknown) => {
        setStatus('error');
        setMessage(
          err instanceof Error
            ? err.message
            : 'Não foi possível verificar seu e-mail. Solicite um novo link na tela Conta.'
        );
      });
  }, [token, presetResult, onVerified]);

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-slate-50 px-4 py-8 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="mb-4 flex w-full max-w-sm items-center justify-between">
        <span className="text-lg font-semibold tracking-tight">Core Planner</span>
        <ThemeToggle />
      </div>

      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
              status === 'error'
                ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400'
                : 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400'
            }`}
          >
            {status === 'error' ? (
              <AlertCircle className="h-4 w-4" strokeWidth={1.75} />
            ) : (
              <MailCheck className="h-4 w-4" strokeWidth={1.75} />
            )}
          </span>
          <div>
            <h1 className="text-lg font-semibold">Verificação de e-mail</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Confirmação do endereço cadastrado na sua conta.
            </p>
          </div>
        </div>

        <div
          role={status === 'error' ? 'alert' : 'status'}
          className={`mt-5 rounded-xl border px-3.5 py-3 text-xs ${
            status === 'error'
              ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300'
              : status === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-200'
                : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-300'
          }`}
        >
          {message}
        </div>

        {status !== 'loading' && (
          <button
            type="button"
            onClick={onContinue}
            className="mt-4 w-full rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400"
          >
            {isAuthenticated ? 'Continuar para o Core Planner' : 'Ir para o login'}
          </button>
        )}
      </div>
    </div>
  );
}
