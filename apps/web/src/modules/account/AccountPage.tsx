import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Camera,
  CheckCircle2,
  Download,
  Globe,
  KeyRound,
  LayoutGrid,
  Lock,
  LogOut,
  MailCheck,
  MailWarning,
  Monitor,
  MonitorOff,
  Palette,
  Plus,
  Quote,
  RotateCcw,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Target,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import type {
  AccentColor,
  OnboardingFocus,
  PersonalNote,
  PlanOverviewResponse,
  ToggleableModuleId,
  User,
  UserPreferences,
} from '@core-planner/shared-types';
import { invalidateCachePrefix } from '../../shared/cache/memoryCache';
import { PasswordInput } from '../../shared/components/PasswordInput';
import { THEME_PRESETS, useTheme } from '../../shared/hooks/useTheme';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';
import { COMMON_TIMEZONES, getLocalTodayKey } from '../../shared/utils/date';
import { resendVerificationApi } from '../auth/auth.api';
import { ApiError } from '../habits/habits.api';
import { updateMyPreferencesApi } from '../onboarding/onboarding.api';
import { createPersonalNoteApi, fetchPersonalNotes } from '../personal/personal.api';
import {
  changeMyPasswordApi,
  deleteMyAccountApi,
  disableFinanceVaultPinApi,
  exportMyDataApi,
  logoutAllSessionsApi,
  setFinanceVaultPinApi,
} from './account.api';
import { AccountConfirmModal, type AccountConfirmModalMode } from './AccountConfirmModal';
import { WorkspacesSection } from '../workspaces/WorkspacesSection';
import { AppSelect } from '../../shared/components/AppSelect';

const ACCENT_OPTIONS: Array<{ value: AccentColor; label: string; dotClass: string }> = [
  { value: 'indigo', label: 'Índigo', dotClass: 'bg-indigo-600' },
  { value: 'emerald', label: 'Esmeralda', dotClass: 'bg-emerald-600' },
  { value: 'sky', label: 'Azul', dotClass: 'bg-sky-600' },
  { value: 'amber', label: 'Âmbar', dotClass: 'bg-amber-500' },
  { value: 'violet', label: 'Violeta', dotClass: 'bg-violet-600' },
  { value: 'rose', label: 'Rosa', dotClass: 'bg-rose-600' },
  { value: 'slate', label: 'Neutro', dotClass: 'bg-slate-600' },
];

const TOGGLEABLE_MODULES: Array<{ id: ToggleableModuleId; label: string }> = [
  { id: 'habits', label: 'Hábitos' },
  { id: 'finances', label: 'Finanças' },
  { id: 'shopping', label: 'Compras' },
  { id: 'reading', label: 'Mídia & Lazer' },
  { id: 'meals', label: 'Saúde' },
  { id: 'personal', label: 'Pessoal' },
];

function getInitials(name?: string): string {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

async function resizeImageToDataUrl(file: File): Promise<string> {
  const sourceDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Não foi possível ler a imagem.'));
      }
    };
    reader.onerror = () => reject(new Error('Não foi possível ler a imagem.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const element = new Image();
    element.onload = () => resolve(element);
    element.onerror = () => reject(new Error('Não foi possível ler a imagem.'));
    element.src = sourceDataUrl;
  });

  const size = 160;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Navegador sem suporte a processamento de imagem.');
  }

  const minDim = Math.min(img.width, img.height);
  const sx = (img.width - minDim) / 2;
  const sy = (img.height - minDim) / 2;
  ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);

  const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
  if (dataUrl.length > 200_000) {
    throw new Error('Imagem muito grande após compressão. Escolha outra foto.');
  }
  return dataUrl;
}

