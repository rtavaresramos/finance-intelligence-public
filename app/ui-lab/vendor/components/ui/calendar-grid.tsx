import { ChevronLeft, ChevronRight } from "lucide-react";
import * as React from "react";

import { Button } from "./button";
import { CalendarDayCell } from "./calendar-day-cell";
import { CalendarLegend, defaultCalendarLegend, type CalendarLegendItem } from "./calendar-legend";
import { cn } from "../../lib/utils";

export { CalendarLegend, defaultCalendarLegend } from "./calendar-legend";
export type { CalendarLegendItem, CalendarLegendProps } from "./calendar-legend";

export type CalendarEventStatus = "scheduled" | "published" | "draft" | string;

export interface CalendarEvent {
  id: string;
  title: string;
  date: string; // ISO format "YYYY-MM-DD"
  time?: string;
  status: CalendarEventStatus;
  channel?: string;
  author?: string;
}

export interface CalendarGridProps {
  initialDate?: Date;
  currentDate?: Date;
  events?: CalendarEvent[];
  onSelectDate?: (date: Date) => void;
  onSelectEvent?: (event: CalendarEvent) => void;
  className?: string;
  legendItems?: CalendarLegendItem[];
  /** When false, hides the status legend row */
  showLegend?: boolean;
  /** YYYY-MM-DD highlight for date-picker flows */
  selectedDate?: string;
  /** When true, renders a denser grid (popover / inline pickers) */
  compact?: boolean;
  /** Skip selection and dim cells when this returns true */
  isDateDisabled?: (date: Date) => boolean;
}

const WEEKDAYS = ["SEG", "TER", "QUA", "QUI", "SEX", "SÁB", "DOM"];

// Canonical concentric geometry formula:
// R_inner = Math.max(0, R_outer - padding)
// Outer day cell: 12px (rounded-xl) with 8px padding (p-2) -> Inner event card: 4px (rounded-sm)
const CELL_OUTER_RADIUS_PX = 12;
const CELL_PADDING_PX = 8;
const INNER_EVENT_RADIUS_PX = Math.max(0, CELL_OUTER_RADIUS_PX - CELL_PADDING_PX); // 4px (rounded-sm)

