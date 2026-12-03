import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";

import { cn } from "../../lib/utils";

export const inputVariants = cva(
  "flex w-full rounded-xl border border-hairline bg-card/80 px-3.5 py-2 text-sm text-foreground shadow-sm transition-fast placeholder:text-muted-foreground/60 focus-visible:outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50 [&:user-invalid]:border-destructive [&:user-invalid]:ring-2 [&:user-invalid]:ring-destructive/30",
  {
    variants: {
      inputSize: {
        sm: "h-8 text-xs px-2.5",
        md: "h-10 text-sm px-3.5",
        lg: "h-12 text-base px-4",
      },
      variant: {
        default: "border-hairline bg-card/65 backdrop-blur-md shadow-[inset_0_1px_0_0_rgba(255,255,255,0.03)]",
        filled: "border-transparent bg-secondary/70 focus-visible:bg-card",
        glass: "glass-shell border-hairline",
      },
    },
    defaultVariants: {
      inputSize: "md",
      variant: "default",
    },
  },
);

export interface InputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "size">,
    VariantProps<typeof inputVariants> {
  error?: boolean;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type = "text", inputSize = "md", variant = "default", error, ...props }, ref) => {
    return (
      <input
        ref={ref}
        type={type}
        aria-invalid={error || undefined}
        className={cn(
          inputVariants({ inputSize, variant }),
          error && "border-destructive ring-2 ring-destructive/30",
          className,
        )}
        {...props}
      />
    );
  },
);
Input.displayName = "Input";