interface AccountPageProps {
  token: string;
  user: User | null;
  preferences: UserPreferences | null;
  onPreferencesUpdated: (preferences: UserPreferences) => void;
  onVaultStatusChanged?: (enabled: boolean) => void;
  onPlanOverviewUpdated?: (overview: PlanOverviewResponse) => void;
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
  onVaultStatusChanged,
  onPlanOverviewUpdated,
  onReopenOnboarding,
  onTokenUpdated,
  onUserEmailVerified,
  onLogout,
  onUnauthorized,
}: AccountPageProps) {
  const { preset, activePreset, isSystemTheme, setPreset } = useTheme();
  const [exporting, setExporting] = useState(false);
  const [resendingVerification, setResendingVerification] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Avatar upload state
  const [savingAvatar, setSavingAvatar] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  // Preferences state
  const [timezoneInput, setTimezoneInput] = useState<string>(
    preferences?.timezone ?? 'America/Sao_Paulo'
  );
  const [savingTimezone, setSavingTimezone] = useState(false);
  const [savingAccent, setSavingAccent] = useState(false);
  const [savingModules, setSavingModules] = useState(false);
  const [savingFocuses, setSavingFocuses] = useState(false);

  // Finance vault PIN state
  const [vaultCurrentPin, setVaultCurrentPin] = useState('');
  const [vaultNewPin, setVaultNewPin] = useState('');
  const [vaultConfirmPin, setVaultConfirmPin] = useState('');
  const [savingVault, setSavingVault] = useState(false);
  const [disablingVault, setDisablingVault] = useState(false);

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

  const handleAvatarFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || savingAvatar) return;

    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('Use uma imagem PNG, JPEG ou WebP para a foto de perfil.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('A imagem selecionada excede 5 MB.');
      return;
    }

    setSavingAvatar(true);
    setError(null);
    setStatusMessage(null);
    try {
      const dataUrl = await resizeImageToDataUrl(file);
      const updated = await updateMyPreferencesApi(token, { avatar_url: dataUrl });
      onPreferencesUpdated(updated);
      setStatusMessage('Foto de perfil atualizada.');
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : 'Erro ao salvar foto de perfil.');
    } finally {
      setSavingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    if (savingAvatar || !preferences?.avatar_url) return;
    setSavingAvatar(true);
    setError(null);
    setStatusMessage(null);
    try {
      const updated = await updateMyPreferencesApi(token, { avatar_url: null });
      onPreferencesUpdated(updated);
      setStatusMessage('Foto de perfil removida.');
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : 'Erro ao remover foto de perfil.');
    } finally {
      setSavingAvatar(false);
    }
  };

  const handleToggleVisibleModule = async (moduleId: ToggleableModuleId) => {
    if (savingModules) return;
    const current =
      preferences?.visible_modules ?? TOGGLEABLE_MODULES.map((item) => item.id);
    const exists = current.includes(moduleId);
    const next = exists
      ? current.filter((id) => id !== moduleId)
      : [...current, moduleId];

    setSavingModules(true);
    setError(null);
    setStatusMessage(null);
    try {
      const updated = await updateMyPreferencesApi(token, { visible_modules: next });
      onPreferencesUpdated(updated);
      setStatusMessage('Módulos visíveis atualizados.');
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : 'Erro ao atualizar módulos.');
    } finally {
      setSavingModules(false);
    }
  };

  const handleToggleFocus = async (focusId: OnboardingFocus) => {
    if (savingFocuses) return;
    const current = preferences?.onboarding_focuses?.length
      ? preferences.onboarding_focuses
      : preferences?.onboarding_focus
        ? [preferences.onboarding_focus]
        : [];
    const exists = current.includes(focusId);
    const next = exists ? current.filter((id) => id !== focusId) : [...current, focusId];

    setSavingFocuses(true);
    setError(null);
    setStatusMessage(null);
    try {
      const updated = await updateMyPreferencesApi(token, {
        onboarding_focuses: next,
        onboarding_focus: next[0] ?? null,
      });
      onPreferencesUpdated(updated);
      setStatusMessage('Focos ativos atualizados.');
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : 'Erro ao atualizar focos.');
    } finally {
      setSavingFocuses(false);
    }
  };

  const handleSaveFinanceVault = async (event: FormEvent) => {
    event.preventDefault();
    if (savingVault) return;
    const isEnabled = Boolean(preferences?.finance_vault_enabled);

    if (vaultNewPin.length < 4 || vaultNewPin.length > 32) {
      setError('O PIN do cofre deve ter entre 4 e 32 caracteres.');
      return;
    }
    if (vaultNewPin !== vaultConfirmPin) {
      setError('A confirmação do PIN não confere.');
      return;
    }
    if (isEnabled && !vaultCurrentPin) {
      setError('Informe o PIN atual para definir um novo.');
      return;
    }

    setSavingVault(true);
    setError(null);
    setStatusMessage(null);
    try {
      const updated = await setFinanceVaultPinApi(
        token,
        vaultNewPin,
        isEnabled ? vaultCurrentPin : undefined
      );
      onPreferencesUpdated(updated);
      onVaultStatusChanged?.(true);
      invalidateCachePrefix('preferences:');
      setVaultCurrentPin('');
      setVaultNewPin('');
      setVaultConfirmPin('');
      setStatusMessage(
        isEnabled
          ? 'PIN do cofre financeiro atualizado.'
          : 'Cofre financeiro ativado. A aba Finanças agora solicita PIN por sessão.'
      );
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        if (err.message.toLowerCase().includes('pin')) {
          setError(err.message);
        } else {
          onUnauthorized();
        }
        return;
      }
      setError(err instanceof Error ? err.message : 'Erro ao salvar PIN do cofre.');
    } finally {
      setSavingVault(false);
    }
  };

  const handleDisableFinanceVault = async () => {
    if (disablingVault || !preferences?.finance_vault_enabled) return;
    if (!vaultCurrentPin) {
      setError('Informe o PIN atual do cofre para desativar o bloqueio.');
      return;
    }

    setDisablingVault(true);
    setError(null);
    setStatusMessage(null);
    try {
      const updated = await disableFinanceVaultPinApi(token, vaultCurrentPin);
      onPreferencesUpdated(updated);
      onVaultStatusChanged?.(false);
      invalidateCachePrefix('preferences:');
      setVaultCurrentPin('');
      setVaultNewPin('');
      setVaultConfirmPin('');
      setStatusMessage('Cofre financeiro desativado.');
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 401) {
        if (err.message.toLowerCase().includes('pin')) {
          setError(err.message);
        } else {
          onUnauthorized();
        }
        return;
      }
      setError(err instanceof Error ? err.message : 'Erro ao desativar cofre.');
    } finally {
      setDisablingVault(false);
    }
  };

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
  const activeVisibleModules =
    preferences?.visible_modules ?? TOGGLEABLE_MODULES.map((item) => item.id);
  const activeFocuses: OnboardingFocus[] = preferences?.onboarding_focuses?.length
    ? preferences.onboarding_focuses
    : preferences?.onboarding_focus
      ? [preferences.onboarding_focus]
      : [];
  const vaultEnabled = Boolean(preferences?.finance_vault_enabled);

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
            <h1 className="text-xl font-semibold tracking-tight">Conta e Perfil</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Foto de perfil, tema, módulos visíveis, segurança, cofre financeiro e dados.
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

      {/* 1. Perfil, Foto e Sessões */}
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
              Foto exibida na navegação, dados da conta e dispositivos conectados.
            </p>
          </div>
        </div>

        {/* Avatar uploader */}
        <div className="mt-4 flex flex-wrap items-center gap-4 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 dark:border-slate-800/80 dark:bg-slate-950/40">
          {preferences?.avatar_url ? (
            <img
              src={preferences.avatar_url}
              alt={`Foto de ${user?.name ?? 'perfil'}`}
              className="h-14 w-14 shrink-0 rounded-full border border-slate-200 object-cover dark:border-slate-700"
            />
          ) : (
            <span
              aria-hidden="true"
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-base font-semibold text-indigo-700 dark:bg-indigo-950/80 dark:text-indigo-300"
            >
              {getInitials(user?.name)}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              Foto de perfil
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              PNG, JPEG ou WebP. Redimensionada automaticamente para 160x160 px.
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(event) => void handleAvatarFileChange(event)}
                className="sr-only"
                aria-label="Selecionar foto de perfil"
              />
              <button
                type="button"
                disabled={savingAvatar}
                onClick={() => avatarInputRef.current?.click()}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Camera className="h-3.5 w-3.5" strokeWidth={1.75} />
                {savingAvatar
                  ? 'Salvando...'
                  : preferences?.avatar_url
                    ? 'Trocar foto'
                    : 'Adicionar foto'}
              </button>
              {preferences?.avatar_url && (
                <button
                  type="button"
                  disabled={savingAvatar}
                  onClick={() => void handleRemoveAvatar()}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Remover foto
                </button>
              )}
            </div>
          </div>
        </div>

        {user ? (
          <dl className="mt-3 grid grid-cols-1 gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 text-sm sm:grid-cols-3 dark:border-slate-800/80 dark:bg-slate-950/40">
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
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-500 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <LogOut className="h-4 w-4" strokeWidth={1.75} />
            Sair deste dispositivo
          </button>
          <button
            type="button"
            onClick={(event) => openModal('logout-all', event.currentTarget)}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-500 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <MonitorOff className="h-4 w-4" strokeWidth={1.75} />
            Encerrar todas as sessões
          </button>
        </div>
      </section>

      {/* 2. Aparência, Módulos Visíveis e Preferências */}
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
                Aparência, Módulos e Preferências
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tema claro/escuro, módulos exibidos na navegação, focos ativos e fuso
                horário.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onReopenOnboarding}
            className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-500 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
            Reabrir onboarding
          </button>
        </div>

        {/* Tema da interface: Automático + temas nomeados */}
        <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 dark:border-slate-800/80 dark:bg-slate-950/40">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Tema da interface
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isSystemTheme
                  ? `Automático (seguindo o sistema: ${activePreset === 'midnight' ? 'Meia-noite' : 'Papel Editorial'}).`
                  : 'Tema editorial salvo neste navegador com contraste AA.'}
              </p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
              <Monitor className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
              {THEME_PRESETS.find((t) => t.id === preset)?.label ?? 'Automático'}
            </span>
          </div>

          <div
            role="group"
            aria-label="Escolher tema da interface"
            className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5"
          >
            {THEME_PRESETS.map((option) => {
              const selected = preset === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setPreset(option.id)}
                  aria-pressed={selected}
                  className={`flex min-h-11 flex-col items-start justify-between gap-2 rounded-xl border p-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 ${
                    selected
                      ? 'border-indigo-500 bg-indigo-50/70 ring-1 ring-indigo-500/30 dark:border-indigo-400 dark:bg-indigo-950/50 dark:ring-indigo-400/30'
                      : 'border-slate-200 bg-white hover:bg-slate-100/70 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="flex items-center gap-1" aria-hidden="true">
                      {option.swatches.map((hex, idx) => (
                        <span
                          key={`${option.id}-${idx}`}
                          className="h-3.5 w-3.5 rounded-full border border-black/15 dark:border-white/20"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </span>
                    {selected && (
                      <CheckCircle2
                        className="h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400"
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {option.label}
                    </p>
                    <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {option.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Módulos visíveis na barra lateral */}
        <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
          <p className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
            <LayoutGrid className="h-3.5 w-3.5 text-slate-400" strokeWidth={1.75} />
            Módulos visíveis na navegação
          </p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Oculte abas que você não usa no momento. Início e Conta permanecem sempre
            visíveis.
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {TOGGLEABLE_MODULES.map((mod) => {
              const visible = activeVisibleModules.includes(mod.id);
              const modTheme = MODULE_THEMES[mod.id];
              return (
                <button
                  key={mod.id}
                  type="button"
                  disabled={savingModules}
                  aria-pressed={visible}
                  onClick={() => void handleToggleVisibleModule(mod.id)}
                  className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors disabled:opacity-50 ${
                    visible
                      ? 'border-slate-800 bg-slate-900 text-white dark:border-slate-200 dark:bg-slate-100 dark:text-slate-900'
                      : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`h-2 w-2 rounded-full ${visible ? modTheme.accentBg : 'bg-slate-300 dark:bg-slate-600'}`}
                  />
                  {mod.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Múltiplos focos */}
        <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
          <p className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
            <Target className="h-3.5 w-3.5 text-slate-400" strokeWidth={1.75} />
            Focos ativos ({activeFocuses.length})
          </p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Selecione um ou mais focos para orientar sua rotina. Meta atual:{' '}
            <span className="font-medium text-slate-700 dark:text-slate-200">
              {preferences?.onboarding_goal || 'Não definida'}
            </span>
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {TOGGLEABLE_MODULES.map((mod) => {
              const selected = activeFocuses.includes(mod.id);
              const modTheme = MODULE_THEMES[mod.id];
              return (
                <button
                  key={mod.id}
                  type="button"
                  disabled={savingFocuses}
                  aria-pressed={selected}
                  onClick={() => void handleToggleFocus(mod.id)}
                  className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors disabled:opacity-50 ${
                    selected
                      ? `${modTheme.badge} border-transparent`
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {mod.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Fuso horário */}
        <form
          onSubmit={handleSaveTimezone}
          className="mt-5 flex flex-wrap items-end gap-2.5 border-t border-slate-100 pt-4 dark:border-slate-800"
        >
          <div className="min-w-0 flex-1 sm:max-w-sm">
            <label
              htmlFor="account-timezone"
              className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              <Globe className="h-3.5 w-3.5 text-slate-400" strokeWidth={1.75} />
              Fuso horário
            </label>
            <AppSelect
              id="account-timezone"
              value={timezoneInput}
              onChange={(event) => setTimezoneInput(event.target.value)}
              className="mt-1 min-h-11 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            >
              {COMMON_TIMEZONES.map((tz) => (
                <option key={tz.value} value={tz.value}>
                  {tz.label}
                </option>
              ))}
            </AppSelect>
          </div>
          <button
            type="submit"
            disabled={savingTimezone}
            className="min-h-11 rounded-lg bg-slate-800 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-500 disabled:opacity-50 dark:bg-slate-200 dark:text-slate-900 dark:hover:bg-white"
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
                  className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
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
            <AppSelect
              value={phraseKind}
              onChange={(event) =>
                setPhraseKind(event.target.value as 'motivation' | 'affirmation')
              }
              aria-label="Tipo de frase"
              className="min-h-11 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs focus:border-slate-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="motivation">Motivação</option>
              <option value="affirmation">Afirmação</option>
            </AppSelect>
            <input
              type="text"
              required
              maxLength={240}
              value={phraseText}
              onChange={(event) => setPhraseText(event.target.value)}
              placeholder="Escreva uma frase para sua rotina..."
              aria-label="Nova frase própria"
              className="min-h-11 min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
            <button
              type="submit"
              disabled={savingPhrase}
              className="inline-flex min-h-11 items-center gap-1 rounded-lg bg-slate-800 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-900 disabled:opacity-50 dark:bg-slate-200 dark:text-slate-900 dark:hover:bg-white"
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

      {/* 3. Planos e Espaço Compartilhado (Casal / Família) */}
      <WorkspacesSection
        token={token}
        currentUserId={user?.id}
        onPlanChanged={onPlanOverviewUpdated}
        onUnauthorized={onUnauthorized}
      />

      {/* 4. Privacidade Financeira (Cofre opcional por PIN) */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              aria-hidden="true"
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${MODULE_THEMES.finances.iconPill}`}
            >
              <Lock className="h-4 w-4" strokeWidth={1.75} />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-semibold tracking-tight">
                Cofre de Finanças (PIN opcional)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Exige um PIN adicional para abrir a aba Finanças em cada sessão.
                WebAuthn/biometria está prevista para uma etapa posterior.
              </p>
            </div>
          </div>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
              vaultEnabled
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.75} />
            {vaultEnabled ? 'Ativo' : 'Desativado'}
          </span>
        </div>

        <form onSubmit={handleSaveFinanceVault} className="mt-4 max-w-md space-y-3">
          {vaultEnabled && (
            <div>
              <label
                htmlFor="vault-current-pin"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                PIN atual do cofre
              </label>
              <PasswordInput
                id="vault-current-pin"
                autoComplete="off"
                minLength={4}
                maxLength={32}
                value={vaultCurrentPin}
                onChange={(event) => setVaultCurrentPin(event.target.value)}
                placeholder="Informe o PIN atual"
                className="mt-1 min-h-11 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="vault-new-pin"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              {vaultEnabled
                ? 'Novo PIN (4 a 32 caracteres)'
                : 'Definir PIN (4 a 32 caracteres)'}
            </label>
            <PasswordInput
              id="vault-new-pin"
              autoComplete="off"
              minLength={4}
              maxLength={32}
              value={vaultNewPin}
              onChange={(event) => setVaultNewPin(event.target.value)}
              placeholder="Ex.: 4 a 32 caracteres"
              className="mt-1 min-h-11 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <div>
            <label
              htmlFor="vault-confirm-pin"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Confirmar PIN
            </label>
            <PasswordInput
              id="vault-confirm-pin"
              autoComplete="off"
              minLength={4}
              maxLength={32}
              value={vaultConfirmPin}
              onChange={(event) => setVaultConfirmPin(event.target.value)}
              placeholder="Repita o PIN"
              className="mt-1 min-h-11 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={savingVault || disablingVault}
              className="min-h-11 rounded-lg bg-slate-800 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-900 disabled:opacity-50 dark:bg-slate-200 dark:text-slate-900 dark:hover:bg-white"
            >
              {savingVault
                ? 'Salvando...'
                : vaultEnabled
                  ? 'Atualizar PIN'
                  : 'Ativar cofre'}
            </button>
            {vaultEnabled && (
              <button
                type="button"
                disabled={savingVault || disablingVault}
                onClick={() => void handleDisableFinanceVault()}
                className="min-h-11 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                {disablingVault ? 'Desativando...' : 'Desativar cofre'}
              </button>
            )}
          </div>
        </form>
      </section>

      {/* 4. Segurança / Alterar Senha */}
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
            <PasswordInput
              id="account-current-password"
              required
              autoComplete="current-password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              className="mt-1 min-h-11 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label
              htmlFor="account-new-password"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Nova senha (mínimo 8 caracteres)
            </label>
            <PasswordInput
              id="account-new-password"
              required
              minLength={8}
              maxLength={128}
              autoComplete="new-password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              className="mt-1 min-h-11 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <button
            type="submit"
            disabled={changingPassword}
            className="min-h-11 rounded-lg bg-slate-800 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-500 disabled:opacity-50 dark:bg-slate-200 dark:text-slate-900 dark:hover:bg-white"
          >
            {changingPassword ? 'Atualizando...' : 'Atualizar senha'}
          </button>
        </form>
      </section>

      {/* 5. Portabilidade de Dados */}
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
              <p className="mt-1 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                Aviso de segurança: o arquivo exportado contém dados pessoais e
                financeiros em texto plano. Guarde-o em local protegido.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExport()}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg bg-slate-800 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-500 disabled:opacity-50 dark:bg-slate-200 dark:text-slate-900 dark:hover:bg-white"
          >
            <Download className="h-4 w-4" strokeWidth={1.75} />
            {exporting ? 'Exportando...' : 'Exportar meus dados'}
          </button>
        </div>
      </section>

      {/* 6. Zona de Perigo (sóbria) */}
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
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-rose-300/90 px-3.5 py-2 text-sm font-medium text-rose-700 transition-colors hover:bg-rose-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-500 dark:border-rose-800/80 dark:text-rose-300 dark:hover:bg-rose-950/50"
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
