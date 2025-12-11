"use client";

import { cn } from "@/lib/utils";
import { useCommandCenterStore } from "@/store/command-center.store";
import { Columns3, Command, Hand, Search } from "lucide-react";
import { useEffect, useState, useCallback } from "react";

type CommandBubbleProps = {
  className?: string;
};

const DEBUG =
  typeof process.env.NEXT_PUBLIC_COMMAND_BUBBLE_DEBUG !== "undefined" &&
  process.env.NEXT_PUBLIC_COMMAND_BUBBLE_DEBUG === "true";

function CommandBubble({ className }: CommandBubbleProps) {
  const open = useCommandCenterStore((state) => state.open);
  const mode = useCommandCenterStore((state) => state.mode);

  const resetMode = useCommandCenterStore((state) => state.resetMode);
  const enterCardSearchMode = useCommandCenterStore(
    (state) => state.enterCardSearchMode,
  );
  const openColumnPicker = useCommandCenterStore(
    (state) => state.openColumnPicker,
  );
  const openCardPickerForMove = useCommandCenterStore(
    (state) => state.openCardPickerForMove,
  );

  const [prevMode, setPrevMode] = useState(mode);
  const [modeLabel, setModeLabel] = useState<string | null>(null);

  const handleClick = useCallback(() => {
    open();
  }, [open]);

  // Raccourcis debug
  useEffect(() => {
    if (!DEBUG) return;

    const handler = (event: KeyboardEvent) => {
      if (!event.ctrlKey) return;

      switch (event.key) {
        case "1":
          event.preventDefault();
          resetMode();
          break;
        case "2":
          event.preventDefault();
          enterCardSearchMode([]);
          break;
        case "3":
          event.preventDefault();
          openColumnPicker([
            { id: "todo", label: "Todo" },
            { id: "doing", label: "Doing" },
            { id: "done", label: "Done" },
          ]);
          break;
        case "4":
          event.preventDefault();
          openCardPickerForMove([], []);
          break;
      }
    };

    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [resetMode, enterCardSearchMode, openColumnPicker, openCardPickerForMove]);

  // Label debug
  useEffect(() => {
    if (!DEBUG) return;

    if (mode !== prevMode) {
      setModeLabel(`${prevMode} → ${mode}`);
      setPrevMode(mode);

      const timer = setTimeout(() => setModeLabel(null), 1200);
      return () => clearTimeout(timer);
    }
  }, [mode, prevMode]);

  // Mapping icône + couleurs + halo
  const { Icon, bubbleClass, haloClass } = (() => {
    switch (mode) {
      case "card-search":
        return {
          Icon: Search,
          bubbleClass:
            "border-sky-500/60 bg-sky-500 text-white hover:bg-sky-400 focus-visible:ring-sky-300",
          haloClass: "bg-sky-300/40 dark:bg-sky-600/30",
        };
      case "column-select":
        return {
          Icon: Columns3,
          bubbleClass:
            "border-amber-500/60 bg-amber-500 text-white hover:bg-amber-400 focus-visible:ring-amber-300",
          haloClass: "bg-amber-300/40 dark:bg-amber-600/30",
        };
      case "card-select":
        return {
          Icon: Hand,
          bubbleClass:
            "border-violet-500/60 bg-violet-500 text-white hover:bg-violet-400 focus-visible:ring-violet-300",
          haloClass: "bg-violet-300/40 dark:bg-violet-700/30",
        };
      default:
        return {
          Icon: Command,
          bubbleClass:
            "border-emerald-500/60 bg-emerald-500 text-white hover:bg-emerald-400 focus-visible:ring-emerald-300",
          haloClass: "bg-emerald-300/40 dark:bg-emerald-600/30",
        };
    }
  })();

  // Mode clean (prod) si DEBUG = false
  if (!DEBUG) {
    return (
      <div className="fixed bottom-4 right-4 z-40 pointer-events-none">
        <div className="relative pointer-events-auto">
          <button
            type="button"
            onClick={handleClick}
            aria-label="Ouvrir le Command Center"
            className={cn(
              "flex h-12 w-12 items-center justify-center rounded-full border shadow-lg transition-transform duration-150 ease-out focus-visible:outline-none focus-visible:ring-2",
              bubbleClass,
              className,
            )}
          >
            <Icon className="h-5 w-5" />
          </button>
        </div>
      </div>
    );
  }

  // Mode debug
  return (
    <div className="fixed bottom-4 right-4 z-60 pointer-events-none">
      <div className="relative pointer-events-auto">
        {/* Halo diffus */}
        <div
          className={cn(
            "pointer-events-none absolute inset-[-22px] rounded-full blur-2xl opacity-80 transition-all duration-300",
            haloClass,
          )}
        />

        {/* Capsule */}
        <div className="relative flex items-center gap-3 rounded-full bg-white/80 px-4 py-2 shadow-lg backdrop-blur-md dark:bg-slate-900/85">
          <div
            className={cn(
              "max-w-xs text-[11px] font-medium text-slate-900 dark:text-slate-100 transition-all duration-200 ease-out",
              modeLabel
                ? "opacity-100 translate-x-0"
                : "opacity-0 translate-x-2 pointer-events-none",
            )}
          >
            {modeLabel}
          </div>

          {/* Bulle */}
          <button
            type="button"
            onClick={handleClick}
            aria-label="Ouvrir le Command Center"
            className={cn(
              "relative flex h-12 w-12 items-center justify-center rounded-full border shadow-lg transition-transform duration-150 ease-out focus-visible:outline-none focus-visible:ring-2",
              bubbleClass,
              className,
            )}
          >
            <Icon className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
}

export { CommandBubble };
