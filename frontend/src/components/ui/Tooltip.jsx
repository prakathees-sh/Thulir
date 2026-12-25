import { cloneElement, isValidElement, useId } from 'react';

export default function Tooltip({ content, children, className = '' }) {
  const id = useId();
  const trigger = isValidElement(children)
    ? cloneElement(children, { 'aria-describedby': [children.props['aria-describedby'], id].filter(Boolean).join(' ') })
    : children;
  return <span className={`thulir-tooltip-trigger relative inline-flex ${className}`}>
    {trigger}
    <span id={id} role="tooltip" className="thulir-tooltip pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 w-max max-w-56 -translate-x-1/2 rounded-control bg-forest-950 px-2.5 py-1.5 text-xs text-white shadow-md">{content}</span>
  </span>;
}
