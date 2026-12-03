import { Search, X } from "lucide-react";
import * as React from "react";

import { cn } from "../../lib/utils";

export interface SearchInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "size"> {
  onClear?: () => void;
  shortcut?: string;
  size?: "sm" | "default" | "lg";
  containerClassName?: string;
  inputClassName?: string;
}

export const SearchInput = React.forwardRef<HTMLInputElement, SearchInputProps>(
  (
    {
      className,
      containerClassName,
      inputClassName,
      value,
      onChange,
      onClear,
      placeholder = "Buscar conteúdo...",
      shortcut,
      disabled,
      size = "default",
      ...props
    },
    ref,
  ) => {
    const hasValue = Boolean(value && String(value).length > 0);

    const sizeClasses = {
      sm: "h-9 pl-8 pr-7 text-xs rounded-xl",
      default: "h-10 pl-9 pr-8 text-xs sm:text-sm rounded-xl",
      lg: "h-11 pl-10 pr-9 text-sm rounded-xl",
    };

    const iconSizeClasses = {
      sm: "size-3.5 left-2.5",
      default: "size-4 left-3",
      lg: "size-4.5 left-3.5",
    };

    return (
      <div
        className={cn(
          "group relative flex items-center w-full",
          className,
          containerClassName,
        )}
      >
        <Search
          className={cn(
            "pointer-events-none absolute top-1/2 -translate-y-1/2 text-muted-foreground/80 group-focus-within:text-foreground transition-colors shrink-0",
            iconSizeClasses[size],
          )}
          aria-hidden="true"
        />
        <input
          ref={ref}
          type="search"
          value={value}
          onChange={onChange}
          disabled={disabled}
          placeholder={placeholder}
          className={cn(
            "w-full border border-hairline bg-card/75 text-foreground placeholder:text-muted-foreground/60",
            "backdrop-blur-md shadow-sm shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)]",
            "transition-all duration-[150ms] ease-[var(--motion-ease-premium,cubic-bezier(0.16,1,0.3,1))]",
            "outline-none",
            "hover:border-white/20 hover:bg-card/90",
            "focus:border-primary/50 focus:ring-2 focus:ring-ring/30 focus:ring-offset-2 focus:ring-offset-background",
            "disabled:cursor-not-allowed disabled:opacity-40",
            sizeClasses[size],
            hasValue ? "pr-8" : shortcut ? "pr-12" : "",
            inputClassName,
          )}
          {...props}
        />
        {hasValue && onClear && !disabled ? (
          <button
            type="button"
            onClick={onClear}
            aria-label="Limpar busca"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 flex size-5 items-center justify-center rounded-full bg-white/10 text-muted-foreground hover:bg-white/20 hover:text-foreground transition-fast active:scale-90"
          >
            <X className="size-3" />
          </button>
        ) : shortcut && !hasValue ? (
          <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 hidden sm:inline-flex items-center gap-0.5 rounded border border-hairline bg-secondary/80 px-1.5 py-0.5 font-mono text-[10px] font-medium leading-none text-muted-foreground select-none">
            {shortcut.startsWith("⌘") ? (
              <>
                <span className="text-[11px] leading-none">⌘</span>
                <span className="text-[10px] leading-none">{shortcut.slice(1)}</span>
              </>
            ) : (
              shortcut
            )}
          </kbd>
        ) : null}
      </div>
    );
  },
);

SearchInput.displayName = "SearchInput";
