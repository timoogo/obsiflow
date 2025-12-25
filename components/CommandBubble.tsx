"use client";

import { useCallback } from "react";

import { Kbd } from "@/components/ui/kbd";
import { cn } from "@/lib/utils";
import { useCommandCenterStore } from "@/store/command-center.store";
import { Command } from "lucide-react";

type CommandBubbleProps = {
  className?: string;
};

function CommandBubble({ className }: CommandBubbleProps) {
  const open = useCommandCenterStore((state) => state.open);

  const handleClick = useCallback(() => {
    open();
  }, [open]);
  return (
    <div className={cn("fixed bottom-4 right-4 z-50 pointer-events-none", className)}>
      <button
        type="button"
        onClick={handleClick}
        aria-label="Ouvrir le Command Center"
        className={cn(
          "pointer-events-auto flex items-center gap-2 rounded-full border border-border/60 bg-background/90 px-3 py-2 text-xs shadow-lg backdrop-blur supports-[backdrop-filter]:backdrop-blur-md transition-colors hover:bg-background"
        )}
      >
        <span className="flex h-8 w-8 items-center justify-center rounded-full border border-border/70 bg-muted/70 text-foreground">
          <Command className="h-4 w-4" />
        </span>
        <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
          <Kbd>⌘K</Kbd>
          <span>/</span>
          <Kbd>Ctrl+K</Kbd>
        </span>
      </button>
    </div>
  );
}

export { CommandBubble };
