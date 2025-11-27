import type {
  CommandAction,
  CommandExecutionContext,
  CommandScope,
} from "@/command/command.types";

import { getBoardActions } from "@/command/command.actions.board";

const globalActions: CommandAction[] = [
  {
    id: "global.search_everywhere",
    label: "Recherche rapide",
    description: "Bientôt: recherche dans tous les boards et templates.",
    scope: "global",
    kind: "search",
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
  const scopedActions: CommandAction[] = [];
  if (executionContext.context === "board" || executionContext.context === "card") {
    scopedActions.push(...getBoardActions());
  }

  scopedActions.push(...globalActions);

  if (executionContext.context === "none") {
    return [...globalActions];
  }

  return scopedActions;
}

export { getAvailableActions, groupActionsByScope };
