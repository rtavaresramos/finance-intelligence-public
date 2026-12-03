import { useLayoutEffect, useRef, type ReactNode } from 'react';

export const categoryGridClass = 'grid grid-cols-[repeat(auto-fill,minmax(min(100%,16rem),1fr))] items-start gap-x-4';

export function CategoryGridItem({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const item = ref.current;
    if (!item) return;
    // Each implicit row is one pixel. Reserve the natural height and the
    // bottom padding so the next card can start in the first free column.
    const setSpan = (height: number) => {
      item.style.gridRowEnd = `span ${Math.max(1, Math.ceil(height))}`;
    };
    setSpan(item.getBoundingClientRect().height);
    const observer = new ResizeObserver(([entry]) => {
      setSpan(entry.borderBoxSize[0].blockSize);
    });
    observer.observe(item, { box: 'border-box' });
    return () => observer.disconnect();
  }, []);

  return <div ref={ref} className="min-w-0 pb-4">{children}</div>;
}
