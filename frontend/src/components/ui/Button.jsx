export default function Button({
  children,
  variant = 'primary',
  size = 'md',
  type = 'button',
  className = '',
  disabled = false,
  ...props
}) {
  const base =
    'inline-flex min-h-11 items-center justify-center gap-2 rounded-control font-medium transition-all duration-[180ms] active:translate-y-px focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60';

  const variants = {
    primary: 'bg-action-primary text-white hover:bg-action-primary-hover active:bg-action-primary-active shadow-xs hover:shadow-sm',
    emerald: 'bg-action-primary text-white hover:bg-action-primary-hover active:bg-action-primary-active shadow-xs hover:shadow-sm',
      secondary:
      'border border-border-default bg-surface text-charcoal-900 hover:border-emerald-600 hover:text-forest-900 hover:bg-surface-muted',
    ghost: 'text-charcoal-600 hover:bg-surface-muted hover:text-charcoal-900',
    danger: 'bg-red-700 text-white hover:bg-red-800 shadow-xs',
    'danger-outline': 'border border-red-200 bg-surface text-red-700 hover:bg-red-50',
    glass:
      'border border-white/25 bg-white/10 text-white backdrop-blur-sm hover:bg-white/20',
  };

  const sizes = {
    sm: 'px-3 py-1.5 text-xs',
    md: 'px-4 py-2 text-sm',
    lg: 'px-6 py-3 text-[15px]',
  };

  return (
    <button
      type={type}
      disabled={disabled}
      className={`${base} ${variants[variant] || variants.primary} ${sizes[size] || sizes.md} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
