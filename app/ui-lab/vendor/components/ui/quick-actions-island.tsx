import { Moon, Sun } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "../../lib/utils";
import { IconButton } from "./icon-button";

export interface QuickActionsTheme {
  theme: "light" | "dark";
  onThemeChange: (theme: "light" | "dark") => void;
  themeLabel: string;
  themeDisabled?: boolean;
}

export interface QuickActionsIslandProps extends QuickActionsTheme {
  label: string;
  children?: ReactNode;
  primaryAction?: ReactNode;
  placement?: "viewport" | "container";
  className?: string;
}

const shoulders = [
  ["upper", "0 0 60 44", "M60 0 C60 15 46 24 30 22 C14 20 0 29 0 44", "L60 44 Z"],
  ["lower", "0 0 60 44", "M0 0 C0 15 14 24 30 22 C46 20 60 29 60 44", "L60 0 Z"],
  ["left", "0 0 32 60", "M0 60 C18 60 12 0 32 0", "L32 60 Z"],
  ["right", "0 0 32 60", "M0 0 C20 0 14 60 32 60", "L0 60 Z"],
] as const;

export function QuickActionsIsland({
  label,
  theme,
  onThemeChange,
  themeLabel,
  themeDisabled,
  children,
  primaryAction,
  placement = "viewport",
  className,
}: QuickActionsIslandProps) {
  const isLight = theme === "light";
  const ThemeIcon = isLight ? Sun : Moon;

  return (
    <div
      role="group"
      aria-label={label}
      data-placement={placement}
      className={cn("ui-quick-actions-island", className)}
    >
      {shoulders.map(([side, viewBox, curve, close]) => (
        <svg key={side} data-side={side} viewBox={viewBox} aria-hidden="true">
          <path d={`${curve} ${close}`} fill="var(--island-fill)" />
          <path d={curve} fill="none" stroke="var(--island-border)" />
        </svg>
      ))}
      <div className="ui-quick-actions-controls">
        {children}
        <IconButton
          variant="ghost"
          size="lg"
          aria-label={themeLabel}
          aria-pressed={isLight}
          title={themeLabel}
          disabled={themeDisabled}
          onClick={() => onThemeChange(isLight ? "dark" : "light")}
        >
          <ThemeIcon aria-hidden="true" />
        </IconButton>
        {primaryAction}
      </div>
    </div>
  );
}
