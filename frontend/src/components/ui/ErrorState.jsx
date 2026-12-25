export default function ErrorState({ title, message, onRetry, retryLabel = 'Try again', className = '' }) {
  return <section role="alert" className={`rounded-card border border-status-error/30 bg-status-error-bg p-5 text-status-error ${className}`}>
    <h2 className="font-semibold">{title}</h2>
    {message && <p className="mt-1 text-sm">{message}</p>}
    {onRetry && <button type="button" onClick={onRetry} className="mt-3 min-h-10 rounded-control border border-current px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2">{retryLabel}</button>}
  </section>;
}
