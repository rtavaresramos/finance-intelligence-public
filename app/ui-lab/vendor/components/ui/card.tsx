import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";

import { cn } from "../../lib/utils";

export interface CardContextValue {
  outerRadius: number; // in pixels
  padding: number; // in pixels
  innerRadius: number; // in pixels: max(0, outerRadius - padding)
  flush?: "none" | "left" | "right" | "top" | "bottom" | "x" | "y" | "all";
}

const CardContext = React.createContext<CardContextValue>({
  outerRadius: 24,
  padding: 20,
  innerRadius: 4,
  flush: "none",
});

export const useCardContext = () => React.useContext(CardContext);

export const cardVariants = cva(
  "relative overflow-hidden border border-hairline text-foreground transition-state",
  {
    variants: {
      variant: {
        default:
          "bg-card shadow-card",
        elevated:
          "bg-popover border-hairline-elevated shadow-soft",
        glass: "glass-shell",
        "glass-glow": "glass-glow",
        interactive:
          "bg-card hover:bg-popover hover:border-hairline-elevated shadow-card transition-fast cursor-pointer",
      },
      radius: {
        none: "rounded-none",
        sm: "rounded-xl", // 12px
        md: "rounded-2xl", // 16px
        lg: "rounded-[24px]", // 24px - canonical portfolio style
        xl: "rounded-[32px]", // 32px
      },
      padding: {
        none: "p-0",
        sm: "p-3", // 12px
        md: "p-4", // 16px
        lg: "p-5", // 20px
        xl: "p-6", // 24px
      },
      flush: {
        none: "",
        left: "rounded-l-none border-l-0",
        right: "rounded-r-none border-r-0",
        top: "rounded-t-none border-t-0",
        bottom: "rounded-b-none border-b-0",
        x: "rounded-x-none rounded-l-none rounded-r-none border-x-0",
        y: "rounded-y-none rounded-t-none rounded-b-none border-y-0",
        all: "rounded-none border-0",
      },
    },
    defaultVariants: {
      variant: "default",
      radius: "lg",
      padding: "lg",
      flush: "none",
    },
  },
);

const RADIUS_PIXELS: Record<string, number> = {
  none: 0,
  sm: 12,
  md: 16,
  lg: 24,
  xl: 32,
};

const PADDING_PIXELS: Record<string, number> = {
  none: 0,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
};

export interface CardProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof cardVariants> {
  asChild?: boolean;
}

export const Card = React.forwardRef<HTMLDivElement, CardProps>(
  (
    {
      className,
      variant = "default",
      radius = "lg",
      padding = "lg",
      flush = "none",
      style,
      children,
      ...props
    },
    ref,
  ) => {
    const outerRadiusPx = RADIUS_PIXELS[radius || "lg"] ?? 24;
    const paddingPx = PADDING_PIXELS[padding || "lg"] ?? 20;
    const innerRadiusPx = Math.max(0, outerRadiusPx - paddingPx);

    const contextValue = React.useMemo<CardContextValue>(
      () => ({
        outerRadius: outerRadiusPx,
        padding: paddingPx,
        innerRadius: innerRadiusPx,
        flush: flush || "none",
      }),
      [outerRadiusPx, paddingPx, innerRadiusPx, flush],
    );

    const dynamicStyles = {
      "--card-radius": `${outerRadiusPx}px`,
      "--card-padding": `${paddingPx}px`,
      "--inner-radius": `${innerRadiusPx}px`,
      ...style,
    } as React.CSSProperties;

    return (
      <CardContext.Provider value={contextValue}>
        <div
          ref={ref}
          className={cn(cardVariants({ variant, radius, padding, flush }), className)}
          style={dynamicStyles}
          {...props}
        >
          {children}
        </div>
      </CardContext.Provider>
    );
  },
);
Card.displayName = "Card";

export const CardHeader = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div ref={ref} className={cn("flex flex-col gap-2 pb-5", className)} {...props} />
));
CardHeader.displayName = "CardHeader";

export const CardTitle = React.forwardRef<
  HTMLHeadingElement,
  React.HTMLAttributes<HTMLHeadingElement>
>(({ className, ...props }, ref) => (
  <h3
    ref={ref}
    className={cn("font-display text-lg md:text-xl font-semibold leading-snug tracking-tight text-foreground", className)}
    {...props}
  />
));
CardTitle.displayName = "CardTitle";

export const CardDescription = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLParagraphElement>
>(({ className, ...props }, ref) => (
  <p
    ref={ref}
    className={cn("text-sm text-muted-foreground leading-relaxed", className)}
    {...props}
  />
));
CardDescription.displayName = "CardDescription";

export const CardContent = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement> & { concentric?: boolean }
>(({ className, concentric = false, style, ...props }, ref) => {
  const { innerRadius } = useCardContext();
  const innerStyle = concentric
    ? { borderRadius: `${innerRadius}px`, ...style }
    : style;

  return (
    <div
      ref={ref}
      style={innerStyle}
      className={cn("flex-1", concentric && "overflow-hidden", className)}
      {...props}
    />
  );
});
CardContent.displayName = "CardContent";

export const CardFooter = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn("flex items-center gap-3 pt-4 mt-5 sm:mt-6 border-t border-hairline/60 text-xs text-muted-foreground", className)}
    {...props}
  />
));
CardFooter.displayName = "CardFooter";
