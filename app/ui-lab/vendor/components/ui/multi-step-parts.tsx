import { ChevronRight, Pencil } from "lucide-react";
import * as React from "react";

import { cn } from "../../lib/utils";

export interface MultiStepSummaryItem {
  id: string;
  label: string;
  value: React.ReactNode;
  onEdit?: () => void;
  editLabel?: string;
}

export function MultiStepSummary({
  items,
  className,
}: {
  items: MultiStepSummaryItem[];
  className?: string;
}) {
  return (
    <div
      className={cn(
        "divide-y divide-hairline overflow-hidden rounded-xl border border-hairline bg-secondary/25",
        className,
      )}
    >
      {items.map((item) =>
        item.onEdit ? (
          <button
            key={item.id}
            type="button"
            onClick={item.onEdit}
            aria-label={item.editLabel ?? `Alterar ${item.label}`}
            className="group flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-fast hover:bg-secondary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          >
            <span className="shrink-0 text-xs text-muted-foreground">
              {item.label}
            </span>
            <span className="flex min-w-0 items-center gap-2 text-right text-sm font-medium text-foreground">
              <span className="truncate tabular-nums">{item.value}</span>
              <Pencil
                className="size-3.5 shrink-0 text-muted-foreground opacity-60 transition-fast group-hover:text-primary group-hover:opacity-100"
                aria-hidden="true"
              />
            </span>
          </button>
        ) : (
          <div
            key={item.id}
            className="flex items-center justify-between gap-3 px-4 py-3"
          >
            <span className="shrink-0 text-xs text-muted-foreground">
              {item.label}
            </span>
            <span className="min-w-0 truncate text-right text-sm font-medium text-foreground tabular-nums">
              {item.value}
            </span>
          </div>
        ),
      )}
    </div>
  );
}

export interface MultiStepOption {
  id: string;
  title: string;
  description?: string;
  icon?: React.ReactNode;
  disabled?: boolean;
  onSelect: () => void;
}

export function MultiStepOptionList({
  options,
  className,
}: {
  options: MultiStepOption[];
  className?: string;
}) {
  return (
    <div className={cn("grid gap-2.5", className)}>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          disabled={option.disabled}
          onClick={option.onSelect}
          className="group flex w-full items-center gap-3.5 rounded-xl border border-hairline bg-secondary/25 px-4 py-3 text-left transition-fast hover:border-primary/40 hover:bg-secondary/55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-45"
        >
          {option.icon && (
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-hairline bg-card text-primary transition-fast group-hover:border-primary/40">
              {option.icon}
            </span>
          )}
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-foreground leading-snug">
              {option.title}
            </span>
            {option.description && (
              <span className="mt-0.5 block text-xs text-muted-foreground leading-snug">
                {option.description}
              </span>
            )}
          </span>
          <ChevronRight
            className="size-4 shrink-0 text-muted-foreground transition-fast group-hover:translate-x-0.5 group-hover:text-foreground motion-reduce:group-hover:translate-x-0"
            aria-hidden="true"
          />
        </button>
      ))}
    </div>
  );
}
