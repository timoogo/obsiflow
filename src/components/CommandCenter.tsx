"use client";

import { useCallback, useEffect, useMemo } from "react";

import {
  getAvailableActions,
  groupActionsByScope,
} from "@/command/command.registry";
import type { CommandAction, CommandScope, SearchableCard } from "@/command/command.types";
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
import { logToExternal } from "@/lib/logging/external-logger";
import { formatKeyboardCombo } from "@/lib/keyboard/keyboard-hud";
import { pushKeyboardHudAction } from "@/store/keyboard-hud.store";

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
    focusedCardId,
    currentTemplateId,
    cardActionHandlers,
    mode,
    searchableCards,
    columnPickerOptions,
    cardPickerCards,
    cardPickerColumnsOrder,
    open,
    close,
    toggle,
    resetMode,
    completeColumnPicker,
    completeCardPicker,
  } = useCommandCenterStore();
  

  const executionContext = useMemo(
    () => ({
      scope,
      context,
      currentProjectId,
      currentBoardId,
      activeCardId,
      focusedCardId,
      currentTemplateId,
      cardActionHandlers,
    }),
    [
      scope,
      context,
      currentProjectId,
      currentBoardId,
      activeCardId,
      focusedCardId,
      currentTemplateId,
      cardActionHandlers,
    ],
  );

  const actions = useMemo(
    () => getAvailableActions(executionContext),
    [executionContext]
  );

  const groupedActions = useMemo(() => groupActionsByScope(actions), [actions]);

  const cardsByColumn = useMemo(() => {
    const map = new Map<string, SearchableCard[]>();
    const unassigned: SearchableCard[] = [];
    cardPickerCards.forEach((card) => {
      if (card.columnId) {
        const list = map.get(card.columnId) ?? [];
        list.push(card);
        map.set(card.columnId, list);
      } else {
        unassigned.push(card);
      }
    });
    return { map, unassigned };
  }, [cardPickerCards]);

  const handleActionSelect = useCallback(
    (action: CommandAction) => {
      const result = action.run(executionContext);
      const actionPromise = Promise.resolve(result);
      if (action.kind === "create" && action.autoClose !== false) {
        close();
      }

      actionPromise
        .then((resolved) => {
          logToExternal(
            "COMMAND",
            "INFO",
            `Action ${action.id} executed successfully`
          );
          if (action.autoClose !== false && action.kind !== "create") {
            close();
          }
        })
        .catch((error) => {
          console.error(
            `[CommandCenter] action ${action.id} failed`,
            error
          );
          const message =
            error instanceof Error ? error.message : "Unknown failure";
          logToExternal(
            "COMMAND",
            "WARN",
            `Action ${action.id} failed: ${message}`
          );
          if (action.autoClose !== false && action.kind !== "create") {
            close();
          }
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
      if (!event.ctrlKey) {
        return;
      }
      if (isEditableTarget(event.target)) {
        return;
      }

      event.preventDefault();
      toggle();
      pushKeyboardHudAction({
        combo: formatKeyboardCombo(event),
        label: "Ouvrir le Command Center",
        ts: Date.now(),
        scope: "global",
        eventTimeStamp: event.timeStamp,
      });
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

  {mode === "column-select" && (
    <CommandGroup heading="Choisir une colonne">
      {columnPickerOptions.map((option) => (
        <CommandItem
          key={option.id}
          value={`${option.id} ${option.label}`}
          onSelect={() => {
            completeColumnPicker(option.id);
          }}
        >
          <div className="flex flex-col gap-1">
            <span className="text-sm font-medium">{option.label}</span>
            <span className="text-xs text-muted-foreground">
              {option.description ?? option.id}
            </span>
          </div>
        </CommandItem>
      ))}
      {columnPickerOptions.length === 0 && (
        <CommandItem disabled>Aucune colonne disponible</CommandItem>
      )}
    </CommandGroup>
  )}

  {mode === "card-select" && (
    <>
      <CommandGroup heading="Choisir une carte" />
      {cardPickerColumnsOrder.map((columnId) => {
        const cardsForColumn = cardsByColumn.map.get(columnId);
        if (!cardsForColumn || cardsForColumn.length === 0) {
          return null;
        }
        const heading =
          cardsForColumn[0]?.columnName ?? columnId ?? "Colonne sans nom";
        return (
          <CommandGroup key={columnId} heading={heading}>
            {cardsForColumn.map((card) => (
              <CommandItem
                key={card.id}
                value={`${card.id} ${card.title}`}
                onSelect={() => {
                  completeCardPicker(card.id);
                }}
              >
                <div className="flex flex-col gap-1">
                  <span className="text-sm font-medium">{card.title}</span>
                  {card.path && (
                    <span className="text-xs text-muted-foreground">
                      {card.path}
                    </span>
                  )}
                </div>
              </CommandItem>
            ))}
          </CommandGroup>
        );
      })}
      {cardsByColumn.unassigned.length > 0 && (
        <CommandGroup heading="Autres cartes">
          {cardsByColumn.unassigned.map((card) => (
            <CommandItem
              key={card.id}
              value={`${card.id} ${card.title}`}
              onSelect={() => {
                completeCardPicker(card.id);
              }}
            >
              <div className="flex flex-col gap-1">
                <span className="text-sm font-medium">{card.title}</span>
                {card.path && (
                  <span className="text-xs text-muted-foreground">
                    {card.path}
                  </span>
                )}
              </div>
            </CommandItem>
          ))}
        </CommandGroup>
      )}
      {cardPickerCards.length === 0 && (
        <CommandGroup>
          <CommandItem disabled>Aucune carte disponible</CommandItem>
        </CommandGroup>
      )}
    </>
  )}
</CommandList>

    </CommandDialog>
  );
}

export { CommandCenter };
export default CommandCenter;
