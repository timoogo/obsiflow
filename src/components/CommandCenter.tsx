"use client";

import { useCallback, useEffect, useMemo } from "react";

import {
  getAvailableActions,
  groupActionsByScope,
} from "@/command/command.registry";
import type { CommandAction, CommandScope } from "@/command/command.types";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { useCommandCenterStore } from "@/store/command-center.store";
import { Eye, Link2, Plus, Search } from "lucide-react";
import { openCardFromCommand } from "@/command/command.board.helpers";

const SCOPE_ORDER: CommandScope[] = ["card", "board", "global"];
const SCOPE_LABELS: Record<CommandScope, string> = {
  board: "Actions du board",
  card: "Actions de la card",
  global: "Actions globales",
};

function getIconForAction(action: CommandAction) {
  switch (action.kind) {
    case "create":
      return <Plus className="h-4 w-4" />;
    case "open":
      return <Eye className="h-4 w-4" />;
    case "search":
      return <Search className="h-4 w-4" />;
    case "external":
      return <Link2 className="h-4 w-4" />;
    default:
      return null;
  }
}

function isEditableTarget(node: EventTarget | null): boolean {
  if (!node || !(node instanceof HTMLElement)) {
    return false;
  }

  const tagName = node.tagName;
  if (node.isContentEditable) {
    return true;
  }

  return tagName === "INPUT" || tagName === "TEXTAREA" || tagName === "SELECT";
}

function CommandCenter() {
  const {
    isOpen,
    scope,
    context,
    currentProjectId,
    currentBoardId,
    activeCardId,
    currentTemplateId,
    cardActionHandlers,
    mode,
    searchableCards,
    open,
    close,
    toggle,
    resetMode,
  } = useCommandCenterStore();
  

  const executionContext = useMemo(
    () => ({
      scope,
      context,
      currentProjectId,
      currentBoardId,
      activeCardId,
      currentTemplateId,
      cardActionHandlers,
    }),
    [scope, context, currentProjectId, currentBoardId, activeCardId, currentTemplateId, cardActionHandlers],
  );

  const actions = useMemo(
    () => getAvailableActions(executionContext),
    [executionContext]
  );

  const groupedActions = useMemo(() => groupActionsByScope(actions), [actions]);

  const handleActionSelect = useCallback(
    (action: CommandAction) => {
      const result = action.run(executionContext);
  
      // par défaut on ferme, sauf si autoClose === false
      if (action.autoClose === false) {
        return;
      }
  
      Promise.resolve(result).finally(() => {
        close();
      });
    },
    [close, executionContext],
  );
  

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) {
        return;
      }
      if (event.key.toLowerCase() !== "k") {
        return;
      }
      if (!(event.metaKey || event.ctrlKey)) {
        return;
      }
      if (isEditableTarget(event.target)) {
        return;
      }

      event.preventDefault();
      toggle();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [toggle]);

  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (nextOpen) {
        open();
      } else {
        close();
      }
    },
    [close, open]
  );

  return (
    <CommandDialog open={isOpen} onOpenChange={handleOpenChange}>
      <CommandInput placeholder="Tape une commande ou recherche un projet..." />
      <CommandList>
  <CommandEmpty>Aucun résultat.</CommandEmpty>

  {mode === "default" && (
    <>
      {SCOPE_ORDER.map((scope) => {
        const scoped = groupedActions[scope];
        if (!scoped || scoped.length === 0) return null;

        return (
          <CommandGroup key={scope} heading={SCOPE_LABELS[scope]}>
            {scoped.map((action) => (
              <CommandItem
                key={action.id}
                value={`${action.id} ${action.label}`}
                onSelect={() => handleActionSelect(action)}
              >
                <div className="flex items-start gap-3 pl-1">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center text-muted-foreground">
                    {getIconForAction(action)}
                  </span>
                  <div className="flex flex-1 flex-col">
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-sm font-medium">{action.label}</span>
                      {action.shortcut && (
                        <span className="text-[11px] uppercase tracking-wide text-muted-foreground">
                          {action.shortcut}
                        </span>
                      )}
                    </div>
                    {action.description && (
                      <span className="text-xs text-muted-foreground">
                        {action.description}
                      </span>
                    )}
                  </div>
                </div>
              </CommandItem>
            ))}
          </CommandGroup>
        );
      })}
    </>
  )}

  {mode === "card-search" && (
    <CommandGroup heading="Cards du board">
      {searchableCards.map((card) => (
        <CommandItem
          key={card.id}
          value={`${card.title} ${card.path ?? ""} ${card.columnName ?? ""}`}
          onSelect={() => {
            openCardFromCommand(card.id);
            resetMode();
            close();
          }}
        >
          <div className="flex items-start gap-3 pl-1">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center text-muted-foreground">
              <Search className="h-4 w-4" />
            </span>
            <div className="flex flex-col">
              <span className="text-sm font-medium">{card.title}</span>
              {(card.columnName || card.path) && (
                <span className="text-xs text-muted-foreground">
                  {card.columnName && `${card.columnName} • `}
                  {card.path}
                </span>
              )}
            </div>
          </div>
        </CommandItem>
      ))}
    </CommandGroup>
  )}
</CommandList>

    </CommandDialog>
  );
}

export { CommandCenter };
export default CommandCenter;
