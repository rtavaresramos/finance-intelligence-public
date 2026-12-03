import { useState, type ReactNode } from 'react';

export function PaginatedList<T>({ items, label, children, pageSize = 25 }: {
  items: T[]; label: string; children: (items: T[]) => ReactNode; pageSize?: number;
}) {
  const [current, setCurrent] = useState(0);
  const total = Math.max(1, Math.ceil(items.length / pageSize));
  const page = Math.min(current, total - 1);
  return <>
    {children(items.slice(page * pageSize, (page + 1) * pageSize))}
    {total > 1 && <nav className="list-pagination" aria-label={label}>
      <button type="button" disabled={!page} onClick={() => setCurrent(page - 1)}>Anterior</button>
      <span aria-live="polite">Página {page + 1} de {total}</span>
      <button type="button" disabled={page + 1 === total} onClick={() => setCurrent(page + 1)}>Próxima</button>
    </nav>}
  </>;
}
