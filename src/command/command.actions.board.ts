import type { CommandAction } from "@/command/command.types";
import { useCommandCenterStore } from "@/store/command-center.store";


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