export const CalendarGrid = React.forwardRef<HTMLDivElement, CalendarGridProps>(
  (
    {
      initialDate,
      currentDate = new Date(),
      events = [],
      onSelectDate,
      onSelectEvent,
      className,
      legendItems,
      showLegend,
      selectedDate,
      compact = false,
      isDateDisabled,
    },
    ref,
  ) => {
    const shouldShowLegend = showLegend ?? Boolean(legendItems);
    // Current viewed month state
    const [viewDate, setViewDate] = React.useState<Date>(
      () => initialDate ?? new Date(currentDate.getFullYear(), currentDate.getMonth(), 1),
    );

    const year = viewDate.getFullYear();
    const month = viewDate.getMonth();

    // Localized formatted month title (e.g. "Setembro 2026")
    const monthTitle = React.useMemo(() => {
      const raw = viewDate.toLocaleDateString("pt-BR", {
        month: "long",
        year: "numeric",
      });
      // Capitalize first letter (e.g., "Setembro 2026")
      return raw.charAt(0).toUpperCase() + raw.slice(1);
    }, [viewDate]);

    // Navigation handlers
    const handlePrevMonth = () => {
      setViewDate((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
    };

    const handleNextMonth = () => {
      setViewDate((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
    };

    const handleToday = () => {
      setViewDate(new Date(currentDate.getFullYear(), currentDate.getMonth(), 1));
    };

    // Calculate calendar grid days
    const calendarDays = React.useMemo(() => {
      // First day of current month
      const firstDay = new Date(year, month, 1);
      // Last day of current month
      const lastDay = new Date(year, month + 1, 0);

      // Convert JS Sunday=0 to Monday=0 (SEG=0, TER=1, ..., DOM=6)
      const startDayIndex = (firstDay.getDay() + 6) % 7;
      const totalDaysInMonth = lastDay.getDate();

      // Days from previous month to fill the first row
      const prevMonthLastDay = new Date(year, month, 0).getDate();
      const leadingDays: { date: Date; isCurrentMonth: boolean }[] = [];
      for (let i = startDayIndex - 1; i >= 0; i--) {
        leadingDays.push({
          date: new Date(year, month - 1, prevMonthLastDay - i),
          isCurrentMonth: false,
        });
      }

      // Days of the current month
      const currentDays: { date: Date; isCurrentMonth: boolean }[] = [];
      for (let d = 1; d <= totalDaysInMonth; d++) {
        currentDays.push({
          date: new Date(year, month, d),
          isCurrentMonth: true,
        });
      }

      // Trailing days from next month to complete 5 or 6 weeks (35 or 42 cells)
      const filledCount = leadingDays.length + currentDays.length;
      const totalCellsNeeded = filledCount <= 35 ? 35 : 42;
      const trailingDaysCount = totalCellsNeeded - filledCount;
      const trailingDays: { date: Date; isCurrentMonth: boolean }[] = [];
      for (let d = 1; d <= trailingDaysCount; d++) {
        trailingDays.push({
          date: new Date(year, month + 1, d),
          isCurrentMonth: false,
        });
      }

      return [...leadingDays, ...currentDays, ...trailingDays];
    }, [year, month]);

    // Map events by "YYYY-MM-DD"
    const eventsByDate = React.useMemo(() => {
      const map = new Map<string, CalendarEvent[]>();
      for (const ev of events) {
        const key = typeof ev.date === "string" ? ev.date.split("T")[0] : "";
        if (key) {
          const list = map.get(key) || [];
          list.push(ev);
          map.set(key, list);
        }
      }
      return map;
    }, [events]);

    const isSameDay = (d1: Date, d2: Date) => {
      return (
        d1.getFullYear() === d2.getFullYear() &&
        d1.getMonth() === d2.getMonth() &&
        d1.getDate() === d2.getDate()
      );
    };

    return (
      <div
        ref={ref}
        role="region"
        aria-label={`Calendário - ${monthTitle}`}
        className={cn(
          "flex flex-col w-full",
          compact
            ? "gap-2.5 rounded-xl border border-hairline bg-surface-elevated/50 p-2.5 sm:p-3"
            : "gap-4 rounded-2xl border border-hairline bg-surface-elevated/70 backdrop-blur-md p-3 sm:p-5 md:p-6 shadow-sm",
          className,
        )}
        style={
          {
            "--cell-radius": `${CELL_OUTER_RADIUS_PX}px`,
            "--cell-padding": `${CELL_PADDING_PX}px`,
            "--event-radius": `${INNER_EVENT_RADIUS_PX}px`,
          } as React.CSSProperties
        }
      >
        {/* Header: Controls, Title, Legend */}
        <div
          className={cn(
            "flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-hairline",
            compact && "gap-2 pb-1.5",
          )}
        >
          {/* Navigation and Month Title */}
          <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
            <h3
              className={cn(
                "tracking-tight text-foreground select-none",
                compact
                  ? "font-semibold text-sm sm:text-base"
                  : "font-display font-semibold text-base sm:text-lg md:text-xl",
              )}
            >
              {monthTitle}
            </h3>

            <div className="flex items-center gap-0.5 sm:gap-1 border border-hairline rounded-lg p-0.5 bg-card/60 backdrop-blur-xs">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={handlePrevMonth}
                aria-label="Mês anterior"
                className={cn(
                  "rounded-md text-muted-foreground hover:text-foreground",
                  compact ? "size-6" : "size-7",
                )}
              >
                <ChevronLeft className={compact ? "size-3.5" : "size-4"} />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleToday}
                className={cn(
                  "font-medium tabular-nums text-muted-foreground hover:text-foreground",
                  compact ? "h-6 px-1.5 text-[11px]" : "h-7 px-2 text-xs",
                )}
              >
                Hoje
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={handleNextMonth}
                aria-label="Próximo mês"
                className={cn(
                  "rounded-md text-muted-foreground hover:text-foreground",
                  compact ? "size-6" : "size-7",
                )}
              >
                <ChevronRight className={compact ? "size-3.5" : "size-4"} />
              </Button>
            </div>
          </div>

          {/* Status Legend */}
          {shouldShowLegend ? (
            <CalendarLegend items={legendItems ?? defaultCalendarLegend} />
          ) : null}
        </div>

        {/* Calendar 7-column Grid */}
        <div
          role="grid"
          aria-label={monthTitle}
          className={cn("w-full flex flex-col", compact ? "gap-1" : "gap-1.5")}
        >
          {/* Weekday Headers */}
          <div role="row" className="grid grid-cols-7 gap-1 sm:gap-1.5">
            {WEEKDAYS.map((day) => (
              <div
                key={day}
                role="columnheader"
                aria-label={day}
                className={cn(
                  "text-center font-medium uppercase tracking-wider text-muted-foreground/80 select-none",
                  compact ? "py-0.5 text-[10px] sm:text-[11px]" : "py-1.5 text-xs",
                )}
              >
                <span className="hidden sm:inline">{day}</span>
                <span className="sm:hidden">{day.slice(0, 1)}</span>
              </div>
            ))}
          </div>

          {/* Day Cells Grid */}
          <div className={cn("grid grid-cols-7", compact ? "gap-1" : "gap-1 sm:gap-2")}>
            {calendarDays.map(({ date, isCurrentMonth }) => {
              const dateKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
                date.getDate(),
              ).padStart(2, "0")}`;
              const dayEvents = eventsByDate.get(dateKey) || [];
              const isToday = isSameDay(date, currentDate);
              const isSelected = selectedDate === dateKey;
              const disabled = isDateDisabled?.(date) ?? false;

              return (
                <CalendarDayCell
                  key={dateKey}
                  date={date}
                  dateKey={dateKey}
                  dayEvents={dayEvents}
                  isToday={isToday}
                  isSelected={isSelected}
                  isCurrentMonth={isCurrentMonth}
                  disabled={disabled}
                  compact={compact}
                  onSelectDate={onSelectDate}
                  onSelectEvent={onSelectEvent}
                />
              );
            })}
          </div>
        </div>
      </div>
    );
  },
);

CalendarGrid.displayName = "CalendarGrid";
