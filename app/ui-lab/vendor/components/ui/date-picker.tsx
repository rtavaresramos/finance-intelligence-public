import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isAfter,
  isBefore,
  isSameDay,
  isSameMonth,
  isToday,
  isWeekend,
  parseISO,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";
import { ptBR } from "date-fns/locale";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import * as React from "react";

import { defaultPresets, formatYmd, toDate } from "./date-picker-dates";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "./popover";
import { cn } from "../../lib/utils";

export interface DatePickerPreset {
  label: string;
  getDate: () => Date;
}

export interface DatePickerProps {
  value?: Date | string;
  range?: { start: string; end: string };
  onRangeChange?: (range: { start: string; end: string }) => void;
  onChange?: (date: Date | undefined, ymd: string) => void;
  placeholder?: string;
  minDate?: Date | string;
  maxDate?: Date | string;
  disableWeekends?: boolean;
  disabledDates?: (date: Date) => boolean;
  disabled?: boolean;
  clearable?: boolean;
  size?: "sm" | "default" | "lg";
  align?: "start" | "center" | "end";
  presets?: DatePickerPreset[];
  rangePresets?: { label: string; start: string; end: string }[];
  className?: string;
  id?: string;
}

export const DatePicker = React.forwardRef<HTMLButtonElement, DatePickerProps>(
  (
    {
      value,
      onChange,
      range,
      onRangeChange,
      placeholder = "Selecione uma data",
      minDate,
      maxDate,
      disableWeekends = false,
      disabledDates,
      disabled = false,
      clearable = true,
      size = "default",
      align = "start",
      presets = defaultPresets,
      rangePresets,
      className,
      id,
    },
    ref,
  ) => {
    const [open, setOpen] = React.useState(false);
    const [anchor, setAnchor] = React.useState<string>();
    const [hoverDay, setHoverDay] = React.useState<string>();
    const rangeMode = Boolean(onRangeChange);
    const selectedDate = toDate(rangeMode ? range?.start : value);
    const periodLabel = range?.start && range.end
      ? [range.start, range.end].map((entry) => format(parseISO(entry), "dd/MM/yyyy")).join(" – ")
      : undefined;
    const [first, last] = anchor ? [anchor, hoverDay ?? anchor].sort() : [range?.start, range?.end];
    const min = toDate(minDate);
    const max = toDate(maxDate);

    // Track visible month in the calendar
    const [viewMonth, setViewMonth] = React.useState<Date>(
      () => selectedDate || new Date(),
    );

    // Keep viewMonth synced when value changes externally
    React.useEffect(() => {
      if (selectedDate) {
        setViewMonth(selectedDate);
      }
    }, [value, range?.start]);

    const isDateDisabled = (day: Date) => {
      const normalizedDay = startOfDay(day);
      if (min && isBefore(normalizedDay, startOfDay(min))) return true;
      if (max && isAfter(normalizedDay, startOfDay(max))) return true;
      if (disableWeekends && isWeekend(normalizedDay)) return true;
      if (disabledDates && disabledDates(normalizedDay)) return true;
      return false;
    };

    const handleSelectDay = (day: Date) => {
      if (isDateDisabled(day)) return;
      const ymd = formatYmd(day);
      if (onRangeChange) {
        if (!anchor) {
          setAnchor(ymd);
          setHoverDay(undefined);
          if (!isSameMonth(day, viewMonth)) setViewMonth(day);
          return;
        }
        const [start, end] = [anchor, ymd].sort();
        onRangeChange({ start, end });
        setAnchor(undefined);
        setHoverDay(undefined);
      } else {
        onChange?.(day, ymd);
      }
      setOpen(false);
    };

    const handleClear = (e: React.MouseEvent) => {
      e.stopPropagation();
      onChange?.(undefined, "");
    };

    const handlePrevMonth = (e: React.MouseEvent) => {
      e.stopPropagation();
      setViewMonth((prev) => subMonths(prev, 1));
    };

    const handleNextMonth = (e: React.MouseEvent) => {
      e.stopPropagation();
      setViewMonth((prev) => addMonths(prev, 1));
    };

    const monthStart = startOfMonth(viewMonth);
    const monthEnd = endOfMonth(monthStart);
    const calendarStart = startOfWeek(monthStart, { weekStartsOn: 0 }); // Sunday start
    const calendarEnd = endOfWeek(monthEnd, { weekStartsOn: 0 });
    const days = eachDayOfInterval({ start: calendarStart, end: calendarEnd });

    const sizeClasses = {
      sm: "h-8 px-2.5 text-xs rounded-lg gap-1.5",
      default: "h-10 px-3 py-2 text-xs sm:text-sm rounded-xl gap-2",
      lg: "h-11 px-4 text-sm rounded-xl gap-2.5",
    };

    return (
      <Popover open={open} onOpenChange={(next) => {
        setOpen(next);
        setAnchor(undefined);
        setHoverDay(undefined);
      }}>
        <PopoverTrigger asChild>
          <button
            ref={ref}
            id={id}
            type="button"
            disabled={disabled}
            aria-label={rangeMode ? (periodLabel ? `Período selecionado: ${periodLabel}` : placeholder) : selectedDate ? `Data selecionada: ${format(selectedDate, "dd/MM/yyyy")}` : placeholder}
            className={cn(
              "inline-flex items-center justify-between border border-hairline bg-surface-elevated/80 backdrop-blur-md text-foreground select-none transition-all duration-[80ms] outline-none",
              "hover:border-white/20 hover:bg-surface-elevated focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:border-primary",
              "disabled:cursor-not-allowed disabled:opacity-40 active:scale-[0.99] active:duration-[50ms]",
              sizeClasses[size],
              className,
            )}
          >
            <div className="flex items-center gap-2 min-w-0 truncate">
              <CalendarDays className="size-4 shrink-0 text-muted-foreground/70" />
              <span
                className={cn(
                  "truncate font-mono tabular-nums",
                  !selectedDate && "text-muted-foreground opacity-60 font-sans",
                )}
              >
                {rangeMode ? periodLabel || placeholder : selectedDate
                  ? format(selectedDate, "dd 'de' MMMM, yyyy", { locale: ptBR })
                  : placeholder}
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0 ml-1">
              {clearable && !rangeMode && selectedDate && !disabled && (
                <span
                  role="button"
                  tabIndex={0}
                  onClick={handleClear}
                  onKeyDown={(e) => e.key === "Enter" && handleClear(e as unknown as React.MouseEvent)}
                  title="Limpar data"
                  aria-label="Limpar data selecionada"
                  className="inline-flex size-4.5 items-center justify-center rounded-full text-muted-foreground hover:bg-white/10 hover:text-foreground transition-colors cursor-pointer"
                >
                  <X className="size-3" />
                </span>
              )}
            </div>
          </button>
        </PopoverTrigger>

        <PopoverContent
          align={align}
          sideOffset={6}
          className="w-auto p-3 rounded-2xl border border-hairline bg-surface-elevated/95 backdrop-blur-xl shadow-2xl"
        >
          {rangeMode && <p className="calendar-range-hint" aria-live="polite">
            {anchor ? "Selecione a data final" : "Selecione a data inicial"}
          </p>}
          {/* Calendar Header: Month/Year navigation */}
          <div className="flex items-center justify-between pb-2.5 mb-2 border-b border-hairline">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Mês anterior"
              className="inline-flex size-7 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-white/10 transition-colors active:scale-95"
            >
              <ChevronLeft className="size-4" />
            </button>

            <span className="text-xs font-semibold tracking-tight text-foreground capitalize select-none">
              {format(viewMonth, "MMMM yyyy", { locale: ptBR })}
            </span>

            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="Próximo mês"
              className="inline-flex size-7 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-white/10 transition-colors active:scale-95"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>

          {/* Weekday headers */}
          <div className="grid grid-cols-7 gap-1 text-center mb-1">
            {["D", "S", "T", "Q", "Q", "S", "S"].map((d, i) => (
              <span
                key={i}
                className="size-7 flex items-center justify-center text-[10px] font-semibold text-muted-foreground opacity-60 select-none"
              >
                {d}
              </span>
            ))}
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-1">
            {days.map((day) => {
              const ymd = formatYmd(day);
              const isSelected = rangeMode ? (anchor ? ymd === anchor : ymd === first || ymd === last)
                : selectedDate && isSameDay(day, selectedDate);
              const inside = rangeMode && first && last && ymd >= first && ymd <= last;
              const isCurrentMonth = isSameMonth(day, viewMonth);
              const isCurrentDay = isToday(day);
              const disabledDay = isDateDisabled(day);

              return (
                <button
                  key={day.toISOString()}
                  type="button"
                  disabled={disabledDay}
                  onClick={() => handleSelectDay(day)}
                  aria-label={rangeMode ? format(day, "dd 'de' MMMM 'de' yyyy", { locale: ptBR }) : undefined}
                  aria-pressed={rangeMode ? Boolean(isSelected) : undefined}
                  onPointerEnter={anchor ? () => setHoverDay(ymd) : undefined}
                  onFocus={anchor ? () => setHoverDay(ymd) : undefined}
                  className={cn(
                    "relative size-7 flex items-center justify-center rounded-lg font-mono text-xs tabular-nums select-none transition-all duration-[80ms] outline-none",
                    !isCurrentMonth && "opacity-25",
                    disabledDay && "opacity-20 cursor-not-allowed",
                    !disabledDay && !isSelected && "hover:bg-white/10 hover:text-foreground text-foreground/80 cursor-pointer active:scale-95",
                    inside && !isSelected && "calendar-range-day",
                    rangeMode && "focus-visible:ring-2 focus-visible:ring-ring",
                    isSelected && "bg-primary text-primary-foreground font-semibold shadow-sm shadow-[0_0_12px_rgba(70,227,183,0.4)]",
                    isCurrentDay && !isSelected && "border border-primary/50 text-primary-ink font-medium",
                  )}
                >
                  <span>{format(day, "d")}</span>
                </button>
              );
            })}
          </div>

          {onRangeChange && !!rangePresets?.length && (
            <div className="flex flex-wrap items-center gap-1.5 pt-2.5 mt-2.5 border-t border-hairline"
              role="group" aria-label="Períodos rápidos a partir de hoje">
              {rangePresets.map(({ label, start, end }) => {
                const active = range?.start === start && range.end === end;
                return (
                  <button key={label} type="button" aria-pressed={active}
                    className={cn("rounded-md px-2 py-1 text-xs font-medium border border-hairline/60",
                      active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground hover:bg-white/10")}
                    onClick={() => {
                      onRangeChange({ start, end });
                      setAnchor(undefined);
                      setHoverDay(undefined);
                      setOpen(false);
                    }}>
                    {label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Quick Presets Bar */}
          {presets && presets.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-2.5 mt-2.5 border-t border-hairline">
              {presets.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => handleSelectDay(preset.getDate())}
                  className="rounded-md px-2 py-0.5 text-[11px] font-medium text-muted-foreground hover:text-foreground hover:bg-white/10 transition-colors border border-hairline/60"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          )}
        </PopoverContent>
      </Popover>
    );
  },
);
DatePicker.displayName = "DatePicker";
