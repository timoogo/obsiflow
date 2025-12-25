import type {
  CommandAction,
  CommandActionResult,
  SearchableCard,
} from "@/command/command.types";
import { useCommandCenterStore } from "@/store/command-center.store";
import type { BoardWithContext } from "@/lib/server/board/types";
import {
  descriptorFromIdentifier,
  descriptorToQuery,
  type BoardDescriptor,
} from "@/lib/obsiflow/board.identity";
import { logToExternal } from "@/lib/logging/external-logger";
import { requestCardMoveFromCommand } from "@/command/command.board.helpers";

async function fetchBoardSnapshot(descriptor: BoardDescriptor) {
  const params = descriptorToQuery(descriptor);
  const response = await fetch(`/api/board?${params.toString()}`, {
    cache: "no-store",
  });
  const payload = (await response.json().catch(() => null)) as
    | BoardWithContext
    | { error?: string }
    | null;
  if (!response.ok || !payload) {
    const message =
      payload && "error" in payload && typeof payload.error === "string"
        ? payload.error
        : "Failed to load board";
    throw new Error(message);
  }
  return payload as BoardWithContext;
}

function selectDefaultColumnId(board: BoardWithContext): string | null {
  return (
    board.columnsOrder.find((columnId) => Boolean(board.columns[columnId])) ??
    Object.keys(board.columns ?? {})[0] ??
    null
  );
}

function dispatchCreateCardDialog(
  columnId?: string | null,
  options?: { source?: "command" | "context"; requestId?: string }
) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent("obsiflow:create-card-request", {
      detail: { columnId, source: options?.source, requestId: options?.requestId },
    })
  );
}

function generateRequestId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return Math.random().toString(36).slice(2, 10);
}

function waitForCreateCardResult(
  requestId: string
): Promise<CommandActionResult | null> {
  if (typeof window === "undefined") {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    const handleResolved = (event: Event) => {
      const detail = (event as CustomEvent<{
        requestId?: string;
        cardId?: string;
        fsPath?: string;
        boardPath?: string;
      }>).detail;
      if (!detail || detail.requestId !== requestId) {
        return;
      }
      cleanup();
      if (detail.cardId && detail.fsPath && detail.boardPath) {
        resolve({
          kind: "card",
          cardId: detail.cardId,
          fsPath: detail.fsPath,
          boardPath: detail.boardPath,
        });
        return;
      }
      resolve(null);
    };

    const handleCancelled = (event: Event) => {
      const detail = (event as CustomEvent<{ requestId?: string }>).detail;
      if (!detail || detail.requestId !== requestId) {
        return;
      }
      cleanup();
      resolve(null);
    };

    const cleanup = () => {
      window.removeEventListener(
        "obsiflow:command-create-card-resolved",
        handleResolved
      );
      window.removeEventListener(
        "obsiflow:command-create-card-cancelled",
        handleCancelled
      );
    };

    window.addEventListener(
      "obsiflow:command-create-card-resolved",
      handleResolved
    );
    window.addEventListener(
      "obsiflow:command-create-card-cancelled",
      handleCancelled
    );
  });
}

function resolveColumnLabel(column: BoardWithContext["columns"][string] | undefined) {
  if (!column) return "";
  const settings = column.settings ?? {};
  if (typeof settings?.label === "string" && settings.label.trim().length > 0) {
    return settings.label;
  }
  if (typeof settings?.name === "string" && settings.name.trim().length > 0) {
    return settings.name;
  }
  return column.id;
}

function buildColumnOptions(board: BoardWithContext, cardColumnId: string) {
  return board.columnsOrder
    .filter(
      (columnId) => columnId !== cardColumnId && Boolean(board.columns[columnId])
    )
    .map((columnId) => {
      const column = board.columns[columnId];
      return {
        id: columnId,
        label: resolveColumnLabel(column),
        description:
          typeof column?.settings?.description === "string"
            ? column.settings.description
            : null,
      };
    });
}

