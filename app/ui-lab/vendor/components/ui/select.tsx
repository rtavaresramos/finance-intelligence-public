import * as SelectPrimitive from "@radix-ui/react-select";
import { cva, type VariantProps } from "class-variance-authority";
import { Check, ChevronDown, ChevronUp } from "lucide-react";
import * as React from "react";

import { cn } from "../../lib/utils";

export const selectTriggerVariants = cva(
  "inline-flex w-full items-center justify-between gap-2 text-foreground outline-none transition-fast select-none cursor-pointer disabled:cursor-not-allowed disabled:opacity-50",
  {
    variants: {
      variant: {
        default:
          "rounded-xl border border-hairline bg-card/75 backdrop-blur-xs text-foreground shadow-xs hover:bg-card/90 hover:border-white/15 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/30",
        card:
          "rounded-xl border border-hairline bg-surface-elevated/70 backdrop-blur-md text-foreground shadow-sm hover:bg-surface-elevated/90 hover:border-white/20 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/40",
        ghost:
          "rounded-lg border border-transparent text-foreground hover:bg-muted/50 focus-visible:ring-1 focus-visible:ring-ring/30",
      },
      size: {
        sm: "h-9 px-3 py-1.5 text-xs rounded-lg",
        md: "h-10 px-3.5 py-2 text-sm rounded-xl",
        lg: "h-11 px-4 py-2.5 text-sm rounded-xl",
      },
      invalid: {
        true: "border-destructive ring-2 ring-destructive/30 focus-visible:border-destructive focus-visible:ring-destructive/40",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "md",
    },
  },
);

export const Select = SelectPrimitive.Root;
export const SelectGroup = SelectPrimitive.Group;
export const SelectValue = SelectPrimitive.Value;

export interface SelectTriggerProps
  extends React.ComponentPropsWithoutRef<typeof SelectPrimitive.Trigger>,
    VariantProps<typeof selectTriggerVariants> {
  icon?: React.ReactNode;
}

export const SelectTrigger = React.forwardRef<
  React.ComponentRef<typeof SelectPrimitive.Trigger>,
  SelectTriggerProps
>(({ className, children, variant = "default", size = "md", invalid = false, icon, ...props }, ref) => {
  // If variant is "card" and size was not explicitly customized to sm, default size to lg (44px, px-4) to match accordion card padding
  const effectiveSize = variant === "card" && size === "md" ? "lg" : size;

  return (
    <SelectPrimitive.Trigger
      ref={ref}
      className={cn(
        selectTriggerVariants({ variant, size: effectiveSize, invalid }),
        "[&[data-state=open]_.select-chevron]:rotate-180 [&[data-state=open]>svg]:rotate-180",
        className,
      )}
      {...props}
    >
      <div className="flex items-center gap-2.5 min-w-0 flex-1 text-left truncate">
        {icon && <span className="shrink-0 text-muted-foreground/80">{icon}</span>}
        <span className="truncate">{children}</span>
      </div>
      <SelectPrimitive.Icon asChild>
        <ChevronDown className="select-chevron size-4 shrink-0 text-muted-foreground/70 transition-transform duration-[150ms] ease-[var(--motion-ease-premium,cubic-bezier(0.16,1,0.3,1))]" />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  );
});
SelectTrigger.displayName = SelectPrimitive.Trigger.displayName;

export const SelectScrollUpButton = React.forwardRef<
  React.ComponentRef<typeof SelectPrimitive.ScrollUpButton>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.ScrollUpButton>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.ScrollUpButton
    ref={ref}
    className={cn("flex cursor-default items-center justify-center py-1 text-muted-foreground", className)}
    {...props}
  >
    <ChevronUp className="size-4" />
  </SelectPrimitive.ScrollUpButton>
));
SelectScrollUpButton.displayName = SelectPrimitive.ScrollUpButton.displayName;

export const SelectScrollDownButton = React.forwardRef<
  React.ComponentRef<typeof SelectPrimitive.ScrollDownButton>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.ScrollDownButton>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.ScrollDownButton
    ref={ref}
    className={cn("flex cursor-default items-center justify-center py-1 text-muted-foreground", className)}
    {...props}
  >
    <ChevronDown className="size-4" />
  </SelectPrimitive.ScrollDownButton>
));
SelectScrollDownButton.displayName = SelectPrimitive.ScrollDownButton.displayName;

export interface SelectContentProps
  extends React.ComponentPropsWithoutRef<typeof SelectPrimitive.Content> {}

export const SelectContent = React.forwardRef<
  React.ComponentRef<typeof SelectPrimitive.Content>,
  SelectContentProps
