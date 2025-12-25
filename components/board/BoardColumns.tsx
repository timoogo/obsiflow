"use client";

import { useCallback, useEffect, useRef } from "react";

import { useCommandFocusController, useCommandFocusParticipant } from "@/app/shared/command-focus.controller";
import type { BoardDTO } from "@/lib/vault/types";
import NodePreview from "./NodePreview";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";

import { logToExternal } from "@/lib/logging/external-logger";


type CardView = BoardDTO["cards"][string] & {
  displayTitle: string;
  previewText: string;
};
type ColumnView = BoardDTO["columns"][string] & {
  label: string;
  cards: CardView[];
};

export type BoardColumnsProps = {
  columns: ColumnView[];
  flatNodes: CardView[];
  commandScopeId: string;
  onOpenCard: (card: CardView) => void;
  onMoveCard: (card: CardView, targetColumnId: string) => void | Promise<void>;
  onDeleteCard: (card: CardView) => void | Promise<void>;
  onOpenInObsidian: (card: CardView) => void;
  onCardFocus?: (card: CardView, columnId: string) => void;
  onColumnCreateCard?: (columnId: string) => void;
  onColumnRename?: (columnId: string) => void;
  onColumnDelete?: (columnId: string) => void;
  isBusy?: boolean;
};

type BoardCardProps = {
  card: CardView;
  columns: ColumnView[];
  currentColumnId: string;
  scopeId: string;
  order: number;
  onCommandFocus: (cardId: string) => void;
  onOpenCard: (card: CardView) => void;
  onMoveCard: (card: CardView, targetColumnId: string) => void | Promise<void>;
  onDeleteCard: (card: CardView) => void | Promise<void>;
  onOpenInObsidian: (card: CardView) => void;
  onCardFocus?: (card: CardView, columnId: string) => void;
  isBusy?: boolean;
};

function BoardCard({
  card,
  columns,
  currentColumnId,
  scopeId,
  order,
  onCommandFocus,
  onOpenCard,
  onMoveCard,
  onDeleteCard,
  onOpenInObsidian,
  onCardFocus,
  isBusy,
}: BoardCardProps) {
  const moveTargets = columns.filter((column) => column.id !== currentColumnId);
  const disabled = Boolean(isBusy);
  const { isActive } = useCommandFocusParticipant(scopeId, {
    id: card.id,
    order,
  });
  const cardRef = useRef<HTMLElement | null>(null);

  const handleCommandFocus = useCallback(() => {
    onCommandFocus(card.id);
  }, [card.id, onCommandFocus]);

  useEffect(() => {
    if (!isActive) {
      return;
    }
    onCardFocus?.(card, currentColumnId);
  }, [card, currentColumnId, isActive, onCardFocus]);

  useEffect(() => {
    if (!isActive) {
      return;
    }
    if (typeof document === "undefined") {
      return;
    }
    const node = cardRef.current;
    if (!node) {
      return;
    }
    if (document.activeElement === node) {
      return;
    }
    try {
      node.focus({ preventScroll: true });
    } catch {
      node.focus();
    }
  }, [isActive]);

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <article
          ref={(node) => {
            cardRef.current = node;
          }}
          className={`rounded-md border bg-background p-3 text-sm shadow-sm transition ${
            isActive ? "border-primary ring-2 ring-primary/40" : "hover:border-primary"
          }`}
          tabIndex={isActive ? 0 : -1}
          data-card-id={card.id}
          onDoubleClick={() => {
            handleCommandFocus();
            onCardFocus?.(card, currentColumnId);
            logToExternal(
              "BOARD_ACTION",
              "INFO",
              `open_card (source=double_click) id=${card.id} column=${currentColumnId} path=${card.path}`
            );
            onOpenCard(card);
          }}
          onClick={handleCommandFocus}
          onFocus={handleCommandFocus}
        >
          <p className="font-medium leading-tight">{card.displayTitle}</p>
          {card.previewText && (
            <p className="mt-2 text-xs text-muted-foreground">
              {card.previewText}
            </p>
          )}
        </article>
      </ContextMenuTrigger>
      <ContextMenuContent className="w-48">
        <ContextMenuItem
          inset
          disabled={disabled}
          onSelect={(event) => {
            event.preventDefault();
            handleCommandFocus();
            onCardFocus?.(card, currentColumnId);
            logToExternal(
              "BOARD_ACTION",
              "INFO",
              `open_card (source=context_menu) id=${card.id} column=${currentColumnId} path=${card.path}`
            );
            onOpenCard(card);
          }}
        >
          Ouvrir la carte
        </ContextMenuItem>
        <ContextMenuItem
          inset
          disabled={disabled}
          onSelect={(event) => {
            event.preventDefault();
            handleCommandFocus();
            onCardFocus?.(card, currentColumnId);
            logToExternal(
              "BOARD_ACTION",
              "INFO",
              `open_in_obsidian (source=context_menu) path=${card.path} id=${card.id} column=${currentColumnId}`
            );
            onOpenInObsidian(card);
          }}
        >
          Ouvrir dans Obsidian
        </ContextMenuItem>
        <ContextMenuSub>
          <ContextMenuSubTrigger inset disabled={disabled}>
            Déplacer vers…
          </ContextMenuSubTrigger>
          <ContextMenuSubContent className="w-48">
            {moveTargets.length === 0 ? (
              <ContextMenuItem disabled>Aucune autre colonne</ContextMenuItem>
            ) : (
              moveTargets.map((target) => (
                <ContextMenuItem
                  key={target.id}
                  disabled={disabled}
                  onSelect={(event) => {
                    event.preventDefault();
                    handleCommandFocus();
                    onCardFocus?.(card, currentColumnId);
                    logToExternal(
                      "BOARD_ACTION",
                      "INFO",
                      `move_card (source=context_menu) id=${card.id} from=${currentColumnId} to=${target.id}`
                    );
                    onMoveCard(card, target.id);
                  }}
                >
                  {target.label}
                </ContextMenuItem>
              ))
            )}
          </ContextMenuSubContent>
        </ContextMenuSub>
        <ContextMenuSeparator />
        <ContextMenuItem
          inset
          className="text-red-500 focus:text-red-500"
          disabled={disabled}
          onSelect={(event) => {
            event.preventDefault();
            handleCommandFocus();
            onCardFocus?.(card, currentColumnId);
            logToExternal(
              "BOARD_ACTION",
              "INFO",
              `delete_card (source=context_menu) id=${card.id} column=${currentColumnId} path=${card.path}`
            );
            onDeleteCard(card);
          }}
        >
          Supprimer
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}

