import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";

import { cn } from "../../lib/utils";

export const progressBarVariants = cva(
  "relative w-full overflow-hidden rounded-full bg-secondary/60 border border-hairline",
  {
    variants: {
      size: {
        sm: "h-1.5",
        md: "h-2.5",
        lg: "h-4",
      },
    },
    defaultVariants: {
      size: "md",
    },
  },
);

export const progressIndicatorVariants = cva(
  "h-full rounded-full transition-all",
  {
    variants: {
      variant: {
        default: "bg-primary",
        accent: "bg-[oklch(0.82_0.16_165)]",
        success: "bg-[oklch(0.76_0.17_155)]",
        destructive: "bg-destructive",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export interface ProgressBarProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof progressBarVariants>,
    VariantProps<typeof progressIndicatorVariants> {
  value: number; // 0 to 100
  showLabel?: boolean;
  label?: string;
}

export const ProgressBar = React.forwardRef<HTMLDivElement, ProgressBarProps>(
  (
    {
      className,
      size = "md",
      variant = "default",
      value,
      showLabel = false,
      label,
      ...props
    },
    ref,
  ) => {
    const clampedValue = Math.min(100, Math.max(0, value));

    return (
      <div className="flex w-full flex-col gap-2.5">
        {(showLabel || label) && (
          <div className="flex items-center justify-between text-xs text-muted-foreground pb-1">
            <span className="font-medium text-foreground/90">{label}</span>
            {showLabel && (
              <span className="font-mono tabular-nums font-semibold text-foreground">
                {Math.round(clampedValue)}%
              </span>
            )}
          </div>
        )}
        <div
          ref={ref}
          role="progressbar"
          aria-valuenow={clampedValue}
          aria-valuemin={0}
          aria-valuemax={100}
          className={cn(progressBarVariants({ size }), className)}
          {...props}
        >
          <div
            className={cn(progressIndicatorVariants({ variant }), "will-change-[width] transform-gpu")}
            style={{
              width: `${clampedValue}%`,
              // Psychological progress easing: fast acceleration (0-70%), subtle deceleration near completion
              transitionTimingFunction: "cubic-bezier(0.12, 0.8, 0.2, 1)",
              transitionDuration: "400ms",
            }}
          />

        </div>
      </div>
    );
  },
);
ProgressBar.displayName = "ProgressBar";
