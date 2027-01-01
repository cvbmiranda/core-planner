import {
  ArrowRight,
  BookOpen,
  CalendarCheck2,
  CheckCircle2,
  Circle,
  Droplets,
  Dumbbell,
  Flame,
  Sparkles,
  Sun,
  UtensilsCrossed,
} from 'lucide-react';
import type { Book, FinanceBill, Habit, MealEntry } from '@core-planner/shared-types';
import type { NavSection } from '../../shared/components/AppShell';
import { ProgressBar } from '../../shared/components/ProgressBar';
import { MODULE_THEMES } from '../../shared/theme/moduleTheme';
import { formatLocalDatePtBR } from '../../shared/utils/date';
import { formatCentsBRL } from '../finance/finance.api';

interface TodayActionHubProps {
  todayKey: string;
  habitsToday: Habit[];
  completedHabitIds: Set<string>;
  togglingHabitIds: Set<string>;
  onToggleHabit: (habitId: string) => void;
  upcomingBills: FinanceBill[];
  financeVaultLocked?: boolean;
  payingBillIds: Set<string>;
  onMarkBillPaid: (billId: string) => void;
  waterMl: number;
  waterGoalMl: number;
  updatingWater: boolean;
  hasActiveFast: boolean;
  todayWorkout?: { time: string; split: string | null } | null;
  onAddWater250: () => void;
  todayMeals: MealEntry[];
  currentBook: Book | null;
  onNavigate: (section: NavSection) => void;
}

