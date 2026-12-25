export default function Card({
  children,
  className = '',
  hover = false,
  padding = 'p-5',
  as: Tag = 'div',
  ...props
}) {
  return (
    <Tag
      className={`rounded-card border border-border-subtle bg-surface shadow-[var(--shadow-card)] ${
        hover
          ? 'transition-all duration-[200ms] hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-[var(--shadow-card-hover)] motion-reduce:transform-none'
          : ''
      } ${padding} ${className}`}
      {...props}
    >
      {children}
    </Tag>
  );
}
