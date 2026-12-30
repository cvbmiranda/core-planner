import {
  ArrowRight,
  Bell,
  BookOpen,
  CheckCircle2,
  Database,
  Heart,
  Lock,
  Repeat,
  ShieldCheck,
  ShoppingCart,
  Sun,
  User as UserIcon,
  UtensilsCrossed,
  Wallet,
} from 'lucide-react';
import { BrandMark } from '../../shared/components/BrandMark';
import { ThemeToggle } from '../../shared/components/ThemeToggle';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';

interface PublicLandingProps {
  onOpenLogin: () => void;
  onOpenRegister: () => void;
}

const FEATURE_MODULES = [
  {
    title: 'Hoje',
    description:
      'Painel diário unificado com hábitos pendentes, contas a vencer, hidratação (+250 ml) e leitura em curso.',
    icon: Sun,
    iconPill: MODULE_THEMES.home.iconPill,
  },
  {
    title: 'Hábitos & Foco',
    description:
      'Checklist por dia da semana, mapa de consistência em 12 semanas, timer de foco, urgências e check-in.',
    icon: CheckCircle2,
    iconPill: MODULE_THEMES.habits.iconPill,
  },
  {
    title: 'Finanças (CSV/OFX)',
    description:
      'Receitas e despesas em centavos inteiros, parcelamento, limites, metas, importação CSV/OFX e relatórios.',
    icon: Wallet,
    iconPill: MODULE_THEMES.finances.iconPill,
  },
  {
    title: 'Recorrências & Lembretes',
    description:
      'Geração idempotente de receitas, contas fixas e compras recorrentes, além de avisos no app e por e-mail.',
    icon: Repeat,
    iconPill: MODULE_THEMES.finances.iconPill,
  },
  {
    title: 'Compras',
    description:
      'Listas agrupadas por categoria com barra de progresso, adição rápida e itens recorrentes.',
    icon: ShoppingCart,
    iconPill: MODULE_THEMES.shopping.iconPill,
  },
  {
    title: 'Leitura',
    description:
      'Acompanhamento de páginas, cálculo de ritmo e previsão de término, além de citações organizadas por livro.',
    icon: BookOpen,
    iconPill: MODULE_THEMES.reading.iconPill,
  },
  {
    title: 'Alimentação & Saúde',
    description:
      'Cardápio semanal, controle de jejum, hidratação diária, treinos e acompanhamento de medicamentos.',
    icon: UtensilsCrossed,
    iconPill: MODULE_THEMES.meals.iconPill,
  },
  {
    title: 'Pessoal & Conta',
    description:
      'Motivações, afirmações, gratidão, respiração guiada, fuso horário, paleta de destaque e exportação JSON.',
    icon: Heart,
    iconPill: MODULE_THEMES.personal.iconPill,
  },
] as const;

export function PublicLanding({ onOpenLogin, onOpenRegister }: PublicLandingProps) {
  return (
    <div className="min-h-dvh w-full max-w-full bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <a
        href="#landing-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-indigo-600 focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-white"
      >
        Pular para o conteúdo principal
      </a>

      <header className="border-b border-slate-200/80 bg-white/90 backdrop-blur-xs dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <BrandMark className="h-8 w-8 shrink-0" />
            <span className="truncate text-base font-semibold tracking-tight sm:text-lg">
              Core Planner
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ThemeToggle />
            <button
              type="button"
              onClick={onOpenLogin}
              className="inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Entrar
            </button>
            <button
              type="button"
              onClick={onOpenRegister}
              className="inline-flex min-h-11 items-center justify-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400"
            >
              Criar conta
            </button>
          </div>
        </div>
      </header>

      <main
        id="landing-main"
        className="mx-auto w-full max-w-5xl space-y-12 px-4 py-10 sm:px-6 sm:py-14"
      >
        {/* Hero */}
        <section className="cp-section-enter mx-auto max-w-2xl text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 dark:border-indigo-900/70 dark:bg-indigo-950/60 dark:text-indigo-300">
            <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.75} />
            Planejamento pessoal completo, sem paywall
          </span>

          <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl dark:text-slate-50">
            Organize rotina, finanças e saúde em um só lugar
          </h1>

          <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-300">
            O Core Planner reúne hábitos, foco, controle financeiro em centavos exatos,
            recorrências, lembretes, compras, leitura e alimentação com isolamento estrito
            por conta e portabilidade total dos seus dados.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onOpenRegister}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400"
            >
              Criar conta gratuita
              <ArrowRight className="h-4 w-4" strokeWidth={2} />
            </button>
            <button
              type="button"
              onClick={onOpenLogin}
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
            >
              Já tenho conta
            </button>
          </div>
        </section>

        {/* Security & Privacy pillars */}
        <section
          aria-label="Privacidade e segurança"
          className="grid grid-cols-1 gap-3 sm:grid-cols-3"
        >
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <Lock
                className="h-4 w-4 text-indigo-600 dark:text-indigo-400"
                strokeWidth={1.75}
              />
              Sessão segura
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              Token de acesso curto apenas em memória e refresh rotativo em cookie
              httpOnly com proteção CSRF.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <UserIcon
                className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
                strokeWidth={1.75}
              />
              Isolamento por conta
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              Todos os registros são escopados estritamente ao seu usuário no banco de
              dados.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <Database
                className="h-4 w-4 text-sky-600 dark:text-sky-400"
                strokeWidth={1.75}
              />
              Seus dados são seus
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              Exporte tudo em JSON a qualquer momento ou exclua sua conta com remoção
              permanente em cascata.
            </p>
          </div>
        </section>

        {/* Modules Overview */}
        <section aria-labelledby="modules-heading" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2
                id="modules-heading"
                className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100"
              >
                Módulos disponíveis
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Todos liberados desde o primeiro acesso, com modelos prontos opcionais
                para começar rápido.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
              <Bell className="h-3.5 w-3.5" strokeWidth={1.75} />
              Tema claro/escuro e PWA leve
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURE_MODULES.map((mod) => {
              const Icon = mod.icon;
              return (
                <article
                  key={mod.title}
                  className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900"
                >
                  <span
                    aria-hidden="true"
                    className={`flex h-9 w-9 items-center justify-center rounded-lg ${mod.iconPill}`}
                  >
                    <Icon className="h-4.5 w-4.5" strokeWidth={1.75} />
                  </span>
                  <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {mod.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {mod.description}
                  </p>
                </article>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200/80 py-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
        Core Planner — organização pessoal com foco em privacidade e simplicidade.
      </footer>
    </div>
  );
}
