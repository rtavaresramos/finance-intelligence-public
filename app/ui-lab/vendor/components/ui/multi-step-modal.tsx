import { AlertCircle, ChevronLeft, X } from "lucide-react";
import * as React from "react";

import { cn } from "../../lib/utils";
import { Button } from "./button";
import {
  Modal,
  ModalBody,
  ModalContent,
  ModalDescription,
  ModalTitle,
} from "./modal";

export {
  MultiStepOptionList,
  MultiStepSummary,
  type MultiStepOption,
  type MultiStepSummaryItem,
} from "./multi-step-parts";

export interface MultiStepModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  /** 1-based current step index */
  step?: number;
  /** Total steps; renders a subtle progress bar when > 1 */
  totalSteps?: number;
  /** Shows the top-left Back (<) button when defined */
  onBack?: () => void;
  backLabel?: string;
  /** Full-width primary CTA label; omit to render a modal without a bottom CTA */
  primaryLabel?: string;
  onPrimary?: () => void;
  primaryType?: "button" | "submit";
  primaryDisabled?: boolean;
  primaryTone?: "default" | "danger" | "warning";
  /** Explicit Cancel button shown alongside primary CTA (reserved for destructive confirmations) */
  cancelLabel?: string;
  busy?: boolean;
  /** When true, closing via ×, Esc, or outside click prompts inline discard confirmation */
  dirty?: boolean;
  error?: string;
  /** Key identifying the active step to trigger focus management & subtle entry transition */
  stepKey?: string | number;
  onFormSubmit?: (event: React.FormEvent<HTMLFormElement>) => void;
  onCloseAutoFocus?: (event: Event) => void;
  children: React.ReactNode;
  className?: string;
}

