export default function DataTable({ columns, rows, getRowKey = (row, index) => row.id ?? index, caption, emptyMessage = 'No records' }) {
  return <div className="overflow-x-auto rounded-card border border-border-subtle bg-surface shadow-[var(--shadow-card)]">
    <table className="thulir-table w-full text-sm">
      {caption && <caption className="sr-only">{caption}</caption>}
      <thead><tr>{columns.map((column) => <th key={column.key} scope="col">{column.label}</th>)}</tr></thead>
      <tbody>{rows.length ? rows.map((row, index) => <tr key={getRowKey(row, index)}>{columns.map((column) => <td key={column.key}>{column.render ? column.render(row) : row[column.key]}</td>)}</tr>) : <tr><td colSpan={columns.length} className="py-8 text-center text-charcoal-500">{emptyMessage}</td></tr>}</tbody>
    </table>
  </div>;
}
