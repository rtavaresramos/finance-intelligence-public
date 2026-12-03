import { AssistantChat } from './assistant-chat';
import { useThemePreference } from './theme-preference';
import { QuickActionsIsland } from './vendor/components/ui/quick-actions-island';
import { Eye, EyeOff, MessageCircle, Plus } from 'lucide-react';
import { useRef } from 'react';
import { IconButton } from './vendor/components/ui/icon-button';

export type Addition = 'movement' | 'account' | 'recurring' | 'receipt' | 'credit';

type QuickActionsProps = {
  canAdd: boolean;
  onOpenAdd: (restoreFocus: () => void) => void;
  onAssistantActivity: (saved: boolean) => void;
  preview: boolean;
  hideOverviewValues: boolean;
  onToggleOverviewValues: () => void;
};

export function QuickActions({ canAdd, onOpenAdd, onAssistantActivity, preview,
  hideOverviewValues, onToggleOverviewValues }: QuickActionsProps) {
  const { theme, changeTheme } = useThemePreference();
  const addButton = useRef<HTMLButtonElement>(null);
  const VisibilityIcon = hideOverviewValues ? EyeOff : Eye;
  const visibilityLabel = hideOverviewValues ? 'Show Overview values' : 'Hide Overview values';
  return (
    <QuickActionsIsland label="Quick actions" theme={theme} onThemeChange={changeTheme}
      themeLabel="Light theme" primaryAction={
        <IconButton ref={addButton} variant="default" size="lg" aria-label="Add" title="Add" disabled={!canAdd}
          onClick={() => onOpenAdd(() => addButton.current?.focus())}>
          <Plus aria-hidden="true" />
        </IconButton>
      }>
      <AssistantChat onActivity={onAssistantActivity} preview={preview} trigger={
        <IconButton variant="ghost" size="lg" className="quick-chat"
          aria-label="Open the finance assistant" data-hint="Finance Assistant" data-hint-meta="AI chat" data-cursor-dot="button">
          <span className="quick-chat-dot" aria-hidden="true" />
          <MessageCircle aria-hidden="true" />
        </IconButton>
      } />
      <IconButton variant="ghost" size="lg" className="quick-visibility"
        aria-label={visibilityLabel} data-hint={visibilityLabel} data-cursor-dot="button" onClick={onToggleOverviewValues}>
        <VisibilityIcon aria-hidden="true" />
      </IconButton>
    </QuickActionsIsland>
  );
}
