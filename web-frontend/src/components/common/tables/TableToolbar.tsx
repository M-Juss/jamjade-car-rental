import { Children, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import styles from "./TableToolbar.module.css";

type TableToolbarProps = {
  search: ReactNode;
  children?: ReactNode;
  className?: string;
  filtersClassName?: string;
};

export function TableToolbar({ search, children, className, filtersClassName }: TableToolbarProps) {
  return <div className={cn("flex min-w-0 flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center", className)}>
    <div className="min-w-0 w-full sm:contents">{search}</div>
    {Children.toArray(children).length > 0 ? (
      <div className={cn(
        "flex min-w-0 w-full max-w-full items-stretch gap-2 sm:contents",
        styles.filters,
        filtersClassName,
      )}>{children}</div>
    ) : null}
  </div>;
}
