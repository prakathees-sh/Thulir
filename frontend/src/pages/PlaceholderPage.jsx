import { ArrowLeft } from 'lucide-react';

export default function PlaceholderPage({
  title,
  description,
  backLabel = 'Back to home',
  onBack,
}) {
  return (
    <section className="mx-auto max-w-2xl px-6 py-20 sm:px-8">
      <h1 className="text-3xl font-semibold tracking-tight text-charcoal-900">
        {title}
      </h1>
      <p className="mt-4 text-base leading-relaxed text-charcoal-500">
        {description}
      </p>
      <p className="mt-6 border-l-2 border-brand-700 pl-4 text-sm text-charcoal-700">
        This service page is not yet active. Please check back once online
        submissions are enabled.
      </p>

      {onBack && (
        <div className="mt-8">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-sm font-medium text-brand-700 transition-colors hover:text-brand-800"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{backLabel}</span>
          </button>
        </div>
      )}
    </section>
  );
}
