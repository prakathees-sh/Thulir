import { Check, XCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { REPORT_TIMELINE_STEPS } from '../../config/navigation.js';

export default function StatusTimeline({ currentStatus = 'submitted' }) {
  const { t } = useTranslation();

  if (currentStatus === 'rejected') {
    return (
      <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm text-red-900">
        <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" aria-hidden="true" />
        <div>
          <p className="font-semibold">{t('status.rejected')}</p>
        </div>
      </div>
    );
  }

  const activeIndex = Math.max(
    0,
    REPORT_TIMELINE_STEPS.findIndex((step) => step.key === currentStatus)
  );

  return (
    <ol className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between sm:gap-2">
      {REPORT_TIMELINE_STEPS.map((step, index) => {
        const isCompleted = index < activeIndex || currentStatus === 'resolved';
        const isCurrent = index === activeIndex && currentStatus !== 'resolved';

        return (
          <li
            key={step.key}
            className="flex items-center gap-3 sm:flex-1 sm:flex-col sm:items-center sm:gap-2"
          >
            <div className="flex w-full items-center sm:justify-center">
              <div
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold transition-all ${
                  isCompleted
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : isCurrent
                      ? 'bg-forest-900 text-white ring-4 ring-mint-100'
                      : 'bg-surface-muted text-charcoal-400 ring-1 ring-border-default'
                }`}
              >
                {isCompleted ? (
                  <Check className="h-4 w-4" aria-hidden="true" />
                ) : (
                  index + 1
                )}
              </div>
              {index < REPORT_TIMELINE_STEPS.length - 1 && (
                <div
                  className={`mx-2 hidden h-0.5 flex-1 rounded-full sm:block ${
                    index < activeIndex ? 'bg-emerald-600' : 'bg-border-subtle'
                  }`}
                  aria-hidden="true"
                />
              )}
            </div>
            <span
              className={`text-xs font-medium sm:text-center ${
                isCompleted || isCurrent ? 'text-charcoal-900' : 'text-charcoal-400'
              }`}
            >
              {t(`status.${step.key}`, step.label)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
