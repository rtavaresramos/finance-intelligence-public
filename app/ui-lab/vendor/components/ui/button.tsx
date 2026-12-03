import { cva, type VariantProps } from "class-variance-authority";
import { Check, Loader2 } from "lucide-react";
import * as React from "react";

import { cn } from "../../lib/utils";

/**
 * Primary action control — HUB-009 `glass` is the restrained Applications Hub language.
 */
export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium select-none transition-fast duration-[80ms] ease-out active:scale-[0.98] active:duration-[50ms] will-change-[transform,opacity] disabled:pointer-events-none disabled:opacity-55 [&_svg]:pointer-events-none [&_svg]:shrink-0",

  {
    variants: {
      variant: {
        default:
          "rounded-full bg-primary text-primary-foreground shadow-sm hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        glass: "glass-action rounded-full",
        "glass-accent": "glass-action glass-action--accent rounded-full",
        "modal-primary": "glass-action glass-action--accent rounded-[var(--radius-inner,0.75rem)] motion-reduce:transform-none motion-reduce:transition-none",
        outline:
          "rounded-full border border-border bg-transparent text-foreground transition-colors hover:border-foreground/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        ghost:
          "rounded-full text-muted-foreground transition-colors hover:bg-secondary/40 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
      },
      size: {
        sm: "h-8 px-3 text-xs",
        md: "h-10 px-4 text-sm",
        lg: "h-11 px-6 text-sm",
        icon: "size-9 p-0",
      },
    },
    defaultVariants: {
      variant: "glass",
      size: "md",
    },
  },
);

export type OptimisticStatus = "idle" | "pending" | "success" | "error";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  /** Optimistic UI state showing active/saved feedback immediately */
  optimisticStatus?: OptimisticStatus;
  /** If true, keeps button hidden in table/list rows until row is hovered or focused */
  rowAction?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = "glass",
      size = "md",
      type = "button",
      optimisticStatus = "idle",
      rowAction = false,
      disabled,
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
          buttonVariants({ variant, size }),
          // Row action: hides until hover/focus on parent table row/group
          rowAction &&
            "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus:opacity-100 transition-fast",
          // Optimistic success state
          isSuccess &&
            "bg-[oklch(0.76_0.17_155)] text-[oklch(0.13_0.02_230)] border-transparent",
          className,
        )}
        {...props}
      >
        {isPending && <Loader2 className="size-4 animate-spin text-current" />}
        {isSuccess && <Check className="size-4 text-current animate-in zoom-in-75" />}
        {children}
      </button>
    );
  },
);
Button.displayName = "Button";
