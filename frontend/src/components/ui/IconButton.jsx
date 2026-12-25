export default function IconButton({ icon: Icon, label, className = '', size = 'md', ...props }) {
  const sizes = { sm: 'min-h-10 min-w-10', md: 'min-h-11 min-w-11', lg: 'min-h-12 min-w-12' };
  return <button type="button" aria-label={label} title={label} className={`inline-flex items-center justify-center rounded-control text-charcoal-700 transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50 ${sizes[size] || sizes.md} ${className}`} {...props}>
    <Icon aria-hidden="true" className="h-5 w-5" />
  </button>;
}
