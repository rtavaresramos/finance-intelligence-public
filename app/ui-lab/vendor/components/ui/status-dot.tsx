import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";

import { cn } from "../../lib/utils";

const statusBgMap: Record<string, string> = {
  online: "bg-[oklch(0.76_0.17_155)]", // Mint / Success
  offline: "bg-[oklch(0.45_0.02_220)]", // Neutral Gray
  busy: "bg-destructive",               // Softened Destructive / Busy
  away: "bg-[oklch(0.82_0.15_80)]",     // Warning / Away
  accent: "bg-primary",                 // Brand Accent
  cyan: "bg-sky-400",                   // Electric Cyan
  scheduled: "bg-sky-400",              // Scheduled (Cyan)
};

export const statusDotVariants = cva(
  "relative inline-flex shrink-0 items-center justify-center rounded-full select-none",
  {
    variants: {
      status: {
        online: "text-[oklch(0.76_0.17_155)]",
        offline: "text-[oklch(0.45_0.02_220)]",
        busy: "text-destructive",
        away: "text-[oklch(0.82_0.15_80)]",
        accent: "text-primary-ink",
        cyan: "text-sky-400",
        scheduled: "text-sky-400",
      },
      size: {
        xs: "size-1.5",
        sm: "size-2",
        md: "size-2.5",
        lg: "size-3",
      },
    },
    defaultVariants: {
      status: "online",
      size: "sm",
    },
  },
);

export interface StatusDotProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof statusDotVariants> {
  pulse?: boolean;
}

export const StatusDot = React.forwardRef<HTMLSpanElement, StatusDotProps>(
  ({ className, status = "online", size = "sm", pulse = false, ...props }, ref) => {
    const currentStatus = status || "online";
    const bgClass = statusBgMap[currentStatus] || statusBgMap.online;

    return (
      <span
        ref={ref}
        className={cn(statusDotVariants({ status, size }), className)}
        {...props}
      >
        {pulse && (
          <span
            aria-hidden="true"
            className={cn(
              "absolute inset-0 rounded-full opacity-75 animate-ping pointer-events-none",
              bgClass,
            )}
          />
        )}
        <span
          className={cn(
            "relative size-full rounded-full",
            bgClass,
          )}
        />
      </span>
    );
  },
);
StatusDot.displayName = "StatusDot";
