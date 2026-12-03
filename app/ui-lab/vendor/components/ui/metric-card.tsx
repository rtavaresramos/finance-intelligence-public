import { cva, type VariantProps } from "class-variance-authority";
import { TrendingDown, TrendingUp, Minus } from "lucide-react";
import * as React from "react";

import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./tooltip";
import { cn } from "../../lib/utils";

export const metricCardVariants = cva(
  "flex flex-col justify-between rounded-2xl border border-hairline bg-card text-foreground transition-fast hover:border-white/20",
  {
    variants: {
      variant: {
        hero: "p-6 md:p-8 shadow-soft border-hairline-elevated bg-popover/90 gap-5",
        secondary: "p-4 md:p-5 shadow-sm bg-card gap-4",
      },
    },
    defaultVariants: {
      variant: "secondary",
    },
  },
);

export type TrendDirection = "up" | "down" | "neutral";

export interface MetricCardProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof metricCardVariants> {
  title: string;
  value: string | number;
  /** Full exact precision value to display in Tooltip on hover (e.g. '$1,248,512.80' when value is '$1.2m') */
  exactValue?: string | number;
  trend?: {
    value: string | number; // e.g. "+12.4%" or "-3.2%"
    direction: TrendDirection;
    label?: string; // e.g. "vs. mês anterior"
  };
  /** Relative date or timeframe (e.g. "há 2 horas", "últimos 30 dias") */
  relativeDate?: string;
  icon?: React.ReactNode;
  valueLabel?: string;
  valueDetail?: React.ReactNode;
}

export const MetricCard = React.forwardRef<HTMLDivElement, MetricCardProps>(
  (
    {
      className,
      variant = "secondary",
      title,
      value,
      exactValue,
      valueLabel,
      valueDetail,
      trend,
      relativeDate,
      icon,
      ...props
    },
    ref,
  ) => {
    const isHero = variant === "hero";

    const renderValue = () => {
      const formattedValue = (
        <span
          className={cn(
            "font-display font-bold tabular-nums tracking-tight text-foreground select-all",
            isHero ? "text-3xl md:text-5xl" : "text-2xl md:text-3xl",
          )}
        >
          {value}
        </span>
      );

      if (!exactValue || exactValue === value) {
        return formattedValue;
      }

      return (
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="cursor-help underline decoration-dotted decoration-muted-foreground/40 underline-offset-4">
                {formattedValue}
              </span>
            </TooltipTrigger>
            <TooltipContent>
              <span className="font-mono text-xs tabular-nums">{exactValue}</span>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      );
    };

    const renderTrend = () => {
      if (!trend) return null;

      const { direction, value: trendVal, label } = trend;
      const trendColor =
        direction === "up"
          ? "text-[oklch(0.76_0.17_155)]" // Flat mint/green
          : direction === "down"
            ? "text-destructive text-[oklch(0.70_0.13_25)]" // Softened destructive
            : "text-muted-foreground";

      const TrendIcon =
        direction === "up"
          ? TrendingUp
          : direction === "down"
            ? TrendingDown
            : Minus;

      return (
        <div className="flex items-center gap-1.5 text-xs">
          <span className={cn("inline-flex items-center gap-1 font-medium tabular-nums", trendColor)}>
            <TrendIcon className="size-3.5" />
            {trendVal}
          </span>
          {label && <span className="text-muted-foreground">{label}</span>}
        </div>
      );
    };

    return (
      <div
        ref={ref}
        className={cn(metricCardVariants({ variant }), className)}
        {...props}
      >
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs uppercase tracking-wider text-muted-foreground font-medium">
            {title}
          </span>
          {icon && <div className="text-muted-foreground/80">{icon}</div>}
        </div>

        <div className="my-2.5">
          {valueLabel && <span className="metric-value-label">{valueLabel}</span>}
          {renderValue()}
          {valueDetail}
        </div>

        {(trend || relativeDate) && (
          <div className="flex items-center justify-between gap-3 pt-3 border-t border-hairline/60">
            {renderTrend()}
            {relativeDate && (
              <span className="ml-auto text-xs text-muted-foreground">
                {relativeDate}
              </span>
            )}
          </div>
        )}
      </div>
    );
  },
);
MetricCard.displayName = "MetricCard";
