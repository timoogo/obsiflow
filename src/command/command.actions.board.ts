import type { CommandAction } from "@/command/command.types";
import { getCardsForBoard } from "@/command/command.board.helpers";
import { useCommandCenterStore } from "@/store/command-center.store";

const boardActions: CommandAction[] = [
  {
    id: "board.create_card",
    label: "Créer une nouvelle card",
    description: "Préparer une card vide pour la branche active.",
    kind: "create",
    scope: "board",
    run: (executionContext) => {
      console.log("[CommandCenter] create_card", {
        boardId: executionContext.currentBoardId,
        context: executionContext.context,
      });
    },
  },

  {
    id: "board.search_cards",
    label: "Rechercher une card",
    description: "Trouver une card existante dans le board actuel.",
    kind: "search",
    scope: "board",
    autoClose: false, // IMPORTANT : on ne ferme pas la palette
    run: async (executionContext) => {
      const { currentProjectId, currentBoardId } = executionContext;
      if (!currentProjectId || !currentBoardId) {
        console.warn("[CommandCenter] search_cards sans contexte complet", {
          currentProjectId,
          currentBoardId,
        });
        return;
      }
      const { enterCardSearchMode } = useCommandCenterStore.getState();
      const cards = await getCardsForBoard(currentProjectId, currentBoardId);
      enterCardSearchMode(cards);
    },
  },
  
  {
    id: "board.open_branch_switcher",
    label: "Ouvrir le sélecteur de branches",
    description: "Accéder rapidement au sélecteur de branches.",
    kind: "open",
    scope: "board",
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
