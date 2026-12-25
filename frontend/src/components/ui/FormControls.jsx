const CONTROL_BASE =
  'block min-h-11 w-full rounded-control border border-border-default bg-surface px-3.5 py-2.5 text-sm text-charcoal-900 placeholder:text-charcoal-500 transition-colors focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:cursor-not-allowed disabled:bg-surface-muted disabled:opacity-70';

export function FieldLabel({ htmlFor, children, className = '' }) {
  return (
    <label
      htmlFor={htmlFor}
      className={`block text-sm font-medium text-charcoal-900 ${className}`}
    >
      {children}
    </label>
  );
}

export function Input({ className = '', ...props }) {
  return <input className={`${CONTROL_BASE} ${className}`} {...props} />;
}

export function Select({ className = '', children, ...props }) {
  return (
    <select className={`${CONTROL_BASE} ${className}`} {...props}>
      {children}
    </select>
  );
}

export function Textarea({ className = '', ...props }) {
  return <textarea className={`${CONTROL_BASE} ${className}`} {...props} />;
}
