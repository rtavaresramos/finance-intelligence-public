import { StatusDot } from "./status-dot";
import { Tooltip, TooltipContent, TooltipTrigger } from "./tooltip";
import { cn } from "../../lib/utils";

import type { CalendarEvent, CalendarEventStatus } from "./calendar-grid";
import type { CalendarLegendItem } from "./calendar-legend";

type StatusDotState = CalendarLegendItem["dotStatus"];

function calendarEventDotStatus(status: CalendarEventStatus): StatusDotState {
  switch (status) {
    case "income":
      return "accent";
    case "expense":
      return "busy";
    case "scheduled":
    case "linkedin":
      return "scheduled";
    case "published":
    case "linkedin-published":
      return "online";
    case "approved":
    case "reviewed":
      return "away";
    case "draft":
      return "offline";
    default:
      return "away";
  }
}

function calendarEventChipClasses(status: CalendarEventStatus): string {
  switch (status) {
    case "income":
      return "border-primary/25 bg-primary/10 hover:bg-primary/20";
    case "expense":
      return "border-destructive/25 bg-destructive/10 hover:bg-destructive/20";
    case "scheduled":
    case "linkedin":
      return "border-sky-500/20 bg-sky-500/[0.06] hover:bg-sky-500/15";
    case "published":
    case "linkedin-published":
      return "border-primary/20 bg-primary/[0.06] hover:bg-primary/15";
    case "approved":
      return "border-amber-500/20 bg-amber-500/[0.08] hover:bg-amber-500/15";
    case "reviewed":
      return "border-cyan-500/20 bg-cyan-500/[0.06] hover:bg-cyan-500/15";
    case "draft":
      return "border-hairline bg-secondary/40 hover:bg-secondary/70";
    default:
      return "";
  }
}

function calendarEventStatusLabel(status: CalendarEventStatus): string {
  switch (status) {
    case "income":
      return "Recebimento";
    case "expense":
      return "Despesa";
    case "scheduled":
      return "Agendado";
    case "published":
      return "Publicado";
    case "approved":
      return "Aprovado";
    case "reviewed":
      return "Revisado";
    case "draft":
      return "Rascunho";
    case "linkedin":
      return "LinkedIn agendado";
    case "linkedin-published":
      return "LinkedIn publicado";
    default:
      return status;
  }
}


interface CalendarDayCellProps {
  date: Date;
  dateKey: string;
  dayEvents: CalendarEvent[];
  isToday: boolean;
  isSelected: boolean;
  isCurrentMonth: boolean;
  disabled: boolean;
  compact: boolean;
  onSelectDate?: (date: Date) => void;
  onSelectEvent?: (event: CalendarEvent) => void;
}

