import { nextTabIndex } from './tabsModel.js';

export default function Tabs({ items, value, onChange, label, className = '' }) {
  const active = items.findIndex((item) => item.value === value);
  const selectByKey = (event, index) => {
    const next = nextTabIndex(event.key, index, items.length);
    if (next === null) return;
    event.preventDefault();
    onChange(items[next].value);
    event.currentTarget.parentElement?.querySelectorAll('[role="tab"]')[next]?.focus();
  };
  return <div role="tablist" aria-label={label} className={`flex gap-1 border-b border-border-subtle ${className}`}>
    {items.map((item, index) => <button key={item.value} type="button" role="tab" id={`tab-${item.value}`} aria-selected={active === index} tabIndex={active === index ? 0 : -1} onClick={() => onChange(item.value)} onKeyDown={(event) => selectByKey(event, index)} className="thulir-tab min-h-11 border-b-2 border-transparent px-4 text-sm font-semibold text-charcoal-500 transition-colors hover:text-charcoal-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">{item.label}</button>)}
  </div>;
}