function deriveCardTitle(card: BoardWithContext["cards"][string]): string {
  const yaml = card.yaml ?? {};
  const titleCandidates = [yaml?.title, yaml?.name, yaml?.label].filter(
    (value): value is string => typeof value === "string" && value.trim().length > 0
  );
  if (titleCandidates.length > 0) {
    return titleCandidates[0]!.trim();
  }
  if (typeof card.content === "string") {
    const firstLine =
      card.content
        .split(/\r?\n/)
        .map((line) => line.trim())
        .find((line) => line.length > 0) ?? "";
    if (firstLine.length > 0) {
      return firstLine;
    }
  }
  return card.id;
}

function buildSearchableCards(board: BoardWithContext): SearchableCard[] {
  const result: SearchableCard[] = [];
  const cards = board.cards ?? {};
  const seen = new Set<string>();

  const pushCard = (cardId: string, columnId?: string | null) => {
    if (seen.has(cardId)) return;
    const card = cards[cardId];
    if (!card) return;
    const column =
      (columnId ? board.columns?.[columnId] : undefined) ??
      (card.columnId ? board.columns?.[card.columnId] : undefined);
    result.push({
      id: card.id,
      title: deriveCardTitle(card),
      path: card.path ?? null,
      columnName: column ? resolveColumnLabel(column) : null,
      columnId: column ? column.id : card.columnId ?? null,
    });
    seen.add(cardId);
  };

  board.columnsOrder.forEach((columnId) => {
    const column = board.columns?.[columnId];
    if (!column) return;
    (column.cardIds ?? []).forEach((cardId) => pushCard(cardId, columnId));
  });

  Object.values(cards).forEach((card) => pushCard(card.id, card.columnId));

  return result;
}


