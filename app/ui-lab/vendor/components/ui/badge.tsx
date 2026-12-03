import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";

import { cn } from "../../lib/utils";

export const badgeVariants = cva(
  "inline-flex items-center justify-center gap-1.5 font-medium select-none whitespace-nowrap shrink-0 leading-none transition-fast",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-sm",
        secondary:
          "bg-secondary/70 backdrop-blur-xs text-secondary-foreground border border-hairline",
        glass:
          "glass-action text-xs text-foreground",
        accent:
          "bg-primary/15 backdrop-blur-xs text-primary-ink border border-primary/25 shadow-[inset_0_1px_0_0_rgba(70,227,183,0.12)]",
        destructive:
          "bg-destructive/10 backdrop-blur-xs text-destructive border border-destructive/20",
        outline:
          "border border-hairline text-muted-foreground hover:border-foreground/40",
      },
      size: {
        sm: "h-6 min-w-6 px-3 py-1 text-xs rounded-full tabular-nums",
        md: "h-7 min-w-7 px-3.5 py-1 text-xs rounded-full tabular-nums",
        lg: "h-8 min-w-8 px-4 py-1.5 text-sm rounded-full tabular-nums",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "sm",
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {
  /** Numeric count to display. Enforces 99+ ceiling and tabular numbers */
  count?: number;
  /** Ceiling for numeric count before rendering `+` suffix. Default: 99 */
  max?: number;
  /** Whether to render when count is 0. Default: false */
  showZero?: boolean;
}

/**
 * Pure quantitative badge indicator with 99+ ceiling and tabular numbers.
 * Action buttons must NOT be placed inside the badge pill.
 */
export const Badge = React.forwardRef<HTMLSpanElement, BadgeProps>(
  (
    {
      className,
      variant = "default",
      size = "sm",
      count,
      max = 99,
      showZero = false,
      children,
      ...props
    },
    ref,
  ) => {
    // Zero suppression: if numeric and count is 0 without showZero, render nothing
    if (count !== undefined && count <= 0 && !showZero) {
      return null;
    }

    // Format display count with 99+ ceiling
    const displayCount =
      count !== undefined
        ? count > max
          ? `${max}+`
          : count.toString()
        : null;

    return (
      <span
        ref={ref}
        className={cn(badgeVariants({ variant, size }), className)}
        {...props}
      >
        {displayCount !== null ? (
          <span className="tabular-nums font-semibold tracking-tight">
            {displayCount}
          </span>
        ) : (
          children
        )}
      </span>
    );
  },
);
Badge.displayName = "Badge";
