import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

type ManagementPageHeadingProps = {
  title: string;
  description?: string;
  className?: string;
  actions?: ReactNode;
  size?: "default" | "compact";
};

export function ManagementPageHeading({ title, description, className, actions, size = "default" }: ManagementPageHeadingProps) {
  return (
    <div className={cn("min-w-0", className)}>
      <div className="relative flex min-w-0 items-start justify-between gap-3">
        <h1 className={cn("min-w-0 font-semibold tracking-tight text-foreground", actions && "max-sm:pr-12", size === "compact" ? "text-lg" : "text-2xl")}>{title}</h1>
        {actions ? <div className="absolute right-0 top-0 sm:static sm:shrink-0">{actions}</div> : null}
      </div>
      {description ? <p className={cn("mt-1 text-justify leading-relaxed text-muted-foreground", size === "compact" ? "text-xs" : "text-sm")}>{description}</p> : null}
    </div>
  );
}