export function CalendarDayCell({
  date, dateKey, dayEvents, isToday, isSelected, isCurrentMonth, disabled, compact, onSelectDate, onSelectEvent,
}: CalendarDayCellProps) {
  return (
    <div
      role="gridcell"
      tabIndex={disabled ? -1 : 0}
      aria-disabled={disabled}
      aria-label={`${dateKey}${isToday ? " (Hoje)" : ""}${isSelected ? " (Selecionado)" : ""}`}
      onClick={() => {
        if (disabled) return;
        onSelectDate?.(date);
      }}
      onKeyDown={(e) => {
        if (disabled || e.target !== e.currentTarget) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelectDate?.(date);
        }
      }}
      className={cn(
        "group relative flex flex-col justify-between transition-all duration-[150ms] ease-[var(--motion-ease-premium,cubic-bezier(0.16,1,0.3,1))]",
        compact
          ? "min-h-[2.75rem] sm:min-h-[3.25rem] p-1 sm:p-1.5"
          : "min-h-[75px] sm:min-h-[95px] md:min-h-[110px] p-1.5 sm:p-2",
        "rounded-xl border outline-none select-none overflow-hidden",
        disabled ? "cursor-not-allowed opacity-30" : "cursor-pointer",
        // Concentric geometry: outer radius 12px (rounded-xl) with 8px padding (p-2)
        // Inner items strictly respect R_inner = max(0, 12 - 8) = 4px (rounded-sm)
        isSelected
          ? "border-primary/80 ring-2 ring-primary/40 bg-primary/10 shadow-sm"
          : isToday
            ? "border-primary/50 ring-1 ring-primary/30 bg-primary/[0.05] shadow-[inset_0_1px_0_0_rgba(70,227,183,0.12)]"
            : isCurrentMonth
              ? "border-hairline bg-card/45 hover:bg-card/75 hover:border-white/20"
              : "border-hairline/40 bg-card/15 opacity-40 hover:opacity-75",
        !disabled &&
          "focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:ring-offset-1 focus-visible:ring-offset-background",
      )}
    >
      {/* Top Bar: Day Number & Today Indicator Badge */}
      <div className="flex items-center justify-between gap-1 mb-0.5">
        <span
          className={cn(
            "text-xs font-semibold tabular-nums leading-none",
            isToday
              ? "text-primary-ink"
              : isCurrentMonth
                ? "text-foreground/90"
                : "text-muted-foreground/50",
          )}
        >
          {date.getDate()}
        </span>

        {/* Indicator badge: 13 Today */}
        {isToday && !compact && (
          <span className="hidden md:inline-flex items-center rounded-full bg-primary/20 text-primary-ink border border-primary/30 px-1.5 py-0.5 text-[9px] font-semibold tracking-tight tabular-nums animate-fade-in">
            Hoje
          </span>
        )}
        {isToday && compact && (
          <span
            className="size-1 rounded-full bg-primary shrink-0 animate-fade-in"
            title="Hoje"
          />
        )}
      </div>

      {/* Inner Events List */}
      {compact ? (
        dayEvents.length > 0 && (
          <div className="flex items-center justify-center gap-1 mt-auto pt-0.5 w-full flex-wrap">
            {dayEvents.slice(0, 3).map((event) => {
              const dotStatus = calendarEventDotStatus(event.status);

              return (
                <Tooltip key={event.id}>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectEvent?.(event);
                      }}
                      className="p-0.5 rounded-full hover:scale-125 transition-transform cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring"
                      aria-label={event.title}
                    >
                      <StatusDot status={dotStatus} size="xs" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="top" className="max-w-xs space-y-1 z-[110]">
                    <div className="flex items-center gap-1.5">
                      <StatusDot status={dotStatus} size="xs" />
                      <span className="font-semibold text-xs text-foreground">
                        {event.title}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                      {event.time && (
                        <span className="font-mono tabular-nums">{event.time}</span>
                      )}
                      {event.channel && (
                        <span className="capitalize px-1 rounded bg-white/10 text-foreground">
                          {event.channel}
                        </span>
                      )}
                      <span className="capitalize font-medium">
                        {calendarEventStatusLabel(event.status)}
                      </span>
                    </div>
                  </TooltipContent>
                </Tooltip>
              );
            })}
            {dayEvents.length > 3 && (
              <span className="text-[9px] text-muted-foreground font-mono tabular-nums">
                +{dayEvents.length - 3}
              </span>
            )}
          </div>
        )
      ) : (
        <div className="flex flex-col gap-1 w-full overflow-hidden mt-auto">
          {dayEvents.slice(0, 3).map((event) => {
            const dotStatus = calendarEventDotStatus(event.status);

            return (
              <Tooltip key={event.id}>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectEvent?.(event);
                    }}
                    className={cn(
                      "group/event flex items-center gap-1.5 w-full text-left px-1.5 py-1 text-xs truncate cursor-pointer",
                      "rounded-sm border border-hairline bg-secondary/50 hover:bg-secondary/90 hover:border-white/20 backdrop-blur-xs",
                      "transition-all duration-[150ms] ease-[var(--motion-ease-premium,cubic-bezier(0.16,1,0.3,1))]",
                      "focus-visible:ring-1 focus-visible:ring-ring/50 outline-none",
                      calendarEventChipClasses(event.status),
                    )}
                    style={{ borderRadius: `var(--event-radius)` }}
                  >
                    <StatusDot status={dotStatus} size="xs" />
                    <span className="truncate text-[11px] font-medium text-foreground/90 group-hover/event:text-foreground">
                      {event.title}
                    </span>
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top" className="max-w-xs space-y-1">
                  <div className="flex items-center gap-1.5">
                    <StatusDot status={dotStatus} size="xs" />
                    <span className="font-semibold text-xs text-foreground">
                      {event.title}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                    {event.time && (
                      <span className="font-mono tabular-nums">{event.time}</span>
                    )}
                    {event.channel && (
                      <span className="capitalize px-1 rounded bg-white/10 text-foreground">
                        {event.channel}
                      </span>
                    )}
                    <span className="capitalize font-medium">
                      {calendarEventStatusLabel(event.status)}
                    </span>
                  </div>
                </TooltipContent>
              </Tooltip>
            );
          })}

          {dayEvents.length > 3 && (
            <span className="text-[10px] text-muted-foreground font-medium pl-1 tabular-nums">
              +{dayEvents.length - 3} mais
            </span>
          )}
        </div>
      )}
    </div>
  );
}
