import { SkeletonRows } from './loading-skeleton';
import { Bell, EllipsisVertical } from 'lucide-react';
import { Button } from './vendor/components/ui/button';
import { IconButton } from './vendor/components/ui/icon-button';
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from './vendor/components/ui/popover';

export type DailyReminder = {
  id: string;
  title: string;
  amount: string;
  kind: string;
  review: () => void;
};

export function NavbarActions({ reminders, failed, preview, onRefresh, onDemo }: {
  reminders?: DailyReminder[];
  failed: boolean;
  preview: boolean;
  onRefresh: () => void;
  onDemo: () => void;
}) {
  const count = preview ? 0 : reminders?.length ?? 0;
  return <div className="navbar-actions">
    <Popover onOpenChange={(open) => { if (open) onRefresh(); }}>
      <PopoverTrigger asChild>
        <IconButton variant="outline" className="navbar-icon"
          aria-label={count ? `Notifications, ${count} pending` : 'Notifications'} data-hint="Notifications">
          <Bell aria-hidden="true" />
          {count > 0 && <span className="navbar-unread" aria-hidden="true" />}
        </IconButton>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} className="navbar-notifications" aria-labelledby="daily-notifications-title">
        <h2 id="daily-notifications-title">Today's notifications</h2>
        {preview ? <p>Return to your data to see upcoming payments.</p>
          : failed ? <p role="status">Could not refresh today’s payments.</p>
          : !reminders ? <SkeletonRows count={2} />
          : count === 0 ? <p>No payments or receipts are due today.</p> : null}
        {!preview && count > 0 && <ul className="navbar-notification-list">
          {reminders?.map((item) => <li key={item.id}>
            <div><strong>{item.title}</strong><small>{item.kind} · {item.amount}</small></div>
            <PopoverClose asChild>
              <Button size="sm" variant="outline" onClick={item.review} aria-label={`Review ${item.title}`}>Review</Button>
            </PopoverClose>
          </li>)}
        </ul>}
      </PopoverContent>
    </Popover>
    <div className="navbar-profile">
      <span className="avatar" aria-hidden="true">RT</span>
      <span><strong>Personal Finance</strong><small>Local workspace</small></span>
    </div>
    <Popover>
      <PopoverTrigger asChild>
        <IconButton variant="outline" className="navbar-icon" aria-label="More options">
          <EllipsisVertical aria-hidden="true" />
        </IconButton>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} className="navbar-options" aria-label="Finance options">
        <PopoverClose asChild>
          <Button variant="ghost" size="sm" onClick={onDemo}>
            {preview ? 'Return to my data' : 'View demo data'}
          </Button>
        </PopoverClose>
      </PopoverContent>
    </Popover>
  </div>;
}
