import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Calendar, FileText } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { StatusBadge } from '../components/ui/Badge.jsx';
import Button from '../components/ui/Button.jsx';
import Card from '../components/ui/Card.jsx';
import { CardSkeleton } from '../components/ui/Skeleton.jsx';
import { fetchMyReports, resolveAssetUrl } from '../services/api.js';
import NatureBackground from '../components/backgrounds/NatureBackground.jsx';

const formatDate = (isoString) => {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
};

export default function MyReportsPage({
  user,
  onGoToLogin,
  onGoToReportWaste,
  onViewReport,
}) {
  const { t } = useTranslation();
  const [reports, setReports] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadReports = useCallback(async (signal) => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await fetchMyReports(signal);
      setReports(data.reports || []);
    } catch (err) {
      if (err.name === 'AbortError') return;
      setError(err.message || t('myReports.loading'));
    } finally {
      setIsLoading(false);
    }
  }, [t]);

  useEffect(() => {
    if (!user || user.role !== 'citizen') {
      setIsLoading(false);
      return undefined;
    }

    const controller = new AbortController();
    loadReports(controller.signal);
    return () => controller.abort();
  }, [user, loadReports]);

  if (!user) {
    return (
      <section className="mx-auto max-w-xl px-6 py-20 sm:px-8">
        <Card padding="p-8">
          <h1 className="font-display text-3xl font-bold tracking-tight text-charcoal-900">
            {t('myReports.title')}
          </h1>
          <p className="mt-3 text-base leading-relaxed text-charcoal-500">
            {t('myReports.signInPrompt')}
          </p>
          <div className="mt-8">
            <Button variant="primary" size="lg" onClick={onGoToLogin}>
              <span>{t('common.signIn')}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </Card>
      </section>
    );
  }

  if (user.role !== 'citizen') {
    return (
      <section className="mx-auto max-w-xl px-6 py-20 sm:px-8">
        <Card padding="p-8">
          <h1 className="font-display text-3xl font-bold tracking-tight text-charcoal-900">
            {t('myReports.title')}
          </h1>
          <p className="mt-3 text-base leading-relaxed text-charcoal-500">
            {t('myReports.citizenOnly')}
          </p>
        </Card>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-7xl px-6 py-12 sm:px-8 sm:py-16">
      <div className="citizen-photo-hero flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <NatureBackground variant="citizen" />
        <div className="relative z-10">
          <h1 className="font-display text-3xl font-bold tracking-tight text-charcoal-900">
            {t('myReports.title')}
          </h1>
          <p className="mt-2 text-base text-charcoal-500">
            {t('myReports.subtitle')}
          </p>
        </div>

        <Button variant="emerald" onClick={onGoToReportWaste} className="relative z-10">
          <span>{t('nav.report')}</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>

      {isLoading && (
        <div className="mt-8">
          <CardSkeleton count={3} className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3" />
        </div>
      )}

      {!isLoading && error && (
        <div className="mt-8 rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
          <p>{error}</p>
          <button
            type="button"
            onClick={() => loadReports()}
            className="mt-3 font-medium underline underline-offset-4 hover:text-red-900"
          >
            {t('common.tryAgain')}
          </button>
        </div>
      )}

      {!isLoading && !error && reports.length === 0 && (
        <Card className="mt-12 text-center" padding="px-6 py-14">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-mint-100/70 text-emerald-700">
            <FileText className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="mt-4 font-display text-lg font-bold text-charcoal-900">
            {t('myReports.emptyTitle')}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-charcoal-500">
            {t('myReports.emptySubtitle')}
          </p>
          <div className="mt-6">
            <Button variant="emerald" onClick={onGoToReportWaste}>
              <span>{t('myReports.submitFirst')}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </Card>
      )}

      {!isLoading && !error && reports.length > 0 && (
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {reports.map((report) => (
            <Card
              key={report.id}
              as="article"
              hover
              padding="p-0"
              className="flex flex-col overflow-hidden"
            >
              <div className="aspect-[16/10] w-full overflow-hidden bg-surface-muted">
                <img
                  src={resolveAssetUrl(report.imagePath)}
                  alt={`${report.category} report #${report.id}`}
                  className="h-full w-full object-cover transition-transform duration-300 hover:scale-[1.02]"
                  loading="lazy"
                />
              </div>

              <div className="flex flex-1 flex-col p-5">
                <div className="flex items-center justify-between gap-2 text-xs text-charcoal-500">
                  <span className="font-semibold text-charcoal-700">
                    {t('myReports.reportNumber', { id: report.id })}
                  </span>
                  <StatusBadge status={report.status} />
                </div>

                <h2 className="mt-2.5 font-display text-base font-bold text-charcoal-900">
                  {(report.issueCategory ? t(`issueCategories.${report.issueCategory}`, report.issueCategory) : t(`categories.${report.category}`, report.category))}
                </h2>

                <p className="mt-2 flex items-center gap-1.5 text-xs text-charcoal-500">
                  <Calendar className="h-3.5 w-3.5 text-charcoal-400" aria-hidden="true" />
                  <span>{t('myReports.submittedOn', { date: formatDate(report.createdAt) })}</span>
                </p>
                {report.resolvedAt && (
                  <p className="mt-1 text-xs font-semibold text-emerald-700">
                    {t('myReports.resolvedOn', { date: formatDate(report.resolvedAt) })}
                  </p>
                )}

                <div className="mt-5 border-t border-border-subtle pt-4">
                  <button
                    type="button"
                    onClick={() => onViewReport(report.id)}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 transition-colors hover:text-forest-900"
                  >
                    <span>{t('common.viewDetails')}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </section>
  );
}
