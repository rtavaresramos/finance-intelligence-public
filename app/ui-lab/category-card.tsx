import { ArrowDownLeft, ArrowUpRight, EllipsisVertical } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import type { Category } from './category-catalog';
import { Button } from './vendor/components/ui/button';
import { SidePanel, SidePanelTrigger } from './vendor/components/ui/side-panel';
import { Card } from './vendor/components/ui/card';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from './vendor/components/ui/dropdown-menu';
import { IconButton } from './vendor/components/ui/icon-button';

export type CategoryAction = 'edit' | 'archive' | 'restore' | 'delete' | 'budget';
const coverLabels = {
  pending: 'Generating cover…', failed: 'Cover unavailable', unavailable: 'Default cover',
  ready: '',
};

export function CategoryCard({ row, busy, insight, details, onAction, onCover }: {
  row: Category;
  busy: boolean;
  insight?: ReactNode;
  details: ReactNode;
  onAction: (action: CategoryAction, trigger: HTMLButtonElement | null) => void;
  onCover: () => void;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const openingDialog = useRef(false);
  const [failedVersion, setFailedVersion] = useState(0);
  const Icon = row.kind === 'expense' ? ArrowUpRight : ArrowDownLeft;
  const version = row.cover_version;
  const image = version > 0 && failedVersion !== version;
  const broken = failedVersion === version && version > 0;
  const coverLabel = row.cover_status === 'failed' && image ? 'Could not change cover'
    : broken && row.cover_status !== 'pending' ? 'Cover unavailable' : coverLabels[row.cover_status];
  const coverAction = row.cover_status === 'failed' || broken
    ? 'Try generating the cover again'
    : version > 0 ? 'Generate another cover' : 'Generate cover';

  function act(action: CategoryAction) {
    openingDialog.current = true;
    onAction(action, trigger.current);
  }

  return (
    <SidePanel>
    <Card padding="lg" variant="interactive">
      <SidePanelTrigger asChild>
        <Button type="button" variant="ghost" aria-label={`View details for ${row.name}`}
          className="absolute inset-0 z-10 h-full w-full rounded-[inherit] !bg-transparent focus-visible:ring-2 focus-visible:ring-inset" />
      </SidePanelTrigger>
      <article className="grid min-w-0 gap-4">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <IconButton ref={trigger} variant="ghost" size="md"
              className="absolute right-2 top-2 z-20"
              aria-label={`Actions for ${row.name}`}>
              <EllipsisVertical aria-hidden="true" />
            </IconButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" onCloseAutoFocus={(event) => {
            if (openingDialog.current) {
              event.preventDefault();
              openingDialog.current = false;
            }
          }}>
            <DropdownMenuItem onSelect={() => act('edit')}>Edit name or type</DropdownMenuItem>
            <DropdownMenuItem disabled={busy || row.cover_status === 'pending'} onSelect={onCover}>
              {row.cover_status === 'pending' ? 'Generating cover…' : coverAction}
            </DropdownMenuItem>
            {row.kind === 'expense' && <DropdownMenuItem onSelect={() => act('budget')}>Manage budget</DropdownMenuItem>}
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => act(row.archived_at ? 'restore' : 'archive')}>
              {row.archived_at ? 'Restore' : 'Archive'}
            </DropdownMenuItem>
            <DropdownMenuItem className="text-destructive" onSelect={() => act('delete')}>Delete</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <header className="flex min-h-12 min-w-0 items-center gap-3 pr-8">
          <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-lg bg-secondary text-primary-ink">
            {image
              ? <img alt="" width={48} height={48} className="size-full object-cover"
                  src={`/api/category-catalog/${row.id}/cover?v=${version}`}
                  onError={() => setFailedVersion(version)} />
              : <Icon className="size-5" />}
          </span>
          <h2 className="min-w-0 font-display text-lg font-semibold leading-tight [overflow-wrap:anywhere]">{row.name}</h2>
        </header>
        {insight}
        {coverLabel && <small className="text-muted-foreground">{coverLabel}</small>}
      </article>
    </Card>
    {details}
    </SidePanel>
  );
}
