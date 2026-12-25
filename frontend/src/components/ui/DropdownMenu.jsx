import { useEffect, useRef, useState } from 'react';

export default function DropdownMenu({ label, items = [], className = '' }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    ref.current?.querySelector('[role="menuitem"]:not(:disabled)')?.focus();
    const closeOutside = (event) => { if (!ref.current?.contains(event.target)) setOpen(false); };
    const escape = (event) => { if (event.key === 'Escape') { setOpen(false); ref.current?.querySelector('button')?.focus(); } };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', closeOutside); document.removeEventListener('keydown', escape); };
  }, [open]);
  return <div ref={ref} className={`relative ${className}`}>
    <button type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="thulir-control inline-flex items-center justify-center gap-2 px-3 text-sm font-medium">{label}</button>
    {open && <div role="menu" onKeyDown={(event) => {
      const buttons = Array.from(event.currentTarget.querySelectorAll('[role="menuitem"]:not(:disabled)'));
      const index = buttons.indexOf(document.activeElement);
      const next = event.key === 'ArrowDown' ? (index + 1) % buttons.length : event.key === 'ArrowUp' ? (index - 1 + buttons.length) % buttons.length : event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : null;
      if (next !== null && buttons.length) { event.preventDefault(); buttons[next].focus(); }
    }} className="absolute right-0 z-40 mt-2 min-w-44 rounded-card border border-border-subtle bg-surface p-1 shadow-[var(--shadow-raised)]">{items.map((item) => <button key={item.id} type="button" role="menuitem" tabIndex={-1} disabled={item.disabled} onClick={() => { setOpen(false); item.onSelect?.(); }} className="flex min-h-10 w-full items-center rounded-control px-3 text-left text-sm hover:bg-surface-muted disabled:opacity-50">{item.label}</button>)}</div>}
  </div>;
}
