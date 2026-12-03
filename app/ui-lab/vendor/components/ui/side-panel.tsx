import * as DialogPrimitive from "@radix-ui/react-dialog";
import { cva, type VariantProps } from "class-variance-authority";
import { X } from "lucide-react";
import * as React from "react";

import { cn } from "../../lib/utils";

export const SidePanel = DialogPrimitive.Root;
export const SidePanelTrigger = DialogPrimitive.Trigger;
export const SidePanelPortal = DialogPrimitive.Portal;
export const SidePanelClose = DialogPrimitive.Close;

export const sidePanelVariants = cva(
  "fixed inset-y-0 z-50 flex h-dvh w-full flex-col bg-surface-elevated/90 backdrop-blur-xl text-foreground shadow-2xl transition-state duration-150 ease-[var(--motion-ease-premium)] will-change-[transform,opacity] transform-gpu focus:outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0 duration-150 ease-[var(--motion-ease-premium)] shadow-[inset_1px_0_0_0_rgba(255,255,255,0.06)]",
  {
    variants: {
      side: {
        right:
          "right-0 w-full max-w-none rounded-none border-l border-white/8 sm:max-w-lg sm:rounded-l-2xl data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right data-[state=closed]:translate-x-full data-[state=open]:translate-x-0",
        left:
          "left-0 w-full max-w-none rounded-none border-r border-white/8 sm:max-w-xs sm:rounded-r-2xl data-[state=closed]:slide-out-to-left data-[state=open]:slide-in-from-left data-[state=closed]:-translate-x-full data-[state=open]:translate-x-0",
      },
    },
    defaultVariants: {
      side: "right",
    },
  },
);

export const SidePanelOverlay = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      "fixed inset-0 z-50 bg-background/80 backdrop-blur-sm transition-opacity duration-150 ease-[var(--motion-ease-premium)] will-change-[opacity] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 duration-150 ease-[var(--motion-ease-premium)] supports-[not(backdrop-filter:blur(1px))]:bg-background/95 supports-[backdrop-filter:blur(1px)]:bg-background/70",
      className,
    )}
    {...props}
  />
));
SidePanelOverlay.displayName = "SidePanelOverlay";


export interface SidePanelContentProps
  extends React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content>,
    VariantProps<typeof sidePanelVariants> {
  /** If true, hides the default absolute close button in the corner */
  hideCloseButton?: boolean;
}

export const SidePanelContent = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Content>,
  SidePanelContentProps
>(({ className, children, side = "right", hideCloseButton = false, ...props }, ref) => (
  <SidePanelPortal>
    <SidePanelOverlay />
    <DialogPrimitive.Content
      ref={ref}
      className={cn(sidePanelVariants({ side }), "z-[51]", className)}
      {...props}
    >
      {children}
      {!hideCloseButton && (
        <DialogPrimitive.Close
          className="absolute right-4 top-4 z-20 rounded-full p-2 text-muted-foreground transition-fast hover:bg-white/10 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label="Fechar painel"
        >
          <X className="size-4" />
          <span className="sr-only">Fechar</span>
        </DialogPrimitive.Close>
      )}
    </DialogPrimitive.Content>
  </SidePanelPortal>
));
SidePanelContent.displayName = "SidePanelContent";

export const SidePanelHeader = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn(
      "sticky top-0 z-10 flex shrink-0 items-center justify-between border-b border-hairline bg-surface-elevated/95 backdrop-blur-sm px-6 py-4.5 text-left",
      className,
    )}
    {...props}
  />
);
SidePanelHeader.displayName = "SidePanelHeader";

export const SidePanelBody = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn(
      "flex-1 overflow-y-auto px-6 py-5 overscroll-contain",
      className,
    )}
    {...props}
  />
);
SidePanelBody.displayName = "SidePanelBody";

export const SidePanelFooter = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn(
      "sticky bottom-0 z-10 flex shrink-0 items-center justify-end gap-3 border-t border-hairline bg-surface-elevated/95 backdrop-blur-sm px-6 py-4",
      className,
    )}
    {...props}
  />
);
SidePanelFooter.displayName = "SidePanelFooter";

export const SidePanelTitle = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn(
      "font-display text-lg font-semibold leading-tight tracking-tight text-foreground",
      className,
    )}
    {...props}
  />
));
SidePanelTitle.displayName = "SidePanelTitle";

export const SidePanelDescription = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn("text-xs text-muted-foreground mt-1 leading-normal", className)}
    {...props}
  />
));
SidePanelDescription.displayName = "SidePanelDescription";

// Convenient Aliases (Sheet convention)
export const Sheet = SidePanel;
export const SheetTrigger = SidePanelTrigger;
export const SheetClose = SidePanelClose;
export const SheetContent = SidePanelContent;
export const SheetHeader = SidePanelHeader;
export const SheetBody = SidePanelBody;
export const SheetFooter = SidePanelFooter;
export const SheetTitle = SidePanelTitle;
export const SheetDescription = SidePanelDescription;
