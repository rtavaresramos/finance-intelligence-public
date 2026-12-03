import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";

import { cn } from "../../lib/utils";

export type TableDensity = "compact" | "default" | "comfortable";

interface TableContextValue {
  density: TableDensity;
  stickyHeader?: boolean;
  stickyFirstColumn?: boolean;
}

const TableContext = React.createContext<TableContextValue>({
  density: "default",
  stickyHeader: true,
  stickyFirstColumn: false,
});

export const useTableContext = () => React.useContext(TableContext);

export interface TableProps
  extends React.HTMLAttributes<HTMLTableElement> {
  density?: TableDensity;
  stickyHeader?: boolean;
  stickyFirstColumn?: boolean;
  containerClassName?: string;
}

export const Table = React.forwardRef<HTMLTableElement, TableProps>(
  (
    {
      className,
      containerClassName,
      density = "default",
      stickyHeader = true,
      stickyFirstColumn = false,
      children,
      ...props
    },
    ref,
  ) => {
    return (
      <TableContext.Provider value={{ density, stickyHeader, stickyFirstColumn }}>
        <div
          className={cn(
            "@container/table relative w-full overflow-auto rounded-2xl border border-hairline bg-card/60",
            containerClassName,
          )}
        >
          <table
            ref={ref}
            className={cn("w-full caption-bottom text-sm text-foreground", className)}
            {...props}
          >
            {children}
          </table>
        </div>
      </TableContext.Provider>
    );
  },
);
Table.displayName = "Table";

export const TableHeader = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => {
  const { stickyHeader } = useTableContext();
  return (
    <thead
      ref={ref}
      className={cn(
        "border-b border-hairline-elevated bg-card/95 backdrop-blur-sm",
        stickyHeader && "sticky top-0 z-20 shadow-sm",
        className,
      )}
      {...props}
    />
  );
});
TableHeader.displayName = "TableHeader";

export const TableBody = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  <tbody
    ref={ref}
    className={cn("[&_tr:last-child]:border-0 divide-y divide-hairline", className)}
    {...props}
  />
));
TableBody.displayName = "TableBody";

export const TableFooter = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  <tfoot
    ref={ref}
    className={cn("border-t border-hairline bg-muted/40 font-medium", className)}
    {...props}
  />
));
TableFooter.displayName = "TableFooter";

const rowVariants = cva(
  "border-b border-hairline transition-colors duration-[80ms] ease-out hover:bg-white/[0.04] data-[state=selected]:bg-muted/50",

  {
    variants: {
      density: {
        compact: "h-10", // 40px
        default: "h-12", // 48px
        comfortable: "h-14", // 56px
      },
    },
    defaultVariants: {
      density: "default",
    },
  },
);

export interface TableRowProps
  extends React.HTMLAttributes<HTMLTableRowElement>,
    VariantProps<typeof rowVariants> {}

export const TableRow = React.forwardRef<HTMLTableRowElement, TableRowProps>(
  ({ className, density: propDensity, ...props }, ref) => {
    const { density: contextDensity } = useTableContext();
    const density = propDensity || contextDensity;

    return (
      <tr
        ref={ref}
        className={cn(rowVariants({ density }), className)}
        {...props}
      />
    );
  },
);
TableRow.displayName = "TableRow";

const cellPaddingMap: Record<TableDensity, string> = {
  compact: "px-3 py-2 text-xs",
  default: "px-4 py-3 text-sm",
  comfortable: "px-5 py-4 text-base",
};

export interface TableHeadProps
  extends React.ThHTMLAttributes<HTMLTableCellElement> {
  numeric?: boolean;
  sticky?: boolean;
}

export const TableHead = React.forwardRef<HTMLTableCellElement, TableHeadProps>(
  ({ className, numeric = false, sticky = false, children, ...props }, ref) => {
    const { density, stickyFirstColumn } = useTableContext();
    const isSticky = sticky || stickyFirstColumn;

    return (
      <th
        ref={ref}
        className={cn(
          "font-display font-medium text-muted-foreground select-none",
          cellPaddingMap[density],
          numeric ? "text-right tabular-nums" : "text-left",
          isSticky && "sticky left-0 z-10 bg-card/95 backdrop-blur-sm border-r border-hairline",
          className,
        )}
        {...props}
      >
        {children ?? "-"}
      </th>
    );
  },
);
TableHead.displayName = "TableHead";

export interface TableCellProps
  extends React.TdHTMLAttributes<HTMLTableCellElement> {
  numeric?: boolean;
  sticky?: boolean;
  fallback?: React.ReactNode;
}

export const TableCell = React.forwardRef<HTMLTableCellElement, TableCellProps>(
  (
    {
      className,
      numeric = false,
      sticky = false,
      fallback = "-",
      children,
      ...props
    },
    ref,
  ) => {
    const { density, stickyFirstColumn } = useTableContext();
    const isSticky = sticky || stickyFirstColumn;

    const isEmpty =
      children === null ||
      children === undefined ||
      children === "" ||
      (typeof children === "string" && children.trim() === "");

    return (
      <td
        ref={ref}
        className={cn(
          "align-middle",
          cellPaddingMap[density],
          numeric ? "text-right tabular-nums font-mono" : "text-left",
          isSticky && "sticky left-0 z-10 bg-card/90 backdrop-blur-sm border-r border-hairline",
          className,
        )}
        {...props}
      >
        {isEmpty ? fallback : children}
      </td>
    );
  },
);
TableCell.displayName = "TableCell";

export const TableCellNumeric = React.forwardRef<HTMLTableCellElement, TableCellProps>(
  (props, ref) => <TableCell ref={ref} numeric {...props} />,
);
TableCellNumeric.displayName = "TableCellNumeric";

export const TableCaption = React.forwardRef<
  HTMLTableCaptionElement,
  React.HTMLAttributes<HTMLTableCaptionElement>
>(({ className, ...props }, ref) => (
  <caption
    ref={ref}
    className={cn("mt-4 text-xs text-muted-foreground", className)}
    {...props}
  />
));
TableCaption.displayName = "TableCaption";

/**
 * Mobile-responsive card view for container < 700px.
 * Formats row data as a 2-line stacked card:
 * - Line 1: Primary identifier (left) + Tabular metric (right)
 * - Line 2: Contextual metadata / tags
 * - Optional detail action trigger (e.g. bottom sheet modal)
 */
export interface TableMobileCardProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, "title"> {
  title: React.ReactNode;
  value?: React.ReactNode;
  subtitle?: React.ReactNode;
  metadata?: React.ReactNode;
  onDetailClick?: () => void;
}

export const TableMobileCard = React.forwardRef<HTMLDivElement, TableMobileCardProps>(
  ({ className, title, value, subtitle, metadata, onDetailClick, ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={cn(
          "flex flex-col gap-2 rounded-xl border border-hairline bg-card p-3.5 transition-fast hover:bg-surface/80",
          onDetailClick && "cursor-pointer active:scale-[0.99]",
          className,
        )}
        onClick={onDetailClick}
        {...props}
      >
        <div className="flex items-baseline justify-between gap-3">
          <div className="font-medium text-sm text-foreground truncate">
            {title || "-"}
          </div>
          {value !== undefined && (
            <div className="font-display font-semibold text-sm tabular-nums text-primary-ink shrink-0">
              {value}
            </div>
          )}
        </div>
        {(subtitle || metadata) && (
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            {subtitle && <div className="truncate">{subtitle}</div>}
            {metadata && <div className="shrink-0">{metadata}</div>}
          </div>
        )}
      </div>
    );
  },
);
TableMobileCard.displayName = "TableMobileCard";
