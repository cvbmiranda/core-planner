import {
  BookOpen,
  CheckCircle2,
  LayoutDashboard,
  ShoppingCart,
  Sparkles,
  UserCircle,
  UtensilsCrossed,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import type { NavSection } from '../components/AppShell';

export interface ModuleTheme {
  label: string;
  icon: LucideIcon;
  accentBg: string;
  accentText: string;
  navActive: string;
  mobileActive: string;
  badge: string;
  iconPill: string;
  progressBar: string;
  cardTopBorder: string;
  cardHoverBorder: string;
}

export const MODULE_THEMES: Record<NavSection, ModuleTheme> = {
  home: {
    label: 'Início',
    icon: LayoutDashboard,
    accentBg: 'bg-indigo-600 dark:bg-indigo-500',
    accentText: 'text-indigo-600 dark:text-indigo-400',
    navActive: 'bg-indigo-600 text-white dark:bg-indigo-500',
    mobileActive: 'text-indigo-600 dark:text-indigo-400',
    badge: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
    iconPill: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-400',
    progressBar: 'bg-indigo-600 dark:bg-indigo-500',
    cardTopBorder: 'border-t-2 border-t-indigo-500 dark:border-t-indigo-400',
    cardHoverBorder: 'hover:border-indigo-300 dark:hover:border-indigo-700',
  },
  habits: {
    label: 'Hábitos',
    icon: CheckCircle2,
    accentBg: 'bg-emerald-600 dark:bg-emerald-500',
    accentText: 'text-emerald-600 dark:text-emerald-400',
    navActive: 'bg-emerald-600 text-white dark:bg-emerald-500',
    mobileActive: 'text-emerald-600 dark:text-emerald-400',
    badge: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
    iconPill:
      'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/70 dark:text-emerald-400',
    progressBar: 'bg-emerald-600 dark:bg-emerald-500',
    cardTopBorder: 'border-t-2 border-t-emerald-500 dark:border-t-emerald-400',
    cardHoverBorder: 'hover:border-emerald-300 dark:hover:border-emerald-700',
  },
  finances: {
    label: 'Finanças',
    icon: Wallet,
    accentBg: 'bg-sky-600 dark:bg-sky-500',
    accentText: 'text-sky-600 dark:text-sky-400',
    navActive: 'bg-sky-600 text-white dark:bg-sky-500',
    mobileActive: 'text-sky-600 dark:text-sky-400',
    badge: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300',
    iconPill: 'bg-sky-50 text-sky-600 dark:bg-sky-950/70 dark:text-sky-400',
    progressBar: 'bg-sky-600 dark:bg-sky-500',
    cardTopBorder: 'border-t-2 border-t-sky-500 dark:border-t-sky-400',
    cardHoverBorder: 'hover:border-sky-300 dark:hover:border-sky-700',
  },
  shopping: {
    label: 'Compras',
    icon: ShoppingCart,
    accentBg: 'bg-amber-600 dark:bg-amber-500',
    accentText: 'text-amber-600 dark:text-amber-400',
    navActive: 'bg-amber-600 text-white dark:bg-amber-500',
    mobileActive: 'text-amber-600 dark:text-amber-400',
    badge: 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
    iconPill: 'bg-amber-50 text-amber-600 dark:bg-amber-950/70 dark:text-amber-400',
    progressBar: 'bg-amber-500 dark:bg-amber-400',
    cardTopBorder: 'border-t-2 border-t-amber-500 dark:border-t-amber-400',
    cardHoverBorder: 'hover:border-amber-300 dark:hover:border-amber-700',
  },
  reading: {
    label: 'Leitura',
    icon: BookOpen,
    accentBg: 'bg-violet-600 dark:bg-violet-500',
    accentText: 'text-violet-600 dark:text-violet-400',
    navActive: 'bg-violet-600 text-white dark:bg-violet-500',
    mobileActive: 'text-violet-600 dark:text-violet-400',
    badge: 'bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300',
    iconPill: 'bg-violet-50 text-violet-600 dark:bg-violet-950/70 dark:text-violet-400',
    progressBar: 'bg-violet-600 dark:bg-violet-500',
    cardTopBorder: 'border-t-2 border-t-violet-500 dark:border-t-violet-400',
    cardHoverBorder: 'hover:border-violet-300 dark:hover:border-violet-700',
  },
  meals: {
    label: 'Alimentação',
    icon: UtensilsCrossed,
    accentBg: 'bg-orange-600 dark:bg-orange-500',
    accentText: 'text-orange-600 dark:text-orange-400',
    navActive: 'bg-orange-600 text-white dark:bg-orange-500',
    mobileActive: 'text-orange-600 dark:text-orange-400',
    badge: 'bg-orange-50 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300',
    iconPill: 'bg-orange-50 text-orange-600 dark:bg-orange-950/70 dark:text-orange-400',
    progressBar: 'bg-orange-500 dark:bg-orange-400',
    cardTopBorder: 'border-t-2 border-t-orange-500 dark:border-t-orange-400',
    cardHoverBorder: 'hover:border-orange-300 dark:hover:border-orange-700',
  },
  personal: {
    label: 'Pessoal',
    icon: Sparkles,
    accentBg: 'bg-rose-600 dark:bg-rose-500',
    accentText: 'text-rose-600 dark:text-rose-400',
    navActive: 'bg-rose-600 text-white dark:bg-rose-500',
    mobileActive: 'text-rose-600 dark:text-rose-400',
    badge: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
    iconPill: 'bg-rose-50 text-rose-600 dark:bg-rose-950/70 dark:text-rose-400',
    progressBar: 'bg-rose-600 dark:bg-rose-500',
    cardTopBorder: 'border-t-2 border-t-rose-500 dark:border-t-rose-400',
    cardHoverBorder: 'hover:border-rose-300 dark:hover:border-rose-700',
  },
  account: {
    label: 'Conta',
    icon: UserCircle,
    accentBg: 'bg-slate-700 dark:bg-slate-600',
    accentText: 'text-slate-700 dark:text-slate-300',
    navActive: 'bg-slate-800 text-white dark:bg-slate-700',
    mobileActive: 'text-slate-900 dark:text-slate-100',
    badge: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
    iconPill: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
    progressBar: 'bg-slate-700 dark:bg-slate-400',
    cardTopBorder: 'border-t-2 border-t-slate-500 dark:border-t-slate-400',
    cardHoverBorder: 'hover:border-slate-300 dark:hover:border-slate-700',
  },
};
