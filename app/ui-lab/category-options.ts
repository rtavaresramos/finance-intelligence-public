import { useEffect, useState } from 'react';
import type { Category } from './category-catalog';

type Assignment = { category?: string | null; category_id?: number | null };

export function categoryValue(current?: Assignment) {
  return String(current?.category_id ?? (current?.category ? 'legacy' : ''));
}

export function categoryOptions(categories: Category[], kind: string, current?: Assignment) {
  const options = categories.filter((item) => item.kind === kind && !item.archived_at)
    .map((item) => ({ value: String(item.id), label: item.name }));
  const value = categoryValue(current);
  if (current?.category && !options.some((item) => item.value === value)) {
    options.push({ value, label: current.category });
  }
  return options;
}

export function useCategoryOptions(enabled: boolean, kind: string, current?: Assignment) {
  const [categories, setCategories] = useState<Category[]>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    fetch('/api/category-catalog', { signal: controller.signal }).then((response) => {
      if (!response.ok) throw new Error();
      return response.json();
    }).then((payload) => { if (!controller.signal.aborted) setCategories(payload.items); })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [enabled]);
  return {
    options: categoryOptions(categories ?? [], kind, current),
    message: failed ? 'Não foi possível carregar as categorias. Reabra o formulário para tentar novamente.'
      : !categories ? 'Carregando categorias…'
      : 'Cadastre uma categoria deste tipo em Categorias.',
  };
}