export function MultiStepModal({
  open,
  onOpenChange,
  title,
  description,
  step = 1,
  totalSteps = 1,
  onBack,
  backLabel = "Voltar",
  primaryLabel,
  onPrimary,
  primaryType = "button",
  primaryDisabled = false,
  primaryTone = "default",
  cancelLabel,
  busy = false,
  dirty = false,
  error,
  stepKey,
  onFormSubmit,
  onCloseAutoFocus,
  children,
  className,
}: MultiStepModalProps) {
  const [confirmingDiscard, setConfirmingDiscard] = React.useState(false);
  const stepContainerRef = React.useRef<HTMLDivElement>(null);
  const previousStepKey = React.useRef<string | number | undefined>(stepKey ?? step);

  React.useEffect(() => {
    if (!open) setConfirmingDiscard(false);
  }, [open]);

  React.useEffect(() => {
    const activeKey = stepKey ?? step;
    if (previousStepKey.current === activeKey) return;
    previousStepKey.current = activeKey;
    setConfirmingDiscard(false);
    const frame = requestAnimationFrame(() => {
      const container = stepContainerRef.current;
      if (!container) return;
      const focusable = container.querySelector<HTMLElement>(
        'input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [role="combobox"]:not([aria-disabled="true"]), button:not([disabled])',
      );
      if (focusable) focusable.focus();
      else container.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [stepKey, step]);

  function requestClose() {
    if (busy) return;
    if (dirty && !confirmingDiscard) {
      setConfirmingDiscard(true);
      return;
    }
    setConfirmingDiscard(false);
    onOpenChange(false);
  }

  const clampedSteps = Math.max(1, totalSteps);
  const clampedStep = Math.min(clampedSteps, Math.max(1, step));
  const progress = (clampedStep / clampedSteps) * 100;

  const primaryClassName = cn(
    cancelLabel ? "flex-1" : "w-full",
    primaryTone === "danger" &&
      "bg-destructive text-destructive-foreground hover:bg-destructive/90 border-transparent",
    primaryTone === "warning" &&
      "bg-[var(--platform-color-warning,var(--primary))] text-background hover:opacity-90 border-transparent",
  );

  const innerContent = (
    <>
      <ModalBody className="px-6 py-5 max-sm:px-5 max-sm:py-4">
        <div
          key={stepKey ?? step}
          ref={stepContainerRef}
          tabIndex={-1}
          className="flex flex-col gap-4 outline-none motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-150"
        >
          {description ? (
            <ModalDescription className="text-sm text-muted-foreground leading-relaxed">
              {description}
            </ModalDescription>
          ) : (
            <ModalDescription className="sr-only">{title}</ModalDescription>
          )}
          {children}
        </div>
      </ModalBody>

      {(error || confirmingDiscard || primaryLabel) && (
        <div className="flex shrink-0 flex-col gap-3 border-t border-hairline/70 px-6 py-4 max-sm:px-5 max-sm:pt-3 max-sm:pb-[max(1rem,env(safe-area-inset-bottom))]">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/12 px-3.5 py-2.5 text-xs font-medium leading-snug text-destructive"
            >
              <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {confirmingDiscard ? (
            <div
              role="region"
              aria-label="Confirmar descarte"
              className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <span className="text-sm font-medium text-foreground">
                Descartar alterações?
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setConfirmingDiscard(false)}
                >
                  Continuar editando
                </Button>
                <Button
                  type="button"
                  variant="default"
                  size="sm"
                  className="rounded-[var(--radius-inner,0.75rem)] bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  onClick={() => {
                    setConfirmingDiscard(false);
                    onOpenChange(false);
                  }}
                >
                  Descartar
                </Button>
              </div>
            </div>
          ) : (
            primaryLabel && (
              <div className={cn("flex items-center gap-2.5", cancelLabel && "flex-col-reverse sm:flex-row")}>
                {cancelLabel && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    className="w-full sm:w-auto sm:min-w-28"
                    onClick={requestClose}
                  >
                    {cancelLabel}
                  </Button>
                )}
                <Button
                  type={primaryType}
                  variant={primaryTone === "default" ? "modal-primary" : "default"}
                  disabled={busy || primaryDisabled}
                  optimisticStatus={busy ? "pending" : "idle"}
                  onClick={primaryType === "button" ? onPrimary : undefined}
                  data-action-tone={primaryTone !== "default" ? primaryTone : undefined}
                  className={cn(primaryClassName, primaryTone !== "default" && "rounded-[var(--radius-inner,0.75rem)]")}
                >
                  {primaryLabel}
                </Button>
              </div>
            )
          )}
        </div>
      )}
    </>
  );

  return (
    <Modal
      open={open}
      onOpenChange={(next) => {
        if (!next) requestClose();
        else onOpenChange(true);
      }}
    >
      <ModalContent
        hideCloseButton
        className={cn(
          "gap-0 p-0 max-h-[min(640px,88dvh)] max-sm:p-0 max-sm:pb-0 max-sm:max-h-[90dvh]",
          className,
        )}
        onCloseAutoFocus={onCloseAutoFocus}
        onEscapeKeyDown={(event) => {
          if (busy || (dirty && !confirmingDiscard)) {
            event.preventDefault();
            requestClose();
          }
        }}
        onInteractOutside={(event) => {
          if (busy || (dirty && !confirmingDiscard)) {
            event.preventDefault();
            requestClose();
          }
        }}
      >
        <div className="flex shrink-0 items-center gap-2.5 border-b border-hairline/70 px-5 py-4 max-sm:pt-3">
          {onBack && (
            <button
              type="button"
              disabled={busy}
              aria-label={backLabel}
              onClick={() => {
                setConfirmingDiscard(false);
                onBack();
              }}
              className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-hairline bg-secondary/50 text-muted-foreground transition-fast hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40"
            >
              <ChevronLeft className="size-4" aria-hidden="true" />
            </button>
          )}
          <ModalTitle className="min-w-0 flex-1 truncate font-display text-base sm:text-lg font-semibold leading-snug">
            {title}
          </ModalTitle>
          <button
            type="button"
            disabled={busy}
            aria-label="Fechar"
            onClick={requestClose}
            className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-fast hover:bg-white/10 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        {clampedSteps > 1 && (
          <div
            role="progressbar"
            aria-valuemin={1}
            aria-valuemax={clampedSteps}
            aria-valuenow={clampedStep}
            aria-label={`Etapa ${clampedStep} de ${clampedSteps}`}
            className="h-[2.5px] w-full shrink-0 bg-hairline/60 overflow-hidden"
          >
            <div
              className="h-full bg-primary transition-[width] duration-200 ease-out motion-reduce:transition-none"
              style={{ width: `${progress}%` }}
            />
          </div>
        )}

        {onFormSubmit ? (
          <form
            className="flex min-h-0 flex-1 flex-col overflow-hidden"
            onSubmit={onFormSubmit}
          >
            {innerContent}
          </form>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            {innerContent}
          </div>
        )}
      </ModalContent>
    </Modal>
  );
}
