import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  CloudSun,
  Download,
  Dumbbell,
  Flame,
  GraduationCap,
  HeartPulse,
  Languages,
  Library,
  Lock,
  Music2,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Users,
  Wallet,
} from 'lucide-react';
import { BrandMark } from '../../shared/components/BrandMark';
import { ThemeToggle } from '../../shared/components/ThemeToggle';

interface PublicLandingProps {
  onOpenLogin: () => void;
  onOpenRegister: () => void;
}

const BENTO_MODULES = [
  {
    title: 'Início, Captura Rápida & Agenda',
    badge: 'Visão diária',
    description:
      'Saudação com relógio e clima, captura rápida determinística em português (com pré-visualização antes de salvar), revisão semanal/mensal, Spotify, notícias e calendário por horário.',
    icon: CalendarDays,
    accent:
      'from-indigo-500/15 to-sky-500/5 border-indigo-200/80 dark:border-indigo-900/50',
    iconClass: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/80 dark:text-indigo-300',
    span: 'md:col-span-2',
  },
  {
    title: 'Hábitos, Foco & Estudos',
    badge: 'Consistência',
    description:
      'Azulejos de hábito com sequência e pausa sem quebrar o histórico, mapa de consistência em 12 semanas, Timer Pomodoro e metas de estudo.',
    icon: GraduationCap,
    accent:
      'from-emerald-500/15 to-teal-500/5 border-emerald-200/80 dark:border-emerald-900/50',
    iconClass:
      'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300',
    span: '',
  },
  {
    title: 'Finanças com Cofre PIN',
    badge: 'Privacidade',
    description:
      'Centavos inteiros exatos, projeção mensal, metas, parcelamentos, importação CSV/OFX com revisão e Cofre opcional por PIN que oculta saldos no Início e em espaços compartilhados.',
    icon: Wallet,
    accent: 'from-sky-500/15 to-cyan-500/5 border-sky-200/80 dark:border-sky-900/50',
    iconClass: 'bg-sky-100 text-sky-700 dark:bg-sky-950/80 dark:text-sky-300',
    span: '',
  },
  {
    title: 'Saúde, Cardápio & Treinos',
    badge: 'Importador PDF',
    description:
      'Importe planos alimentares e de treino em PDF, acompanhe água, sono, jejum, exercícios com fotos reais, agenda da academia e suplementos.',
    icon: HeartPulse,
    accent:
      'from-orange-500/15 to-amber-500/5 border-orange-200/80 dark:border-orange-900/50',
    iconClass: 'bg-orange-100 text-orange-700 dark:bg-orange-950/80 dark:text-orange-300',
    span: 'md:col-span-2',
  },
  {
    title: 'Mídia & Lazer',
    badge: 'Capas automáticas',
    description:
      'Organize livros, filmes, séries (temporada e episódio) e jogos com busca automática de capas e acompanhamento de progresso.',
    icon: Library,
    accent:
      'from-violet-500/15 to-purple-500/5 border-violet-200/80 dark:border-violet-900/50',
    iconClass: 'bg-violet-100 text-violet-700 dark:bg-violet-950/80 dark:text-violet-300',
    span: '',
  },
  {
    title: 'Idiomas, Devocional & Respiração',
    badge: 'Pessoal',
    description:
      'Tradutor integrado com áudio e flashcards, devocional diário personalizado, autoconhecimento e respiração guiada animada.',
    icon: Languages,
    accent: 'from-rose-500/15 to-pink-500/5 border-rose-200/80 dark:border-rose-900/50',
    iconClass: 'bg-rose-100 text-rose-700 dark:bg-rose-950/80 dark:text-rose-300',
    span: '',
  },
  {
    title: 'Compras & Recorrências',
    badge: 'Dia a dia',
    description:
      'Listas de mercado por categoria, contas fixas recorrentes, lembretes no app e opção de espaço compartilhado para Casal ou Família.',
    icon: ShoppingCart,
    accent:
      'from-amber-500/15 to-yellow-500/5 border-amber-200/80 dark:border-amber-900/50',
    iconClass: 'bg-amber-100 text-amber-700 dark:bg-amber-950/80 dark:text-amber-300',
    span: '',
  },
] as const;

