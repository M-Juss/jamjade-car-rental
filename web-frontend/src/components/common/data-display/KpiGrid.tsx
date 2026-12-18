import { Children, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export function KpiGrid({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const cards = Children.toArray(children);
  const count = cards.length;
  const threeAcross = count === 3 || count === 5;

  return (
    <div
      className={cn(
        "grid min-w-0 auto-rows-fr gap-3 [&>*]:min-w-0",
        count === 1
          ? "grid-cols-1"
          : count === 3
            ? "grid-cols-3"
            : count === 5
              ? "grid-cols-6 max-xl:[&>:nth-child(-n+3)]:col-span-2 max-xl:[&>:nth-child(n+4)]:col-span-3"
              : "grid-cols-2",
        count === 1
          ? "xl:grid-cols-1"
          : count === 2
            ? "xl:grid-cols-2"
            : count === 3
              ? "xl:grid-cols-3"
              : count === 5
                ? "xl:grid-cols-5"
                : "xl:grid-cols-4",
        threeAcross &&
          "max-sm:[&_[data-slot=card-content]]:flex-col-reverse max-sm:[&_[data-slot=card-content]]:gap-2 max-sm:[&_[data-slot=card-content]]:p-3",
        className,
      )}
    >
      {cards}
    </div>
  );
}
