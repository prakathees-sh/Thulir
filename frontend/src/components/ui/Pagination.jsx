export default function Pagination({ page, pageCount, onPageChange, label = 'Pagination' }) {
  if (pageCount < 2) return null;
  return <nav aria-label={label} className="flex items-center justify-between gap-3">
    <button type="button" disabled={page <= 1} onClick={() => onPageChange(page - 1)} className="thulir-control px-3 text-sm disabled:opacity-50">Previous</button>
    <span aria-live="polite" className="text-sm text-charcoal-600">{page} / {pageCount}</span>
    <button type="button" disabled={page >= pageCount} onClick={() => onPageChange(page + 1)} className="thulir-control px-3 text-sm disabled:opacity-50">Next</button>
  </nav>;
}
