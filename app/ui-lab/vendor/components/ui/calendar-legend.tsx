import { StatusDot } from "./status-dot";
import { cn } from "../../lib/utils";

export interface CalendarLegendItem {
  status: string;
  label: string;
  dotStatus: "online" | "offline" | "busy" | "away" | "accent" | "cyan" | "scheduled";
}

export const defaultCalendarLegend: CalendarLegendItem[] = [
  {
    status: "scheduled",
    label: "Agendado",
    dotStatus: "scheduled", // Cyan / Electric Blue
  },
  {
    status: "published",
    label: "Publicado",
    dotStatus: "online", // Mint / Green
  },
  {
    status: "draft",
    label: "Rascunho",
    dotStatus: "away", // Amber / Away
  },
];

export interface CalendarLegendProps {
  items?: CalendarLegendItem[];
  className?: string;
}

/**
 * CalendarLegend displays color-coded StatusDot indicators for content states.
 */
export function CalendarLegend({ items = defaultCalendarLegend, className }: CalendarLegendProps) {
  return (
    <div
      role="list"
      aria-label="Legenda de status do calendário"
      className={cn("flex flex-wrap items-center gap-3 sm:gap-4 text-xs select-none", className)}
    >
      {items.map((item) => (
        <div
          key={item.status}
          role="listitem"
          className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-foreground transition-colors"
        >
          <StatusDot status={item.dotStatus} size="sm" />
          <span className="font-medium text-xs tracking-tight">{item.label}</span>
        </div>
      ))}
    </div>
  );
}
