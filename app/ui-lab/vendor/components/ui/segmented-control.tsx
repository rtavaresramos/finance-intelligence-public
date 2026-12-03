import * as TabsPrimitive from "@radix-ui/react-tabs";
import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";

import { cn } from "../../lib/utils";

export const segmentedControlListVariants = cva(
  "inline-flex max-w-full flex-wrap items-center justify-start gap-1 rounded-xl border border-hairline p-1 text-muted-foreground select-none data-[orientation=vertical]:flex-col data-[orientation=vertical]:items-stretch",
  {
    variants: {
      variant: {
        default: "bg-surface-subtle",
        glass: "bg-glass backdrop-glass",
        ghost: "bg-transparent border-transparent",
      },
      size: {
        sm: "min-h-9",
        default: "min-h-10",
        lg: "min-h-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export const segmentedControlTriggerVariants = cva(
  "group inline-flex max-w-full items-center justify-center gap-1 rounded-lg border border-transparent text-center font-medium text-muted-foreground data-[state=active]:bg-primary/15 data-[state=active]:border-primary/30 data-[state=active]:text-primary-ink cursor-pointer transition-state hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-40 motion-reduce:transition-none",
  {
    variants: {
      variant: {
        default: "",
        glass: "data-[state=active]:shadow-[inset_0_1px_0_var(--glass-highlight)]",
      },
      size: {
        sm: "min-h-[26px] px-2 text-xs",
        default: "min-h-[30px] px-3 text-xs sm:text-sm",
        lg: "min-h-[34px] px-4 text-sm",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface SegmentedControlOption<T extends string = string> {
  value: T;
  label: React.ReactNode;
  count?: number;
  icon?: React.ReactNode;
  disabled?: boolean;
}

export interface SegmentedControlProps
  extends React.ComponentPropsWithoutRef<typeof TabsPrimitive.Root> {
  options?: SegmentedControlOption[];
  variant?: VariantProps<typeof segmentedControlListVariants>["variant"];
  size?: VariantProps<typeof segmentedControlListVariants>["size"];
  listClassName?: string;
  listLabel?: string;
  triggerClassName?: string;
}

export const SegmentedControlRoot = TabsPrimitive.Root;
export const SegmentedControlContent = TabsPrimitive.Content;

export const SegmentedControlList = React.forwardRef<
  React.ComponentRef<typeof TabsPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.List> &
    VariantProps<typeof segmentedControlListVariants>
>(({ className, variant, size, ...props }, ref) => (
  <TabsPrimitive.List
    ref={ref}
    className={cn(segmentedControlListVariants({ variant, size }), className)}
    {...props}
  />
));
SegmentedControlList.displayName = TabsPrimitive.List.displayName;

export interface SegmentedControlTriggerProps
  extends React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>,
    VariantProps<typeof segmentedControlTriggerVariants> {
  count?: number;
}

export const SegmentedControlTrigger = React.forwardRef<
  React.ComponentRef<typeof TabsPrimitive.Trigger>,
  SegmentedControlTriggerProps
>(({ className, variant, size, count, children, ...props }, ref) => (
  <TabsPrimitive.Trigger
    ref={ref}
    className={cn(segmentedControlTriggerVariants({ variant, size }), className)}
    {...props}
  >
    <span className="flex min-w-0 items-center gap-1 break-words">{children}</span>
    {typeof count === "number" && (
      <span
        className={cn(
          "inline-flex shrink-0 items-center justify-center rounded-full px-1 text-[10px] font-medium tabular-nums transition-state motion-reduce:transition-none",
          "bg-secondary text-muted-foreground border border-hairline",
          "group-data-[state=active]:bg-primary/20 group-data-[state=active]:text-primary-ink group-data-[state=active]:border-primary/30",
        )}
      >
        {count}
      </span>
    )}
  </TabsPrimitive.Trigger>
));
SegmentedControlTrigger.displayName = TabsPrimitive.Trigger.displayName;

/**
 * SegmentedControl provides both compound subcomponents and a high-level options prop API.
 */
export const SegmentedControl = React.forwardRef<
  React.ComponentRef<typeof TabsPrimitive.Root>,
  SegmentedControlProps
>(
  (
    {
      options,
      variant = "default",
      size = "default",
      listClassName,
      listLabel,
      triggerClassName,
      children,
      className,
      ...props
    },
    ref,
  ) => {
    return (
      <TabsPrimitive.Root ref={ref} {...props} className={cn("min-w-0 max-w-full", className)}>
        {options ? (
          <SegmentedControlList
            variant={variant}
            size={size}
            className={listClassName}
            aria-label={listLabel}
          >
            {options.map((opt) => (
              <SegmentedControlTrigger
                key={opt.value}
                value={opt.value}
                disabled={opt.disabled}
                count={opt.count}
                variant={variant === "glass" ? "glass" : "default"}
                size={size}
                className={triggerClassName}
              >
                {opt.icon && <span className="size-4 shrink-0">{opt.icon}</span>}
                <span className="min-w-0 [overflow-wrap:anywhere]">{opt.label}</span>
              </SegmentedControlTrigger>
            ))}
          </SegmentedControlList>
        ) : (
          children
        )}
      </TabsPrimitive.Root>
    );
  },
);
SegmentedControl.displayName = "SegmentedControl";
