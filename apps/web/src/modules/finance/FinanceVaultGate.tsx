import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Delete,
  KeyRound,
  Lock,
  ShieldCheck,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { PasswordInput } from '../../shared/components/PasswordInput';
import { verifyFinanceVaultPinApi } from '../account/account.api';
import { ApiError } from '../habits/habits.api';

interface FinanceVaultGateProps {
  token: string;
  onUnlocked: () => void;
  onUnauthorized: () => void;
}

const KEYPAD_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;

export function FinanceVaultGate({
  token,
  onUnlocked,
  onUnauthorized,
}: FinanceVaultGateProps) {
  const [mode, setMode] = useState<'pin' | 'password'>('pin');
  const [pin, setPin] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submitPin = useCallback(
    async (value: string) => {
      if (submitting) return;
      if (value.trim().length < 4) {
        setError('Informe pelo menos 4 caracteres para desbloquear.');
        return;
      }

      setSubmitting(true);
      setError(null);
      try {
        await verifyFinanceVaultPinApi(token, value);
        setPin('');
        onUnlocked();
      } catch (err: unknown) {
        if (err instanceof ApiError && err.status === 401) {
          if (err.message.toLowerCase().includes('pin')) {
            setError(err.message);
            setPin('');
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
    },
    [submitting, token, onUnlocked, onUnauthorized]
  );

  // Physical keyboard support in PIN mode
  useEffect(() => {
    if (mode !== 'pin') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (submitting) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (/^[0-9]$/.test(event.key)) {
        event.preventDefault();
        setError(null);
        setPin((prev) => (prev.length < 32 ? prev + event.key : prev));
      } else if (event.key === 'Backspace') {
        event.preventDefault();
        setError(null);
        setPin((prev) => prev.slice(0, -1));
      } else if (event.key === 'Enter' && pin.length >= 4) {
        event.preventDefault();
        void submitPin(pin);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, submitting, pin, submitPin]);

  const handleDigitClick = (digit: string) => {
    if (submitting) return;
    setError(null);
    setPin((prev) => (prev.length < 32 ? prev + digit : prev));
  };

  const handleBackspace = () => {
    if (submitting) return;
    setError(null);
    setPin((prev) => prev.slice(0, -1));
  };

  const handleFormSubmit = (event: FormEvent) => {
    event.preventDefault();
    void submitPin(pin);
  };

  const dotCount = Math.max(6, Math.min(12, pin.length));

  return (
    <div className="relative flex min-h-[70vh] flex-col items-center justify-center overflow-hidden rounded-3xl border border-slate-200/80 bg-gradient-to-b from-slate-50 via-white to-sky-50/40 px-4 py-8 dark:border-slate-800/80 dark:from-slate-950 dark:via-slate-950 dark:to-sky-950/20">
      {/* Subtle decorative blurred preview behind vault */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-6 top-6 mx-auto grid max-w-3xl grid-cols-3 gap-3 opacity-35 blur-[5px] select-none dark:opacity-25"
      >
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Wallet className="h-3.5 w-3.5 text-sky-500" />
            Saldo atual
          </div>
          <p className="mt-2 text-lg font-bold tracking-wider text-slate-700 dark:text-slate-200">
            R$ •••••
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <TrendingUp className="h-3.5 w-3.5 text-emerald-500" />
            Receitas
          </div>
          <p className="mt-2 text-lg font-bold tracking-wider text-emerald-600 dark:text-emerald-400">
            R$ •••••
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <ShieldCheck className="h-3.5 w-3.5 text-sky-500" />
            Patrimônio
          </div>
          <p className="mt-2 text-lg font-bold tracking-wider text-slate-700 dark:text-slate-200">
            R$ •••••
          </p>
        </div>
      </div>

      {/* Radial glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 h-72 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full bg-sky-500/10 blur-3xl dark:bg-sky-500/15"
      />

      {/* Main Vault Card */}
      <div className="relative z-10 w-full max-w-sm rounded-3xl border border-slate-200/90 bg-white/90 p-6 shadow-xl shadow-slate-900/5 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/90 dark:shadow-black/40">
        {/* Emblem */}
        <div className="flex flex-col items-center text-center">
          <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white shadow-lg shadow-sky-500/25">
            <Lock className="h-6 w-6" strokeWidth={2} />
            <span className="absolute -right-1 -bottom-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-emerald-500 text-white dark:border-slate-900">
              <ShieldCheck className="h-3 w-3" strokeWidth={2.5} />
            </span>
          </div>

          <h1 className="mt-4 text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Cofre Financeiro
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {mode === 'pin'
              ? 'Digite seu PIN no teclado ou toque nos números abaixo'
              : 'Informe a senha configurada para o cofre'}
          </p>
        </div>

        {mode === 'pin' ? (
          <div className="mt-5">
            {/* PIN Dots */}
            <div className="flex flex-col items-center py-2">
              <div
                aria-label={`${pin.length} dígitos informados`}
                className="flex flex-wrap items-center justify-center gap-2.5"
              >
                {Array.from({ length: dotCount }, (_, index) => {
                  const filled = index < pin.length;
                  return (
                    <span
                      key={index}
                      className={`h-3 w-3 rounded-full border transition-all duration-150 ${
                        filled
                          ? 'scale-110 border-sky-500 bg-sky-500 shadow-sm shadow-sky-500/50 dark:border-sky-400 dark:bg-sky-400'
                          : 'border-slate-300 bg-slate-100 dark:border-slate-700 dark:bg-slate-800'
                      }`}
                    />
                  );
                })}
                {pin.length > 12 && (
                  <span className="rounded-full bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-sky-600 dark:text-sky-300">
                    +{pin.length - 12}
                  </span>
                )}
              </div>
              <span className="mt-1.5 text-[11px] tabular-nums text-slate-400 dark:text-slate-500">
                {pin.length === 0
                  ? 'Aceita de 4 a 32 dígitos'
                  : `${pin.length} ${pin.length === 1 ? 'dígito' : 'dígitos'}`}
              </span>
            </div>

            {error && (
              <p
                role="alert"
                className="mt-2 flex items-center justify-center gap-1.5 rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
              >
                <AlertCircle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                <span>{error}</span>
              </p>
            )}

            {/* Tactile Numeric Keypad */}
            <div className="mx-auto mt-4 grid max-w-[240px] grid-cols-3 gap-2.5">
              {KEYPAD_KEYS.map((digit) => (
                <button
                  key={digit}
                  type="button"
                  disabled={submitting}
                  onClick={() => handleDigitClick(digit)}
                  className="flex h-13 w-full items-center justify-center rounded-2xl border border-slate-200/90 bg-slate-50/80 text-lg font-semibold tabular-nums text-slate-800 transition-all hover:border-sky-300 hover:bg-sky-50 active:scale-95 disabled:opacity-50 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-100 dark:hover:border-sky-700 dark:hover:bg-slate-800"
                >
                  {digit}
                </button>
              ))}

              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setMode('password');
                  setError(null);
                }}
                title="Digitar senha com letras"
                aria-label="Alternar para senha com letras"
                className="flex h-13 w-full items-center justify-center rounded-2xl border border-transparent text-xs font-semibold text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <KeyRound className="h-4.5 w-4.5" strokeWidth={1.75} />
              </button>

              <button
                type="button"
                disabled={submitting}
                onClick={() => handleDigitClick('0')}
                className="flex h-13 w-full items-center justify-center rounded-2xl border border-slate-200/90 bg-slate-50/80 text-lg font-semibold tabular-nums text-slate-800 transition-all hover:border-sky-300 hover:bg-sky-50 active:scale-95 disabled:opacity-50 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-100 dark:hover:border-sky-700 dark:hover:bg-slate-800"
              >
                0
              </button>

              <button
                type="button"
                disabled={submitting || pin.length === 0}
                onClick={handleBackspace}
                aria-label="Apagar último dígito"
                className="flex h-13 w-full items-center justify-center rounded-2xl border border-transparent text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 disabled:opacity-30 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <Delete className="h-5 w-5" strokeWidth={1.75} />
              </button>
            </div>

            <button
              type="button"
              disabled={submitting || pin.length < 4}
              onClick={() => void submitPin(pin)}
              className="mt-5 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-sky-600 to-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-sky-600/20 transition-all hover:from-sky-500 hover:to-indigo-500 disabled:opacity-45 dark:from-sky-500 dark:to-indigo-500"
            >
              <ShieldCheck className="h-4 w-4" strokeWidth={2} />
              {submitting ? 'Verificando...' : 'Desbloquear'}
            </button>
          </div>
        ) : (
          <form onSubmit={handleFormSubmit} className="mt-5 space-y-3.5">
            <div>
              <label
                htmlFor="finance-vault-pin"
                className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Senha do cofre
              </label>
              <PasswordInput
                id="finance-vault-pin"
                required
                minLength={4}
                maxLength={32}
                autoComplete="off"
                autoFocus
                value={pin}
                onChange={(event) => {
                  setError(null);
                  setPin(event.target.value);
                }}
                placeholder="Digite sua senha"
                className="min-h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            {error && (
              <p
                role="alert"
                className="flex items-start gap-2 rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                <span>{error}</span>
              </p>
            )}

            <button
              type="submit"
              disabled={submitting || pin.trim().length < 4}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-sky-600 to-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-sky-600/20 transition-all hover:from-sky-500 hover:to-indigo-500 disabled:opacity-45 dark:from-sky-500 dark:to-indigo-500"
            >
              <ShieldCheck className="h-4 w-4" strokeWidth={2} />
              {submitting ? 'Verificando...' : 'Desbloquear'}
            </button>

            <button
              type="button"
              onClick={() => {
                setMode('pin');
                setPin('');
                setError(null);
              }}
              className="w-full text-center text-xs font-medium text-sky-600 hover:underline dark:text-sky-400"
            >
              Voltar para o teclado numérico
            </button>
          </form>
        )}

        <div className="mt-5 flex items-center justify-center gap-1.5 border-t border-slate-100 pt-3.5 text-[11px] text-slate-400 dark:border-slate-800 dark:text-slate-500">
          <Lock className="h-3 w-3 shrink-0" strokeWidth={1.75} />
          <span>Desbloqueio apenas em memória nesta sessão</span>
        </div>
      </div>
    </div>
  );
}