const TRUST_PILLARS = [
  {
    icon: Lock,
    title: 'Cofre Financeiro com PIN',
    description:
      'Proteja seus valores financeiros com PIN dedicado na sessão, mantendo privacidade mesmo em dispositivos compartilhados.',
  },
  {
    icon: Users,
    title: 'Individual, Casal ou Família',
    description:
      'Comece sozinho gratuitamente e, se quiser, compartilhe apenas os módulos escolhidos preservando seus dados privados.',
  },
  {
    icon: Download,
    title: 'Controle total dos seus dados',
    description:
      'Exporte tudo em JSON quando quiser ou exclua sua conta de forma definitiva com um clique. Sem anúncios e sem travas.',
  },
] as const;

const FAQ_ITEMS = [
  {
    question: 'Como funciona a captura rápida em português?',
    answer:
      'Ela usa um interpretador local e determinístico no próprio navegador para reconhecer tarefas, gastos/receitas em centavos exatos, hábitos e lembretes. Nenhuma frase é enviada para modelos externos e nada é salvo antes da sua confirmação explícita na pré-visualização.',
  },
  {
    question: 'O que o Cofre de Finanças por PIN protege?',
    answer:
      'Ao ativar um PIN (4 a 32 dígitos, armazenado como hash scrypt), a aba Finanças exige desbloqueio na sessão em memória. Enquanto o cofre está bloqueado, saldos e contas a vencer também ficam ocultos no Início e no resumo de espaços compartilhados.',
  },
  {
    question: 'Como funciona o compartilhamento Casal e Família?',
    answer:
      'Você pode começar no plano Individual gratuitamente e criar um espaço Casal (até 2 membros) ou Família (até 6 membros) na aba Conta. Apenas os módulos escolhidos pelo administrador são compartilhados; registros pessoais e contas protegidas pelo Cofre de Finanças nunca são expostos aos demais membros.',
  },
  {
    question: 'Como meus dados são protegidos e posso exportá-los?',
    answer:
      'Todos os dados são isolados por conta no banco de dados. A sessão mantém o token de acesso apenas em memória com refresh rotativo em cookie httpOnly e proteção CSRF, e o PWA nunca armazena dados autenticados offline. Você pode exportar tudo em JSON ou excluir sua conta em cascata a qualquer momento.',
  },
] as const;

