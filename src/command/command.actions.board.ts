import type { CommandAction } from "@/command/command.types";
import { useCommandCenterStore } from "@/store/command-center.store";
import type { BoardWithContext } from "@/lib/server/board/types";
import {
  descriptorFromIdentifier,
  descriptorToQuery,
  type BoardDescriptor,
} from "@/lib/obsiflow/board.identity";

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

async function requestCardCreation(params: {
  descriptor: BoardDescriptor;
  columnId: string;
  type?: string;
  title?: string;
  content?: string;
}) {
  const response = await fetch("/api/cards/create", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      projectId: params.descriptor.projectId,
      branch: params.descriptor.branchName,
      mode: params.descriptor.mode,
      slug: params.descriptor.slug,
      columnId: params.columnId,
      type: params.type ?? "task",
      title: params.title ?? "",
      content: params.content ?? "",
    }),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new Error(payload?.error ?? "Failed to create card");
  }
}

function dispatchBoardReload() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("obsiflow:board-reload-request"));
}

type SearchableCard = {
  id: string;
  title: string;
  path?: string | null;
  columnName?: string | null;
};

function getCardsForBoard(boardId: string): SearchableCard[] {
  // TODO: plug sur ton store de board / ton loader réel
  return [];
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
        return;
      }
      try {
        const descriptor = descriptorFromIdentifier(
          currentProjectId,
          currentBoardId
        );
        const board = await fetchBoardSnapshot(descriptor);
        const columnId = selectDefaultColumnId(board);
        if (!columnId) {
          console.warn("[CommandCenter] Aucun columnId disponible");
          return;
        }
        await requestCardCreation({
          descriptor: board.descriptor ?? descriptor,
          columnId,
        });
        dispatchBoardReload();
      } catch (error) {
        console.error("[CommandCenter] create_card failed", error);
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
    run: (executionContext) => {
      const { currentBoardId } = executionContext;
      if (!currentBoardId) {
        console.warn("[CommandCenter] search_cards sans board actif");
        return;
      }
  
      const { enterCardSearchMode } = useCommandCenterStore.getState();
  
      // TODO: remplace par ta vraie source de cards
      const cards = getCardsForBoard(currentBoardId);
  
      enterCardSearchMode(cards);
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
    },
  },
];

function getBoardActions(): CommandAction[] {
  return boardActions;
}

export { getBoardActions };
