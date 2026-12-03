import * as AccordionPrimitive from "@radix-ui/react-accordion";
import { cva, type VariantProps } from "class-variance-authority";
import { ChevronDown } from "lucide-react";
import * as React from "react";

import { cn } from "../../lib/utils";

const AccordionContext = React.createContext<{
  variant?: "default" | "card" | "flush";
}>({ variant: "default" });

export const accordionItemVariants = cva(
  "transition-colors",
  {
    variants: {
      variant: {
        default: "border-b border-hairline",
        card: "rounded-xl border border-hairline bg-surface-elevated/70 backdrop-blur-md mb-2 last:mb-0 shadow-sm overflow-hidden",
        flush: "border-b border-hairline/40 last:border-b-0",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export type AccordionProps = (
  | AccordionPrimitive.AccordionSingleProps
  | AccordionPrimitive.AccordionMultipleProps
) & {
  variant?: "default" | "card" | "flush";
  className?: string;
};

export const Accordion = React.forwardRef<
  HTMLDivElement,
  AccordionProps
>(({ className, variant = "default", ...props }, ref) => (
  <AccordionContext.Provider value={{ variant }}>
    <AccordionPrimitive.Root
      ref={ref}
      className={cn("w-full space-y-0", className)}
      {...(props as any)}
    />
  </AccordionContext.Provider>
));
Accordion.displayName = "Accordion";

export interface AccordionItemProps
  extends React.ComponentPropsWithoutRef<typeof AccordionPrimitive.Item>,
    VariantProps<typeof accordionItemVariants> {}

export const AccordionItem = React.forwardRef<
  React.ComponentRef<typeof AccordionPrimitive.Item>,
  AccordionItemProps
>(({ className, variant: itemVariant, ...props }, ref) => {
  const { variant: contextVariant } = React.useContext(AccordionContext);
  const variant = itemVariant || contextVariant || "default";

  return (
    <AccordionPrimitive.Item
      ref={ref}
      className={cn(accordionItemVariants({ variant }), className)}
      {...props}
    />
  );
});
AccordionItem.displayName = "AccordionItem";

export interface AccordionTriggerProps
  extends React.ComponentPropsWithoutRef<typeof AccordionPrimitive.Trigger> {
  icon?: React.ReactNode;
}

export const AccordionTrigger = React.forwardRef<
  React.ComponentRef<typeof AccordionPrimitive.Trigger>,
  AccordionTriggerProps
>(({ className, children, icon, ...props }, ref) => {
  const { variant } = React.useContext(AccordionContext);
  const isCard = variant === "card";

  return (
    <AccordionPrimitive.Header className="flex">
      <AccordionPrimitive.Trigger
        ref={ref}
        className={cn(
          "flex flex-1 items-center justify-between py-3.5 font-medium text-xs sm:text-sm text-foreground/90 transition-all select-none cursor-pointer",
          "hover:text-foreground hover:bg-white/[0.02]",
          "outline-none focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:rounded-lg",
          "active:scale-[0.99] active:duration-[50ms]",
          "[&[data-state=open]>svg]:rotate-180",
          isCard ? "px-4" : "px-1",
          className,
        )}
        {...props}
      >
        <div className="flex items-center gap-2.5 text-left min-w-0">
          {icon}
          <span>{children}</span>
        </div>
        <ChevronDown className="size-4 shrink-0 text-muted-foreground/70 transition-transform duration-[150ms] ease-[var(--motion-ease-premium,cubic-bezier(0.16,1,0.3,1))]" />
      </AccordionPrimitive.Trigger>
    </AccordionPrimitive.Header>
  );
});
AccordionTrigger.displayName = AccordionPrimitive.Trigger.displayName;

export const AccordionContent = React.forwardRef<
  React.ComponentRef<typeof AccordionPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof AccordionPrimitive.Content>
>(({ className, children, ...props }, ref) => {
  const { variant } = React.useContext(AccordionContext);
  const isCard = variant === "card";

  return (
    <AccordionPrimitive.Content
      ref={ref}
      className="overflow-hidden text-xs sm:text-sm text-muted-foreground/90 data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down"
      {...props}
    >
      <div className={cn("pb-4 pt-1 leading-relaxed", isCard ? "px-4" : "px-1", className)}>
        {children}
      </div>
    </AccordionPrimitive.Content>
  );
});
AccordionContent.displayName = AccordionPrimitive.Content.displayName;