export function TodayActionHub({
  todayKey,
  habitsToday,
  completedHabitIds,
  togglingHabitIds,
  onToggleHabit,
  upcomingBills,
  financeVaultLocked = false,
  payingBillIds,
  onMarkBillPaid,
  waterMl,
  waterGoalMl,
  updatingWater,
  hasActiveFast,
  todayWorkout,
  onAddWater250,
  todayMeals,
  currentBook,
  onNavigate,
}: TodayActionHubProps) {
  const pendingHabits = habitsToday.filter((h) => !completedHabitIds.has(h.id));
  const completedCount = habitsToday.length - pendingHabits.length;

  const bookProgressPct =
    currentBook && currentBook.total_pages > 0
      ? Math.min(
          100,
          Math.round((currentBook.current_page / currentBook.total_pages) * 100)
        )
      : 0;

  return (
    <section
      aria-labelledby="today-hub-heading"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            aria-hidden="true"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300"
          >
            <Sun className="h-4.5 w-4.5" strokeWidth={1.75} />
          </span>
          <div className="min-w-0">
            <h2
              id="today-hub-heading"
              className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100"
            >
              Hoje
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Ações diretas do dia em {formatLocalDatePtBR(todayKey)}
            </p>
          </div>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* 1. Hábitos de Hoje */}
        <div className="min-w-0 rounded-xl border border-slate-100 bg-slate-50/70 p-4 dark:border-slate-800/80 dark:bg-slate-950/40">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} />
              Hábitos de hoje ({completedCount}/{habitsToday.length})
            </span>
            <button
              type="button"
              onClick={() => onNavigate('habits')}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
            >
              Abrir
              <ArrowRight className="h-3 w-3" strokeWidth={1.75} />
            </button>
          </div>

          {habitsToday.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
              Nenhum hábito agendado para hoje. Crie um hábito ou aplique um modelo pronto
              em Hábitos.
            </p>
          ) : (
            <ul className="mt-3 space-y-1.5">
              {habitsToday.slice(0, 5).map((habit) => {
                const done = completedHabitIds.has(habit.id);
                const busy = togglingHabitIds.has(habit.id);
                return (
                  <li key={habit.id}>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onToggleHabit(habit.id)}
                      className="flex w-full items-center gap-2 rounded-lg border border-slate-200/80 bg-white px-2.5 py-2 text-left text-xs transition-colors hover:border-emerald-300 disabled:opacity-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-emerald-800"
                    >
                      {done ? (
                        <CheckCircle2
                          className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                          strokeWidth={1.75}
                        />
                      ) : (
                        <Circle
                          className="h-4 w-4 shrink-0 text-slate-400"
                          strokeWidth={1.75}
                        />
                      )}
                      <span
                        className={`min-w-0 flex-1 truncate font-medium ${
                          done
                            ? 'text-slate-400 line-through dark:text-slate-500'
                            : 'text-slate-800 dark:text-slate-100'
                        }`}
                      >
                        {habit.title}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* 2. Contas a vencer / hoje */}
        <div className="min-w-0 rounded-xl border border-slate-100 bg-slate-50/70 p-4 dark:border-slate-800/80 dark:bg-slate-950/40">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 dark:text-sky-300">
              <CalendarCheck2 className="h-3.5 w-3.5" strokeWidth={1.75} />
              Contas a vencer ({upcomingBills.length})
            </span>
            <button
              type="button"
              onClick={() => onNavigate('finances')}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
            >
              Finanças
              <ArrowRight className="h-3 w-3" strokeWidth={1.75} />
            </button>
          </div>

          {financeVaultLocked ? (
            <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
              Cofre de Finanças ativo. Desbloqueie em Finanças para visualizar contas a
              vencer.
            </p>
          ) : upcomingBills.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
              Nenhuma conta pendente para hoje ou para os próximos 7 dias.
            </p>
          ) : (
            <ul className="mt-3 space-y-1.5">
              {upcomingBills.slice(0, 4).map((bill) => {
                const overdue = bill.due_date < todayKey;
                const busy = payingBillIds.has(bill.id);
                return (
                  <li
                    key={bill.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-white px-2.5 py-2 text-xs dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-slate-800 dark:text-slate-100">
                        {bill.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {formatLocalDatePtBR(bill.due_date)}
                        {overdue ? ' • Atrasada' : ''}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="font-semibold tabular-nums text-slate-800 dark:text-slate-100">
                        {formatCentsBRL(bill.amount_cents)}
                      </span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onMarkBillPaid(bill.id)}
                        className="rounded-md bg-sky-600 px-2 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-sky-700 disabled:opacity-50 dark:bg-sky-500 dark:hover:bg-sky-400"
                      >
                        {busy ? '...' : 'Pagar'}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* 3. Hidratação, Jejum e Refeições */}
        <div className="min-w-0 rounded-xl border border-slate-100 bg-slate-50/70 p-4 dark:border-slate-800/80 dark:bg-slate-950/40">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-700 dark:text-orange-300">
              <Droplets className="h-3.5 w-3.5" strokeWidth={1.75} />
              Hidratação e Alimentação
            </span>
            <button
              type="button"
              disabled={updatingWater}
              onClick={onAddWater250}
              className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-sky-700 disabled:opacity-50 dark:bg-sky-500 dark:hover:bg-sky-400"
            >
              <Droplets className="h-3 w-3" strokeWidth={2} />
              {updatingWater ? 'Salvando...' : '+250 ml'}
            </button>
          </div>

          <div className="mt-3 space-y-2.5">
            <ProgressBar
              completed={Math.min(waterMl, waterGoalMl)}
              total={Math.max(1, waterGoalMl)}
              label={`Água hoje: ${waterMl} ml / ${waterGoalMl} ml`}
              barClassName="bg-sky-600 dark:bg-sky-500"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <UtensilsCrossed
                  className="h-3.5 w-3.5 text-orange-500"
                  strokeWidth={1.75}
                />
                {todayMeals.length > 0
                  ? `${todayMeals.length} refeição(ões) planejada(s) hoje`
                  : 'Cardápio de hoje vazio'}
              </span>
              {hasActiveFast && (
                <span className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2 py-0.5 text-[11px] font-semibold text-orange-700 dark:bg-orange-950/60 dark:text-orange-300">
                  <Flame className="h-3 w-3" strokeWidth={1.75} />
                  Jejum ativo
                </span>
              )}
            </div>
            {todayWorkout && (
              <button
                type="button"
                onClick={() => onNavigate('meals')}
                className="flex w-full items-center justify-between gap-2 rounded-lg border border-orange-200/80 bg-orange-50/70 px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-orange-100/70 dark:border-orange-900/50 dark:bg-orange-950/30 dark:hover:bg-orange-950/50"
              >
                <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold text-orange-800 dark:text-orange-200">
                  <Dumbbell className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                  <span className="truncate">
                    Academia às {todayWorkout.time}
                    {todayWorkout.split ? ` · ${todayWorkout.split}` : ''}
                  </span>
                </span>
                <ArrowRight className="h-3 w-3 shrink-0 text-orange-600 dark:text-orange-400" />
              </button>
            )}
          </div>
        </div>

        {/* 4. Leitura em curso */}
        <div className="min-w-0 rounded-xl border border-slate-100 bg-slate-50/70 p-4 dark:border-slate-800/80 dark:bg-slate-950/40">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-700 dark:text-violet-300">
              <BookOpen className="h-3.5 w-3.5" strokeWidth={1.75} />
              Leitura em curso
            </span>
            <button
              type="button"
              onClick={() => onNavigate('reading')}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
            >
              Biblioteca
              <ArrowRight className="h-3 w-3" strokeWidth={1.75} />
            </button>
          </div>

          {currentBook ? (
            <div className="mt-3 space-y-2">
              <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                {currentBook.title}
              </p>
              <ProgressBar
                completed={currentBook.current_page}
                total={Math.max(1, currentBook.total_pages)}
                label={`Página ${currentBook.current_page} de ${currentBook.total_pages} (${bookProgressPct}%)`}
                barClassName={MODULE_THEMES.reading.progressBar}
              />
            </div>
          ) : (
            <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
              Nenhum livro ativo no momento. Cadastre sua leitura atual para acompanhar o
              ritmo diário.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