const boardActions: CommandAction[] = [
  {
    id: "board.create_card",
    label: "Créer une nouvelle card",
    description: "Préparer une card vide pour la branche active.",
    kind: "create",
    scope: "board",
    group: "Actions du board",
    run: async (executionContext) => {
      const { currentProjectId, currentBoardId } = executionContext;
      if (!currentProjectId || !currentBoardId) {
        console.warn("[CommandCenter] create_card sans project ou board actif");
        logToExternal(
          "BOARD_ACTION",
          "WARN",
          "create_card sans project ou board actif"
        );
        return null;
      }
      try {
        logToExternal(
          "BOARD_ACTION",
          "INFO",
          `create_card requested for board ${currentBoardId}`
        );
        const descriptor = descriptorFromIdentifier(
          currentProjectId,
          currentBoardId
        );
        const board = await fetchBoardSnapshot(descriptor);
        const columnId = selectDefaultColumnId(board);
        if (!columnId) {
          console.warn("[CommandCenter] Aucun columnId disponible");
          logToExternal(
            "BOARD_ACTION",
            "WARN",
            "create_card impossible: aucun columnId"
          );
          return null;
        }
        const requestId = generateRequestId();
        dispatchCreateCardDialog(columnId, {
          source: "command",
          requestId,
        });
        return await waitForCreateCardResult(requestId);
      } catch (error) {
        console.error("[CommandCenter] create_card failed", error);
        const message =
          error instanceof Error ? error.message : "Unknown failure";
        logToExternal(
          "BOARD_ACTION",
          "ERROR",
          `create_card failed: ${message}`
        );
        return null;
      }
    },
  },

  {
    id: "board.search_cards",
    label: "Rechercher une card",
    description: "Trouver une card existante dans le board actuel.",
    kind: "search",
    scope: "board",
    autoClose: false, // IMPORTANT : on ne ferme pas la palette
    group: "Actions du board",
    run: async (executionContext) => {
      const { currentProjectId, currentBoardId } = executionContext;
      if (!currentProjectId || !currentBoardId) {
        console.warn("[CommandCenter] search_cards sans board actif");
        logToExternal(
          "BOARD_ACTION",
          "WARN",
          "search_cards sans project ou board actif"
        );
        return;
      }

      const { enterCardSearchMode } = useCommandCenterStore.getState();
      try {
        const descriptor = descriptorFromIdentifier(
          currentProjectId,
          currentBoardId
        );
        const board = await fetchBoardSnapshot(descriptor);
        const cards = buildSearchableCards(board);
        if (cards.length === 0) {
          logToExternal(
            "BOARD_ACTION",
            "WARN",
            `search_cards: aucune carte disponible sur ${currentBoardId}`
          );
          return;
        }
        logToExternal(
          "BOARD_ACTION",
          "INFO",
          `search_cards triggered for board ${currentBoardId}`
        );
        enterCardSearchMode(cards);
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Unknown failure";
        logToExternal(
          "BOARD_ACTION",
          "WARN",
          `search_cards failed: ${message}`
        );
      }
    },
  },

  {
    id: "board.move_card_to_column",
    label: "Déplacer la carte vers…",
    description: "Déplacer la carte sélectionnée vers une autre colonne.",
    scope: "board",
    group: "Actions du board",
    run: async (executionContext) => {
      const {
        currentProjectId,
        currentBoardId,
        focusedCardId,
        activeCardId,
      } = executionContext;
      if (!currentProjectId || !currentBoardId) {
        logToExternal(
          "COMMAND",
          "WARN",
          "board.move_card_to_column invoked with missing project or board context"
        );
        console.warn(
          "[CommandCenter] move_card_to_column sans project ou board actif"
        );
        return;
      }
      try {
        const store = useCommandCenterStore.getState();
        const descriptor = descriptorFromIdentifier(
          currentProjectId,
          currentBoardId
        );
        const board = await fetchBoardSnapshot(descriptor);

        let cardId = focusedCardId ?? activeCardId ?? null;
        if (!cardId) {
          logToExternal(
            "COMMAND",
            "WARN",
            "board.move_card_to_column invoked with no focused card"
          );
        }
        let card = cardId ? board.cards?.[cardId] : undefined;

        if (!card) {
          const searchableCards = buildSearchableCards(board);
          if (!searchableCards.length) {
            logToExternal(
              "BOARD_ACTION",
              "WARN",
              "move_card_to_column: aucune carte disponible"
            );
            return;
          }
          const pickedCardId = await store.openCardPickerForMove(
            searchableCards,
            board.columnsOrder ?? []
          );
          if (!pickedCardId) {
            return;
          }
          cardId = pickedCardId;
          card = board.cards?.[cardId];
        }

        if (!card || !cardId) {
          logToExternal(
            "BOARD_ACTION",
            "WARN",
            "move_card_to_column: carte introuvable après sélection"
          );
          return;
        }

        const columnOptions = buildColumnOptions(board, card.columnId);
        if (columnOptions.length === 0) {
          logToExternal(
            "BOARD_ACTION",
            "WARN",
            `move_card_to_column: aucune colonne disponible pour ${cardId}`
          );
          return;
        }
        const { openColumnPicker } = store;
        const targetColumnId = await openColumnPicker(columnOptions);
        if (!targetColumnId) {
          return;
        }
        logToExternal(
          "BOARD_ACTION",
          "INFO",
          `move_card (source=command_palette) id=${cardId} from=${card.columnId} to=${targetColumnId}`
        );
        requestCardMoveFromCommand(cardId, targetColumnId);
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Unknown failure";
        logToExternal(
          "BOARD_ACTION",
          "ERROR",
          `move_card_to_column failed: ${message}`
        );
        throw error;
      }
    },
  },
  
  {
    id: "board.open_branch_switcher",
    label: "Ouvrir le sélecteur de branches",
    description: "Accéder rapidement au sélecteur de branches.",
    kind: "open",
    scope: "board",
    group: "Actions du board",
    run: (executionContext) => {
      console.log("[CommandCenter] open_branch_switcher", {
        boardId: executionContext.currentBoardId,
        context: executionContext.context,
      });
      logToExternal(
        "BOARD_ACTION",
        "INFO",
        `open_branch_switcher for board ${executionContext.currentBoardId ?? "unknown"}`
      );
    },
  },
];

function getBoardActions(): CommandAction[] {
  return boardActions;
}

export { getBoardActions };
