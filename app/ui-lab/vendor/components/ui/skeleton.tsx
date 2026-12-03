import * as React from "react";

import { cn } from "../../lib/utils";

export interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {}

export const Skeleton = ({ className, ...props }: SkeletonProps) => {
  return (
    <div
      className={cn(
        "rounded-md bg-gradient-to-r from-secondary/40 via-secondary/80 to-secondary/40 animate-shimmer bg-[length:200%_100%] select-none",
        className,
      )}
      {...props}
    />
  );
};
Skeleton.displayName = "Skeleton";

export interface SkeletonTextProps extends SkeletonProps {
  lines?: number;
  gap?: string;
  lastLineWidth?: string;
}

export const SkeletonText = ({
  className,
  lines = 3,
  gap = "gap-2",
  lastLineWidth = "w-3/5",
  ...props
}: SkeletonTextProps) => {
  return (
    <div className={cn("flex flex-col", gap, className)} {...props}>
      {Array.from({ length: lines }).map((_, index) => (
        <Skeleton
          key={index}
          className={cn(
            "h-4 w-full rounded",
            index === lines - 1 && lastLineWidth,
          )}
        />
      ))}
    </div>
  );
};
SkeletonText.displayName = "SkeletonText";

export interface SkeletonCircleProps extends SkeletonProps {
  size?: "sm" | "md" | "lg" | "xl" | string;
}

const CIRCLE_SIZES: Record<string, string> = {
  sm: "size-6", // 24px
  md: "size-8", // 32px
  lg: "size-10", // 40px
  xl: "size-12", // 48px
};

export const SkeletonCircle = ({
  className,
  size = "md",
  ...props
}: SkeletonCircleProps) => {
  const sizeClass = CIRCLE_SIZES[size] || size;
  return (
    <Skeleton
      className={cn("rounded-full shrink-0", sizeClass, className)}
      {...props}
    />
  );
};
SkeletonCircle.displayName = "SkeletonCircle";

export interface SkeletonRectProps extends SkeletonProps {
  radius?: "none" | "sm" | "md" | "lg" | "xl";
}

const RECT_RADIUS: Record<string, string> = {
  none: "rounded-none",
  sm: "rounded-lg",
  md: "rounded-xl",
  lg: "rounded-2xl",
  xl: "rounded-[24px]",
};

export const SkeletonRect = ({
  className,
  radius = "lg",
  ...props
}: SkeletonRectProps) => {
  return (
    <Skeleton
      className={cn(RECT_RADIUS[radius] || "rounded-2xl", className)}
      {...props}
    />
  );
};
SkeletonRect.displayName = "SkeletonRect";

// Compound component pattern attachment
export const SkeletonCompound = Object.assign(Skeleton, {
  Text: SkeletonText,
  Circle: SkeletonCircle,
  Rect: SkeletonRect,
});
