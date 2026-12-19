import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type ClearFiltersButtonProps = {
  visible: boolean;
  onClear: () => void;
  className?: string;
};

// Shared reset for table toolbars: last item in the filter row, shown only while a filter is active.
export function ClearFiltersButton({ visible, onClear, className }: ClearFiltersButtonProps) {
  if (!visible) return null;

  return (
    <Button
      type="button"
      variant="ghost"
      onClick={onClear}
      aria-label="Clear search and filters"
      className={cn("h-11 shrink-0 text-sm text-muted-foreground", className)}
    >
      <X size={14} aria-hidden="true" />
      Clear
    </Button>
  );
}
