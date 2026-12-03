import { cva, type VariantProps } from "class-variance-authority";
import { Check, Loader2 } from "lucide-react";
import * as React from "react";

import { cn } from "../../lib/utils";
import type { OptimisticStatus } from "./button";

export const iconButtonVariants = cva(
  "inline-flex shrink-0 items-center justify-center rounded-full select-none transition-fast duration-[80ms] ease-out active:scale-[0.98] active:duration-[50ms] will-change-[transform,opacity] disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background [&_svg]:pointer-events-none [&_svg]:shrink-0",

  {
    variants: {
      variant: {
        glass: "glass-action",
        "glass-accent": "glass-action glass-action--accent",
        default: "bg-primary text-primary-foreground shadow-sm hover:opacity-90",
        outline: "border border-border bg-transparent text-foreground hover:border-foreground/40",
        ghost: "text-muted-foreground hover:bg-secondary/50 hover:text-foreground",
      },
      size: {
        sm: "size-7 text-xs [&_svg]:size-3.5",
        md: "size-9 text-sm [&_svg]:size-4",
        lg: "size-11 text-base [&_svg]:size-5",
      },
    },
    defaultVariants: {
      variant: "glass",
      size: "md",
    },
  },
);

export interface IconButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof iconButtonVariants> {
  /** Accessible label is mandatory for screen readers */
  "aria-label": string;
  /** Optimistic UI state showing active/saved feedback immediately */
  optimisticStatus?: OptimisticStatus;
  /** If true, keeps button hidden in table/list rows until row is hovered or focused */
  rowAction?: boolean;
}

export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(
  (
    {
      className,
      variant = "glass",
      size = "md",
      type = "button",
      optimisticStatus = "idle",
      rowAction = false,
      disabled,
      title,
      children,
      ...props
    },
    ref,
  ) => {
    const isPending = optimisticStatus === "pending";
    const isSuccess = optimisticStatus === "success";

    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || isPending}
        className={cn(
          iconButtonVariants({ variant, size }),
          rowAction &&
            "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus:opacity-100 transition-fast",
          isSuccess &&
            "bg-[oklch(0.76_0.17_155)] text-[oklch(0.13_0.02_230)] border-transparent",
          className,
        )}
        data-cursor-dot="button"
        data-hint={title || props["aria-label"]}
        {...props}
      >
        {isPending ? (
          <Loader2 className="size-4 animate-spin text-current" />
        ) : isSuccess ? (
          <Check className="size-4 text-current animate-in zoom-in-75" />
        ) : (
          children
        )}
      </button>
    );
  },
);
IconButton.displayName = "IconButton";
