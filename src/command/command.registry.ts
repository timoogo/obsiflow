import type {
  CommandAction,
  CommandExecutionContext,
  CommandScope,
} from "@/command/command.types";

import { getBoardActions } from "@/command/command.actions.board";
import { getCardActions } from "@/command/command.actions.card";

const globalActions: CommandAction[] = [
  {
    id: "global.search_everywhere",
    label: "Recherche rapide",
    description: "Bientôt: recherche dans tous les boards et templates.",
    scope: "global",
    kind: "search",
    group: "Actions globales",
    run: (executionContext) => {
      console.log("[CommandCenter] search_everywhere", {
        context: executionContext.context,
      });
    },
  },
  {
    id: "global.open_docs",
    label: "Ouvrir la documentation",
    description: "Lien vers les guides ObsiFlow.",
    scope: "global",
    kind: "open",
    group: "Actions globales",
    run: () => {
      console.log("[CommandCenter] open_docs");
    },
  },
];

function groupActionsByScope(actions: CommandAction[]): Partial<Record<CommandScope, CommandAction[]>> {
  return actions.reduce<Partial<Record<CommandScope, CommandAction[]>>>((acc, action) => {
    const bucket = acc[action.scope] ?? [];
    bucket.push(action);
    acc[action.scope] = bucket;
    return acc;
  }, {});
}

function getAvailableActions(executionContext: CommandExecutionContext): CommandAction[] {
  if (executionContext.context === "none") {
    return [...globalActions];
  }

  const scopedActions: CommandAction[] = [];

  if (executionContext.context === "card") {
    scopedActions.push(...getCardActions(executionContext));
  }

  if (executionContext.context === "board" || executionContext.context === "card") {
    scopedActions.push(...getBoardActions());
  }

  scopedActions.push(...globalActions);

  return scopedActions;
}

export { getAvailableActions, groupActionsByScope };