export function PublicLanding({ onOpenLogin, onOpenRegister }: PublicLandingProps) {
  return (
    <div className="min-h-dvh overflow-x-clip bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/80 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-950/80">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <BrandMark className="h-7 w-7 shrink-0" />
            <span className="truncate text-base font-bold tracking-tight">
              Core Planner
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <ThemeToggle />
            <button
              type="button"
              onClick={onOpenLogin}
              className="inline-flex min-h-10 items-center justify-center rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Entrar
            </button>
            <button
              type="button"
              onClick={onOpenRegister}
              className="inline-flex min-h-10 items-center justify-center rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white shadow-sm shadow-indigo-600/20 transition-colors hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400"
            >
              Criar conta
            </button>
          </div>
        </div>
      </header>

      <main className="relative">
        {/* Ambient radial backdrop */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 -z-0 h-[480px] bg-[radial-gradient(ellipse_at_top,_rgba(99,102,241,0.16),_transparent_65%)] dark:bg-[radial-gradient(ellipse_at_top,_rgba(99,102,241,0.22),_transparent_65%)]"
        />

        {/* Hero Section */}
        <section className="relative z-10 mx-auto max-w-6xl px-4 pt-12 pb-10 sm:px-6 sm:pt-16">
          <div className="mx-auto max-w-3xl text-center">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200/90 bg-white/90 px-3.5 py-1 text-xs font-semibold text-indigo-700 shadow-2xs dark:border-indigo-900/70 dark:bg-indigo-950/60 dark:text-indigo-300">
              <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Seu painel pessoal completo, pronto para uso</span>
            </div>

            <h1 className="mt-5 text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl sm:leading-[1.1] dark:text-white">
              Organize rotina, finanças e saúde em{' '}
              <span className="bg-gradient-to-r from-indigo-600 via-sky-500 to-emerald-500 bg-clip-text text-transparent dark:from-indigo-400 dark:via-sky-400 dark:to-emerald-400">
                um só lugar
              </span>
            </h1>

            <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-300">
              Da agenda por horário aos treinos com fotos reais, controle financeiro com
              cofre de PIN, estudos, idiomas, livros, séries e devocional diário — tudo
              integrado em uma interface rápida, limpa e privada.
            </p>

            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onOpenRegister}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-6 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition-all hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400"
              >
                <span>Começar gratuitamente</span>
                <ArrowRight className="h-4 w-4" strokeWidth={2} />
              </button>
              <button
                type="button"
                onClick={onOpenLogin}
                className="inline-flex min-h-12 items-center justify-center rounded-2xl border border-slate-300 bg-white px-6 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
              >
                Já tenho conta
              </button>
            </div>
          </div>

          {/* Interactive-looking App Preview Showcase */}
          <div
            aria-hidden="true"
            className="mx-auto mt-12 max-w-5xl rounded-3xl border border-slate-200/90 bg-white/90 p-3 shadow-2xl shadow-slate-900/10 backdrop-blur-sm sm:p-5 dark:border-slate-800 dark:bg-slate-900/85 dark:shadow-black/50"
          >
            {/* Window bar */}
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
              <div className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-400/80" />
                <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
              </div>
              <span className="rounded-full bg-slate-100 px-3 py-0.5 text-[11px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                Core Planner · Painel do Dia
              </span>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <CloudSun className="h-3.5 w-3.5 text-amber-500" />
                <span>26°C</span>
              </div>
            </div>

            {/* Preview Bento Inside Mockup */}
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {/* Card 1: Habits & Study */}
              <div className="rounded-2xl border border-slate-100 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Rotina de hoje
                  </span>
                  <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                    3/4
                  </span>
                </div>
                <div className="mt-3 space-y-1.5 text-xs">
                  <div className="flex items-center gap-2 rounded-lg bg-white px-2.5 py-1.5 text-slate-400 line-through dark:bg-slate-900">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                    Beber 2,5L de água
                  </div>
                  <div className="flex items-center gap-2 rounded-lg bg-white px-2.5 py-1.5 text-slate-400 line-through dark:bg-slate-900">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                    Ler 20 páginas
                  </div>
                  <div className="flex items-center gap-2 rounded-lg bg-white px-2.5 py-1.5 font-medium text-slate-800 dark:bg-slate-900 dark:text-slate-100">
                    <Dumbbell className="h-3.5 w-3.5 text-orange-500" />
                    Academia · 18:00
                  </div>
                </div>
              </div>

              {/* Card 2: Agenda & Spotify */}
              <div className="rounded-2xl border border-slate-100 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                    <CalendarDays className="h-3.5 w-3.5" />
                    Agenda do Dia
                  </span>
                  <span className="text-[10px] font-semibold text-slate-400">
                    Timeline
                  </span>
                </div>
                <div className="mt-3 space-y-2 text-xs">
                  <div className="rounded-lg border-l-3 border-l-indigo-500 bg-indigo-50/80 px-2.5 py-1.5 dark:bg-indigo-950/50">
                    <p className="font-semibold text-indigo-900 dark:text-indigo-100">
                      09:30 · Revisão de Inglês
                    </p>
                  </div>
                  <div className="rounded-lg border-l-3 border-l-orange-500 bg-orange-50/80 px-2.5 py-1.5 dark:bg-orange-950/50">
                    <p className="font-semibold text-orange-900 dark:text-orange-100">
                      18:00 · Treino Superior A
                    </p>
                  </div>
                  <div className="flex items-center gap-2 rounded-lg bg-emerald-950/90 px-2.5 py-1.5 text-[11px] text-emerald-100">
                    <Music2 className="h-3.5 w-3.5 text-emerald-400" />
                    <span className="truncate font-medium">Spotify · Focus Playlist</span>
                  </div>
                </div>
              </div>

              {/* Card 3: Finance Vault & Wellness */}
              <div className="rounded-2xl border border-slate-100 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 dark:text-sky-300">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Finanças &amp; Saúde
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                    <Flame className="h-3 w-3" />
                    12d
                  </span>
                </div>
                <div className="mt-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between rounded-lg bg-white px-2.5 py-2 dark:bg-slate-900">
                    <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                      <Lock className="h-3 w-3 text-sky-500" />
                      Cofre protegido
                    </span>
                    <span className="font-bold tracking-wider text-slate-800 dark:text-slate-100">
                      R$ •••••
                    </span>
                  </div>
                  <div className="rounded-lg bg-white px-2.5 py-2 dark:bg-slate-900">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-500 dark:text-slate-400">
                        Sono semanal
                      </span>
                      <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                        7h 45m média
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div className="h-full w-4/5 rounded-full bg-gradient-to-r from-indigo-500 to-sky-500" />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Bento Grid of Modules */}
        <section
          aria-labelledby="landing-modules-heading"
          className="mx-auto max-w-6xl px-4 py-12 sm:px-6"
        >
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                Tudo conectado
              </p>
              <h2
                id="landing-modules-heading"
                className="mt-1 text-2xl font-bold tracking-tight text-slate-900 dark:text-white"
              >
                Cada área da sua vida no mesmo ritmo
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Tema claro/escuro · Instalável como app (PWA)
            </p>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
            {BENTO_MODULES.map((mod) => {
              const Icon = mod.icon;
              return (
                <article
                  key={mod.title}
                  className={`flex flex-col justify-between rounded-2xl border bg-gradient-to-br p-5 transition-transform duration-200 hover:-translate-y-0.5 motion-reduce:hover:translate-y-0 ${mod.accent} ${mod.span}`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`flex h-10 w-10 items-center justify-center rounded-xl ${mod.iconClass}`}
                      >
                        <Icon className="h-5 w-5" strokeWidth={1.75} />
                      </span>
                      <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-900/70 dark:text-slate-300">
                        {mod.badge}
                      </span>
                    </div>
                    <h3 className="mt-4 text-base font-semibold text-slate-900 dark:text-white">
                      {mod.title}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {mod.description}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Privacy & Trust Pillars */}
        <section
          aria-label="Privacidade e controle"
          className="mx-auto max-w-6xl px-4 py-8 sm:px-6"
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {TRUST_PILLARS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-900 dark:text-white">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-indigo-600 dark:bg-slate-800 dark:text-indigo-400">
                      <Icon className="h-4 w-4" strokeWidth={1.75} />
                    </span>
                    <span>{item.title}</span>
                  </div>
                  <p className="mt-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Transparent FAQ */}
        <section
          aria-labelledby="landing-faq-heading"
          className="mx-auto max-w-4xl px-4 py-10 sm:px-6"
        >
          <div className="text-center">
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              Transparência
            </p>
            <h2
              id="landing-faq-heading"
              className="mt-1 text-2xl font-bold tracking-tight text-slate-900 dark:text-white"
            >
              Perguntas frequentes
            </h2>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              Como o aplicativo trata captura rápida, privacidade financeira e
              compartilhamento.
            </p>
          </div>

          <div className="mt-6 space-y-2.5">
            {FAQ_ITEMS.map((item) => (
              <details
                key={item.question}
                className="group rounded-2xl border border-slate-200/90 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900"
              >
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-5 py-3.5 text-sm font-semibold text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 dark:text-white">
                  <span>{item.question}</span>
                  <ChevronDown
                    aria-hidden="true"
                    className="h-4 w-4 shrink-0 text-slate-400 transition-transform duration-150 group-open:rotate-180"
                    strokeWidth={1.75}
                  />
                </summary>
                <p className="border-t border-slate-100 px-5 py-3.5 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:text-slate-300">
                  {item.answer}
                </p>
              </details>
            ))}
          </div>
        </section>

        {/* Bottom CTA */}
        <section className="mx-auto max-w-6xl px-4 pt-6 pb-16 sm:px-6">
          <div className="rounded-3xl border border-indigo-200/80 bg-gradient-to-r from-indigo-600 to-sky-600 px-6 py-10 text-center text-white shadow-xl shadow-indigo-600/15 sm:px-10 dark:border-indigo-900/60">
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Pronto para ter sua rotina sob controle?
            </h2>
            <p className="mx-auto mt-2 max-w-xl text-sm text-indigo-100">
              Crie sua conta em segundos e personalize quais módulos quer ver na sua
              navegação.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={onOpenRegister}
                className="inline-flex min-h-11 items-center gap-2 rounded-2xl bg-white px-6 text-sm font-semibold text-indigo-700 shadow-sm transition-colors hover:bg-indigo-50"
              >
                <span>Criar conta gratuita</span>
                <ArrowRight className="h-4 w-4" strokeWidth={2} />
              </button>
              <button
                type="button"
                onClick={onOpenLogin}
                className="inline-flex min-h-11 items-center rounded-2xl border border-white/30 bg-white/10 px-6 text-sm font-semibold text-white transition-colors hover:bg-white/20"
              >
                Entrar agora
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200/80 py-6 text-center text-xs text-slate-500 dark:border-slate-800/80 dark:text-slate-400">
        Core Planner — organização pessoal completa com foco em privacidade e clareza.
      </footer>
    </div>
  );
}
