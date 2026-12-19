import type { FinanceAlert, FinanceAlertSeverity } from '@core-planner/shared-types';

const SEVERITY_STYLES: Record<FinanceAlertSeverity, string> = {
  danger:
    'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-200',
  warning:
    'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-200',
  info: 'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-900/60 dark:bg-sky-950/50 dark:text-sky-200',
};

interface AlertsBannerProps {
  alerts: FinanceAlert[];
}

export function AlertsBanner({ alerts }: AlertsBannerProps) {
  if (alerts.length === 0) {
    return null;
  }

  return (
    <section aria-label="Alertas financeiros" className="space-y-2">
      {alerts.map((alert, index) => (
        <div
          key={`${alert.code}-${alert.category ?? index}`}
          role="status"
          className={`rounded-xl border px-4 py-3 text-sm font-medium ${SEVERITY_STYLES[alert.severity]}`}
        >
          {alert.message}
        </div>
      ))}
    </section>
  );
}
