import { categoryGridClass } from './category-grid';
import { Card } from './vendor/components/ui/card';
import { Skeleton, SkeletonCircle, SkeletonRect, SkeletonText } from './vendor/components/ui/skeleton';

export function SkeletonRows({ count = 5 }: { count?: number }) {
  return <div aria-hidden="true" className="grid gap-4">
    {Array.from({ length: count }, (_, index) => (
      <div key={index} className="flex min-w-0 items-center gap-3 border-b border-hairline pb-3">
        <SkeletonCircle />
        <SkeletonText lines={2} className="max-w-56 flex-1" />
        <Skeleton className="ml-auto h-4 w-16 shrink-0" />
      </div>
    ))}
  </div>;
}

export function CategorySkeleton() {
  return <div aria-hidden="true" className={`${categoryGridClass} gap-y-4`}>
    {Array.from({ length: 6 }, (_, index) => <Card key={index} padding="lg">
      <div className="grid gap-4">
        <div className="flex items-center gap-3 pr-8">
          <SkeletonRect className="size-12 shrink-0 rounded-lg" />
          <Skeleton className="h-5 w-24" />
        </div>
        <div className="grid gap-1">
          <Skeleton className="h-3 w-32" />
          <Skeleton className="h-5 w-24" />
        </div>
        <div className="border-t border-hairline pt-2">
          <Skeleton className="h-3 w-36" />
        </div>
      </div>
    </Card>)}
  </div>;
}

function PanelSkeleton({ chart = false, count }: { chart?: boolean; count?: number }) {
  return <Card padding="md" className="min-w-0">
    <Skeleton className="mb-5 h-5 w-2/5 max-w-40" />
    {chart ? <SkeletonRect className="h-44 w-full sm:h-56" /> : <SkeletonRows count={count} />}
  </Card>;
}

function OverviewSkeleton() {
  return <div className="grid gap-4 lg:grid-cols-2">
    <Card padding="md">
      <Skeleton className="mb-5 h-5 w-36" />
      <div className="grid gap-3 sm:grid-cols-3">
        <SkeletonRect className="h-24 w-full" />
        <SkeletonRect className="h-24 w-full" />
        <SkeletonRect className="h-24 w-full" />
      </div>
      <SkeletonRect className="mt-4 h-20 w-full" />
    </Card>
    <PanelSkeleton chart />
    <PanelSkeleton chart />
    <PanelSkeleton count={3} />
  </div>;
}

function CreditCardsSkeleton() {
  return <>
    <div className="card-page-toolbar"><Skeleton className="h-9 w-28 rounded-full" /></div>
    <div className="card-profile">
      <div className="card-profile-grid">
        <SkeletonRect className="card-illustration-frame" />
        <div className="card-profile-info">
          <SkeletonText lines={2} className="max-w-36" />
          <Skeleton className="h-9 w-44" />
          <Skeleton className="h-1 w-full" />
          <SkeletonText lines={2} className="max-w-52" />
          <Skeleton className="h-9 w-52 rounded-full" />
        </div>
      </div>
      <div className="card-statement-section">
        <Skeleton className="h-5 w-16" />
        <div className="card-statement-list">
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index} className="card-statement-summary card-statement-skeleton-row">
              <Skeleton className="h-4 w-20 max-w-full" />
              <Skeleton className="h-4 w-20 max-w-full max-[520px]:justify-self-end" />
              <span className="card-statement-status"><Skeleton className="h-6 w-20 rounded-full" /></span>
            </div>
          ))}
        </div>
      </div>
    </div>
  </>;
}

export function PageSkeleton({ page }: { page: string }) {
  return <div aria-hidden="true" data-skeleton-page={page} className="grid gap-4">
    {page === 'painel' ? <OverviewSkeleton />
      : page === 'categorias' ? <CategorySkeleton />
      : page === 'cartoes' ? <CreditCardsSkeleton />
      : page === 'analises' ? <div className="grid gap-4 lg:grid-cols-2"><PanelSkeleton chart /><PanelSkeleton count={4} /><PanelSkeleton chart /></div>
      : page === 'contas' ? <div className="grid gap-4 lg:grid-cols-2"><PanelSkeleton count={3} /><PanelSkeleton count={2} /></div>
      : page === 'patrimonio' ? <div className="grid gap-4 lg:grid-cols-2"><PanelSkeleton chart /><PanelSkeleton count={4} /></div>
      : page === 'credito' ? <div className="grid gap-4 lg:grid-cols-2"><PanelSkeleton count={3} /><PanelSkeleton count={3} /></div>
      : <PanelSkeleton count={page === 'compromissos' ? 4 : page === 'logs' ? 8 : 6} />}
  </div>;
}
