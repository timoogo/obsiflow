"use client";

import { useCallback } from "react";
import { Command } from "lucide-react";

import { cn } from "@/lib/utils";
import { useCommandCenterStore } from "@/store/command-center.store";

type CommandBubbleProps = {
  className?: string;
};

function CommandBubble({ className }: CommandBubbleProps) {
  const open = useCommandCenterStore((state) => state.open);

  const handleClick = useCallback(() => {
    open();
  }, [open]);

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label="Ouvrir le Command Center"
      className={cn(
        "fixed bottom-4 right-4 z-40 flex h-12 w-12 items-center justify-center rounded-full border border-emerald-500/40 bg-emerald-500 text-white shadow-lg transition hover:scale-105 hover:bg-emerald-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300",
        className,
      )}
    >
      <Command className="h-5 w-5" />
      <span className="sr-only">Afficher les commandes</span>
    </button>
  );
}

export { CommandBubble };