export default function BoardColumns({
  columns,
  flatNodes,
  commandScopeId,
  onOpenCard,
  onMoveCard,
  onDeleteCard,
  onOpenInObsidian,
  onCardFocus,
  onColumnCreateCard,
  onColumnRename,
  onColumnDelete,
  isBusy,
}: BoardColumnsProps) {
  // TODO: remplace par ton vrai état de preview
  const previewNodeId: string | null = null;
  const { setActiveScope, setActiveParticipant, exitInside } =
    useCommandFocusController();

  const handleCommandFocus = useCallback(
    (cardId: string) => {
      exitInside();
      setActiveScope(commandScopeId);
      setActiveParticipant(commandScopeId, cardId);
    },
    [commandScopeId, exitInside, setActiveParticipant, setActiveScope]
  );

  let participantOrder = 0;

  return (
    <div
      className="flex flex-1 gap-4 overflow-x-auto p-4"
      data-command-scope={commandScopeId}
    >
      {columns.map((column) => (
        <ContextMenu key={column.id}>
          <ContextMenuTrigger asChild>
            <section className="flex w-80 flex-col rounded-md border bg-card">
              <div className="flex items-center justify-between border-b px-3 py-2">
                <h2 className="text-sm font-medium">{column.label}</h2>
                <span className="text-xs text-muted-foreground">
                  {column.cards.length}
                </span>
              </div>
              <div className="flex flex-1 flex-col gap-2 p-3">
                {column.cards.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Aucune carte dans cette colonne.
                  </p>
                ) : (
                  column.cards.map((card) => (
                    <BoardCard
                      key={card.id}
                      card={card}
                      columns={columns}
                      currentColumnId={column.id}
                      scopeId={commandScopeId}
                      order={participantOrder++}
                      onCommandFocus={handleCommandFocus}
                      onOpenCard={onOpenCard}
                      onMoveCard={onMoveCard}
                      onDeleteCard={onDeleteCard}
                      onOpenInObsidian={onOpenInObsidian}
                      onCardFocus={onCardFocus}
                      isBusy={isBusy}
                    />
                  ))
                )}
              </div>
            </section>
          </ContextMenuTrigger>
          <ContextMenuContent>
            <ContextMenuItem
              disabled={Boolean(isBusy)}
              onSelect={(event) => {
                event.preventDefault();
                onColumnCreateCard?.(column.id);
              }}
            >
              Créer une card dans cette colonne
            </ContextMenuItem>
            <ContextMenuSeparator />
            <ContextMenuItem
              disabled={Boolean(isBusy)}
              onSelect={(event) => {
                event.preventDefault();
                onColumnRename?.(column.id);
              }}
            >
              Renommer la colonne
            </ContextMenuItem>
            <ContextMenuItem
              className="text-destructive"
              disabled={Boolean(isBusy)}
              onSelect={(event) => {
                event.preventDefault();
                onColumnDelete?.(column.id);
              }}
            >
              Supprimer la colonne
            </ContextMenuItem>
          </ContextMenuContent>
        </ContextMenu>
      ))}

      {/* Aperçu du node, déplacé dans un composant dédié */}
      <NodePreview flatNodes={flatNodes} previewNodeId={previewNodeId} />
    </div>
  );
}