>(({ className, children, position = "popper", sideOffset = 6, ...props }, ref) => (
  <SelectPrimitive.Portal>
    <SelectPrimitive.Content
      ref={ref}
      position={position}
      sideOffset={sideOffset}
      className={cn(
        "relative z-[var(--platform-z-popover,70)] max-h-80 min-w-[8rem] overflow-hidden rounded-xl border border-hairline bg-popover/95 backdrop-blur-xl text-popover-foreground shadow-soft",
        "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=top]:slide-in-from-bottom-2 duration-150",
        position === "popper" &&
          "data-[side=bottom]:translate-y-1 data-[side=left]:-translate-x-1 data-[side=right]:translate-x-1 data-[side=top]:-translate-y-1 w-[var(--radix-select-trigger-width)]",
        className,
      )}
      {...props}
    >
      <SelectScrollUpButton />
      <SelectPrimitive.Viewport
        className={cn(
          "p-1.5",
          position === "popper" && "h-[var(--radix-select-content-available-height)] w-full min-w-[var(--radix-select-trigger-width)]",
        )}
      >
        {children}
      </SelectPrimitive.Viewport>
      <SelectScrollDownButton />
    </SelectPrimitive.Content>
  </SelectPrimitive.Portal>
));
SelectContent.displayName = SelectPrimitive.Content.displayName;

export const SelectLabel = React.forwardRef<
  React.ComponentRef<typeof SelectPrimitive.Label>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Label>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.Label
    ref={ref}
    className={cn("px-3 py-1.5 text-[11px] font-semibold font-mono uppercase tracking-wider text-muted-foreground/70", className)}
    {...props}
  />
));
SelectLabel.displayName = SelectPrimitive.Label.displayName;

export const SelectItem = React.forwardRef<
  React.ComponentRef<typeof SelectPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Item> & {
    icon?: React.ReactNode;
  }
>(({ className, children, icon, ...props }, ref) => (
  <SelectPrimitive.Item
    ref={ref}
    className={cn(
      "relative flex w-full cursor-pointer select-none items-center justify-between rounded-lg py-2 px-3 text-xs sm:text-sm text-foreground outline-none transition-fast",
      "hover:bg-primary/10 hover:text-foreground data-[highlighted]:bg-primary/10 data-[highlighted]:text-foreground",
      "data-[disabled]:pointer-events-none data-[disabled]:opacity-40",
      className,
    )}
    {...props}
  >
    <div className="flex items-center gap-2.5 min-w-0 flex-1 truncate">
      {icon && <span className="shrink-0 text-muted-foreground">{icon}</span>}
      <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
    </div>
    <SelectPrimitive.ItemIndicator className="ml-2 inline-flex items-center shrink-0">
      <Check className="size-3.5 text-primary-ink" />
    </SelectPrimitive.ItemIndicator>
  </SelectPrimitive.Item>
));
SelectItem.displayName = SelectPrimitive.Item.displayName;

export const SelectSeparator = React.forwardRef<
  React.ComponentRef<typeof SelectPrimitive.Separator>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Separator>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.Separator
    ref={ref}
    className={cn("-mx-1 my-1 h-px bg-hairline", className)}
    {...props}
  />
));
SelectSeparator.displayName = SelectPrimitive.Separator.displayName;

/* ========================================================================== */
/* CustomSelect (High-level wrapper para uso conveniente e rápido)             */
/* ========================================================================== */

export interface CustomSelectOption {
  value: string;
  label: string;
  description?: string;
  icon?: React.ReactNode;
  disabled?: boolean;
}

export interface CustomSelectProps {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  options: CustomSelectOption[];
  placeholder?: string;
  variant?: "default" | "card" | "ghost";
  size?: "sm" | "md" | "lg";
  disabled?: boolean;
  name?: string;
  required?: boolean;
  className?: string;
  triggerClassName?: string;
  id?: string;
  "aria-label"?: string;
  icon?: React.ReactNode;
  invalid?: boolean;
}

export function CustomSelect({
  value,
  defaultValue,
  onValueChange,
  options,
  placeholder = "Selecione...",
  variant = "default",
  size = "md",
  disabled = false,
  name,
  required = false,
  className,
  triggerClassName,
  id,
  "aria-label": ariaLabel,
  icon,
  invalid = false,
}: CustomSelectProps) {
  return (
    <Select
      value={value}
      defaultValue={defaultValue}
      onValueChange={onValueChange}
      disabled={disabled}
      name={name}
      required={required}
    >
      <SelectTrigger
        id={id}
        aria-label={ariaLabel}
        variant={variant}
        size={size}
        invalid={invalid}
        icon={icon}
        className={cn(triggerClassName, className)}
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem
            key={option.value}
            value={option.value}
            disabled={option.disabled}
            icon={option.icon}
          >
            <div className="flex flex-col text-left">
              <span className="font-medium text-foreground">{option.label}</span>
              {option.description && (
                <span className="text-[11px] text-muted-foreground leading-tight">
                  {option.description}
                </span>
              )}
            </div>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
