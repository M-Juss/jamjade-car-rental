"use client";

import type { ComponentProps, ReactNode } from "react";
import { MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type ManagementPageAction = {
  label: string;
  icon?: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  variant?: ComponentProps<typeof Button>["variant"];
  size?: ComponentProps<typeof Button>["size"];
  className?: string;
};

export function ManagementPageActions({ actions, label }: {
  actions: ManagementPageAction[];
  label: string;
}) {
  if (actions.length === 0) return null;

  return <div className="flex items-center gap-2">
    <div className="hidden items-center gap-2 sm:flex">
      {actions.map(action => <Button key={action.label} type="button" variant={action.variant} size={action.size} className={action.className} onClick={action.onClick} disabled={action.disabled}>
        {action.icon}{action.label}
      </Button>)}
    </div>
    <div className="sm:hidden">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="ghost" size="icon-xs" aria-label={label}
            className="relative size-4 px-0 py-0 before:absolute before:bottom-0 before:right-0 before:size-11 before:content-['']">
            <MoreHorizontal className="size-4" aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56 rounded-xl border-border bg-popover p-1 shadow-dialog">
          {actions.map(action => <DropdownMenuItem key={action.label} onSelect={action.onClick} disabled={action.disabled} className="min-h-11 cursor-pointer rounded-lg px-3 py-2 text-sm text-muted-foreground">
            {action.icon}{action.label}
          </DropdownMenuItem>)}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  </div>;
}
