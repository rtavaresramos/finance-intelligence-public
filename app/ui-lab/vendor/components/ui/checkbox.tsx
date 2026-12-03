import * as CheckboxPrimitive from "@radix-ui/react-checkbox";
import { cva, type VariantProps } from "class-variance-authority";
import { Check, Minus } from "lucide-react";
import * as React from "react";

import { cn } from "../../lib/utils";

export const checkboxVariants = cva(
  "peer shrink-0 flex items-center justify-center cursor-pointer select-none border transition-all duration-[80ms] outline-none focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-40 active:scale-[0.92] active:duration-[50ms]",
  {
    variants: {
      variant: {
        default:
          "border-white/20 bg-background/60 backdrop-blur-xs shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06)] hover:border-white/40 hover:bg-white/5 data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground data-[state=checked]:border-primary data-[state=checked]:shadow-[0_0_12px_-2px_rgba(70,227,183,0.45)] data-[state=indeterminate]:bg-primary data-[state=indeterminate]:text-primary-foreground data-[state=indeterminate]:border-primary",
        glass:
          "border-white/20 bg-card/60 backdrop-blur-md shadow-[inset_0_1px_0_0_rgba(255,255,255,0.1)] hover:border-white/40 hover:bg-white/10 data-[state=checked]:bg-primary/20 data-[state=checked]:text-primary-ink data-[state=checked]:border-primary/60 data-[state=checked]:shadow-[0_0_14px_-2px_rgba(70,227,183,0.45),inset_0_1px_0_0_rgba(70,227,183,0.3)] data-[state=indeterminate]:bg-primary/20 data-[state=indeterminate]:text-primary-ink data-[state=indeterminate]:border-primary/60",
        destructive:
          "border-white/20 bg-background/60 backdrop-blur-xs hover:border-destructive/40 hover:bg-destructive/5 data-[state=checked]:bg-destructive data-[state=checked]:text-destructive-foreground data-[state=checked]:border-destructive data-[state=checked]:shadow-[0_0_12px_-2px_rgba(248,113,113,0.4)] data-[state=indeterminate]:bg-destructive data-[state=indeterminate]:text-destructive-foreground data-[state=indeterminate]:border-destructive",
      },
      size: {
        sm: "size-3.5 rounded-[4px]",
        default: "size-4 rounded-[5px]",
        lg: "size-5 rounded-md",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface CheckboxProps
  extends React.ComponentPropsWithoutRef<typeof CheckboxPrimitive.Root>,
    VariantProps<typeof checkboxVariants> {}

export const Checkbox = React.forwardRef<
  React.ComponentRef<typeof CheckboxPrimitive.Root>,
  CheckboxProps
>(({ className, variant, size = "default", ...props }, ref) => {
  const iconSizeClass =
    size === "sm" ? "size-2.5" : size === "lg" ? "size-3.5" : "size-3";

  return (
    <CheckboxPrimitive.Root
      ref={ref}
      className={cn(checkboxVariants({ variant, size }), className)}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        className={cn(
          "flex items-center justify-center text-current animate-fade-in duration-80",
          "[&[data-state=indeterminate]>.lucide-check]:hidden",
          "[&:not([data-state=indeterminate])>.lucide-minus]:hidden",
        )}
      >
        <Check className={cn("stroke-[3]", iconSizeClass)} />
        <Minus className={cn("stroke-[3]", iconSizeClass)} />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
});

Checkbox.displayName = CheckboxPrimitive.Root.displayName;
