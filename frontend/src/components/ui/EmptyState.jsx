export default function EmptyState({ title, description, action, icon: Icon, className = '' }) {
  return <section className={`thulir-panel flex min-h-40 flex-col items-center justify-center p-6 text-center ${className}`}>
    {Icon && <Icon aria-hidden="true" className="mb-3 h-8 w-8 text-action-primary" />}
    <h2 className="font-display text-lg font-semibold text-charcoal-900">{title}</h2>
    {description && <p className="mt-1 max-w-lg text-sm text-charcoal-500">{description}</p>}
    {action && <div className="mt-4">{action}</div>}
  </section>;
}
