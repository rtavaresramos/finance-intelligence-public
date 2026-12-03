import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import * as React from "react";

import { cn } from "../../lib/utils";

export const Modal = DialogPrimitive.Root;
export const ModalTrigger = DialogPrimitive.Trigger;
export const ModalPortal = DialogPrimitive.Portal;
export const ModalClose = DialogPrimitive.Close;

export const ModalOverlay = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      "fixed inset-0 z-[var(--platform-z-modal,90)] bg-background/80 backdrop-blur-sm transition-opacity duration-150 ease-[var(--motion-ease-premium)] will-change-[opacity] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 supports-[not(backdrop-filter:blur(1px))]:bg-background/95",
      className,
    )}
    {...props}
  />
));
ModalOverlay.displayName = DialogPrimitive.Overlay.displayName;

export interface ModalContentProps
  extends React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> {
  /** If true, forces BottomSheet appearance on all viewports */
  bottomSheet?: boolean;
  /** Surface variant. "default" adds subtle glass; "glass-glow" reproduces the luminous cyan aura halo from Finance Assistant / Cookies modal */
  variant?: "default" | "glass" | "glass-glow";
  /** Omit the default top-right close button when composing a custom header */
  hideCloseButton?: boolean;
}

export const ModalContent = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Content>,
  ModalContentProps
>(({ className, children, bottomSheet = false, variant = "default", hideCloseButton = false, ...props }, ref) => (
  <ModalPortal>
    <ModalOverlay />
    <DialogPrimitive.Content
      ref={ref}
      className={cn(
        // Base container styles with bounded viewport height and isolated inner scrolling
        "fixed z-[var(--platform-z-modal,90)] flex flex-col gap-4 overflow-hidden text-foreground shadow-soft will-change-[transform,opacity] transform-gpu focus:outline-none",
        variant === "glass-glow"
          ? "glass-glow border border-primary/30"
          : variant === "glass"
            ? "glass-shell"
            : "border border-hairline bg-popover/90 backdrop-blur-xl shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08),0_24px_50px_rgba(0,0,0,0.65)]",
        // Desktop default: centered floating modal; mobile: BottomSheet with safe area
        !bottomSheet &&
          "left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[calc(100vw-2rem)] max-w-lg max-h-[min(680px,calc(100dvh-2rem))] rounded-2xl p-6 transition-state duration-150 ease-[var(--motion-ease-premium)] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 max-sm:inset-x-0 max-sm:bottom-0 max-sm:left-0 max-sm:top-auto max-sm:translate-x-0 max-sm:translate-y-0 max-sm:w-full max-sm:max-w-full max-sm:max-h-[90dvh] max-sm:rounded-t-2xl max-sm:rounded-b-none max-sm:border-b-0 max-sm:p-5 max-sm:pb-[max(1.25rem,env(safe-area-inset-bottom))]",
        // BottomSheet forced mode
        bottomSheet &&
          "inset-x-0 bottom-0 max-w-full max-h-[90dvh] rounded-t-2xl rounded-b-none border-b-0 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] transition-state duration-150 ease-[var(--motion-ease-premium)] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom",
        className,
      )}
      {...props}
    >
      {/* Mobile drag handle for BottomSheet affordance */}
      <div className="mx-auto -mt-1 h-1.5 w-12 shrink-0 rounded-full bg-muted/60 sm:hidden" />
      {children}
      {!hideCloseButton && (
        <DialogPrimitive.Close className="absolute right-4 top-4 z-10 rounded-full p-1.5 text-muted-foreground transition-fast hover:bg-white/10 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <X className="size-4" />
          <span className="sr-only">Fechar</span>
        </DialogPrimitive.Close>
      )}
    </DialogPrimitive.Content>
  </ModalPortal>
));
ModalContent.displayName = DialogPrimitive.Content.displayName;

export const ModalHeader = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn("flex shrink-0 flex-col gap-1.5 pr-8 text-left", className)}
    {...props}
  />
);
ModalHeader.displayName = "ModalHeader";

export const ModalBody = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain", className)}
    {...props}
  />
));
ModalBody.displayName = "ModalBody";

export const ModalFooter = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn(
      "flex shrink-0 flex-col-reverse sm:flex-row sm:justify-end sm:gap-2.5 pt-2",
      className,
    )}
    {...props}
  />
);
ModalFooter.displayName = "ModalFooter";

export const ModalTitle = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn("font-display text-lg sm:text-xl font-semibold leading-none tracking-tight", className)}
    {...props}
  />
));
ModalTitle.displayName = DialogPrimitive.Title.displayName;

export const ModalDescription = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn("text-sm text-muted-foreground leading-relaxed", className)}
    {...props}
  />
));
ModalDescription.displayName = DialogPrimitive.Description.displayName;

/**
 * Specialized BottomSheet export that forces mobile-drawer style bottom positioning.
 */
export const BottomSheet = Modal;
export const BottomSheetTrigger = ModalTrigger;
export const BottomSheetClose = ModalClose;
export const BottomSheetContent = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Content>,
  Omit<ModalContentProps, "bottomSheet">
>((props, ref) => <ModalContent ref={ref} bottomSheet {...props} />);
BottomSheetContent.displayName = "BottomSheetContent";
