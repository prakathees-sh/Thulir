export function Skeleton({ className = '' }) {
  return (
    <div
      className={`animate-pulse rounded-md bg-surface-muted ${className}`}
      aria-hidden="true"
    />
  );
}

export function CardSkeleton({ count = 3, className = 'grid grid-cols-1 gap-4 sm:grid-cols-3' }) {
  return (
    <div className={className} role="status" aria-busy="true">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-card border border-border-subtle bg-surface p-5 shadow-[var(--shadow-card)]"
        >
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="mt-3 h-8 w-16" />
          <Skeleton className="mt-2 h-3 w-32" />
        </div>
      ))}
    </div>
  );
}

export function TableSkeleton({ rows = 5, cols = 6 }) {
  return (
    <div
      className="overflow-hidden rounded-card border border-border-subtle bg-surface shadow-[var(--shadow-card)]"
      role="status"
      aria-busy="true"
    >
      <div className="divide-y divide-border-subtle">
        <div className="grid grid-cols-6 gap-4 bg-surface-muted/70 px-4 py-3">
          {Array.from({ length: cols }).map((_, i) => (
            <Skeleton key={i} className="h-3 w-16" />
          ))}
        </div>
        {Array.from({ length: rows }).map((_, r) => (
          <div key={r} className="grid grid-cols-6 gap-4 px-4 py-4">
            {Array.from({ length: cols }).map((__, c) => (
              <Skeleton key={c} className="h-4 w-full max-w-[120px]" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
