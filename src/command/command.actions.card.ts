import { runBaseAction, type BaseActionContext } from "@/actions/actions.base";
import type { BoardState } from "@/domain/card.domain";
import { logToExternal } from "@/lib/logging/external-logger";
import type {
  CommandAction,
  CommandActionResult,
  CommandExecutionContext,
} from "./command.types";

function describeDomElement(node: Element | null | undefined) {
  if (!node) {
    return "null";
  }
  const parts = [node.tagName];
  if ("id" in node && node.id) {
    parts.push(`#${node.id}`);
  }
  if (node instanceof HTMLElement) {
    const scope = node.getAttribute("data-command-scope");
    if (scope) {
      parts.push(`(scope=${scope})`);
    }
  }
  return parts.join("");
}

const CARD_ACTION_GROUP = "Actions de la card";

function getCardActions(
  executionContext: CommandExecutionContext
): CommandAction[] {
  const canRunUiActions = executionContext.context === "card";
  const canRunDomainActions =
    Boolean(executionContext.boardDomainGateway) &&
    Boolean(resolveTargetCardId(executionContext));

  if (!canRunUiActions && !canRunDomainActions) {
    return [];
  }

  const actions: CommandAction[] = [];
  if (canRunUiActions) {
    actions.push(...buildUiCardActions(executionContext));
  }
  if (canRunDomainActions) {
    actions.push(...buildDomainCardActions(executionContext));
  }
  return actions;
}

function buildUiCardActions(
  executionContext: CommandExecutionContext
): CommandAction[] {
  const cardActionHandlers = executionContext.cardActionHandlers;
  if (!cardActionHandlers) {
    return [];
  }
  return [
    {
      id: "card.mode_inside_toggle",
      label: cardActionHandlers.isInsideModule
        ? "Revenir en mode navigation"
        : "Activer le mode inside-module",
      description: "Basculer le mode clavier pour le module sélectionné.",
      scope: "card",
      group: CARD_ACTION_GROUP,
      run: () => {
        logToExternal(
          "CARD_ACTION",
          "INFO",
          `card.mode_inside_toggle triggered: ${cardActionHandlers.isInsideModule}`
        );
        cardActionHandlers.toggleInsideModule();
      },
    },
    {
      id: "card.add_checklist",
      label: "Ajouter une checklist",
      scope: "card",
      group: CARD_ACTION_GROUP,
      kind: "create",
      run: () => {
        logToExternal("CARD_ACTION", "INFO", "card.add_checklist triggered");
        cardActionHandlers.addChecklist();
      },
    },
    {
      id: "card.add_meeting_notes",
      label: "Ajouter des meeting notes",
      scope: "card",
      group: CARD_ACTION_GROUP,
      kind: "create",
      run: () => {
        logToExternal("CARD_ACTION", "INFO", "card.add_meeting_notes triggered");
        cardActionHandlers.addMeetingNotes();
      },
    },
    {
      id: "card.add_textarea",
      label: "Ajouter un textarea",
      scope: "card",
      group: CARD_ACTION_GROUP,
      kind: "create",
      run: () => {
        logToExternal("CARD_ACTION", "INFO", "card.add_textarea triggered");
        cardActionHandlers.addTextarea();
      },
    },
    {
      id: "card.add_file_context",
      label: "Ajouter un contexte fichier",
      scope: "card",
      group: CARD_ACTION_GROUP,
      kind: "create",
      run: () => {
        logToExternal("CARD_ACTION", "INFO", "card.add_file_context triggered");
        cardActionHandlers.addFileContext();
      },
    },
    {
      id: "card.checklist.add_task",
      label: "Checklist · Ajouter une tâche",
      scope: "card",
      group: CARD_ACTION_GROUP,
      kind: "create",
      run: () => {
        logToExternal("CARD_ACTION", "INFO", "card.checklist.add_task triggered");
        cardActionHandlers.addChecklistTask();
      },
    },
    {
      id: "card.checklist.add_subtask",
      label: "Checklist · Ajouter une sous-tâche",
      scope: "card",
      group: CARD_ACTION_GROUP,
      kind: "create",
      run: () => {
        logToExternal(
          "CARD_ACTION",
          "INFO",
          "card.checklist.add_subtask triggered"
        );
        cardActionHandlers.addChecklistSubTask();
      },
    },
    {
      id: "card.checklist.remove_task",
      label: "Checklist · Supprimer la tâche",
      scope: "card",
      group: CARD_ACTION_GROUP,
      run: () => {
        logToExternal(
          "CARD_ACTION",
          "INFO",
          "card.checklist.remove_task triggered"
        );
        cardActionHandlers.removeChecklistTask();
      },
    },
    {
      id: "card.toggle_metadata",
      label: cardActionHandlers.isMetadataVisible
        ? "Masquer YAML / _sys"
        : "Afficher YAML / _sys",
      scope: "card",
      group: CARD_ACTION_GROUP,
      run: () => {
        cardActionHandlers.toggleMetadata();
        logToExternal(
          "CARD_ACTION",
          "INFO",
          "card.toggle_metadata triggered"
        );
      },
    },
    {
      id: "card.save_template",
      label: "Enregistrer la card comme template",
      description: "Sauvegarde la structure actuelle pour la réutiliser.",
      scope: "card",
      group: CARD_ACTION_GROUP,
      kind: "external",
      run: () => {
        logToExternal(
          "CARD_ACTION",
          "INFO",
          "card.save_template triggered"
        );
        return cardActionHandlers.saveTemplate();
      },
    },
    {
      id: "card.open_in_obsidian",
      label: "Ouvrir cette card dans Obsidian",
      description: "Ouvre le fichier Markdown de cette card dans Obsidian.",
      scope: "card",
      group: CARD_ACTION_GROUP,
      kind: "external",
      run: (executionContext) => {
        const handlers = executionContext.cardActionHandlers;
        if (!handlers) return;
        logToExternal(
          "CARD_ACTION",
          "INFO",
          "card.open_in_obsidian triggered"
        );
        handlers.openInObsidian();
      },
    },
  ];
}

function buildDomainCardActions(
  executionContext: CommandExecutionContext
): CommandAction[] {
  const actions: CommandAction[] = [];
  const { boardDomainGateway } = executionContext;
  if (!boardDomainGateway) {
    return actions;
  }
  const cardId = resolveTargetCardId(executionContext);
  if (!cardId) {
    return actions;
  }
  const boardState = boardDomainGateway.getBoardState();
  const activeCard = getActiveCard(boardState, cardId);
  const isFlagged = Boolean(activeCard?.yaml?.commandCenterFlag);

  actions.push({
    id: "card.create_follow_up",
    label: "Créer une card de suivi",
    description: "Ajoute une card après celle-ci pour continuer le travail.",
    scope: "card",
    group: CARD_ACTION_GROUP,
    kind: "create",
    run: () => {
      logToExternal("CARD_ACTION", "INFO", "card.create_follow_up triggered");
      return createFollowUpCard(executionContext);
    },
  });

  actions.push({
    id: "card.duplicate_current",
    label: "Dupliquer cette card",
    scope: "card",
    group: CARD_ACTION_GROUP,
    kind: "create",
    run: () => {
      logToExternal("CARD_ACTION", "INFO", "card.duplicate_current triggered");
      return duplicateActiveCard(executionContext);
    },
  });

  actions.push({
    id: "card.delete_current",
    label: "Supprimer cette card",
    description: "Déplace la card dans la liste des invalides (soft-delete).",
    scope: "card",
    group: CARD_ACTION_GROUP,
    run: () => {
      logToExternal("CARD_ACTION", "INFO", "card.delete_current triggered");
      deleteActiveCard(executionContext);
    },
  });

  actions.push({
    id: "card.move_next_column",
    label: "Déplacer vers la colonne suivante",
    scope: "card",
    group: CARD_ACTION_GROUP,
    run: () => {
      logToExternal(
        "CARD_ACTION",
        "INFO",
        "card.move_next_column triggered"
      );
      moveActiveCardToNeighbor(executionContext, "next");
    },
  });

  actions.push({
    id: "card.move_previous_column",
    label: "Déplacer vers la colonne précédente",
    scope: "card",
    group: CARD_ACTION_GROUP,
    run: () => {
      logToExternal(
        "CARD_ACTION",
        "INFO",
        "card.move_previous_column triggered"
      );
      moveActiveCardToNeighbor(executionContext, "previous");
    },
  });

  actions.push({
    id: "card.toggle_attention_flag",
    label: isFlagged
      ? "Retirer le flag attention"
      : "Marquer la card à suivre",
    scope: "card",
    group: CARD_ACTION_GROUP,
    run: () => {
      logToExternal(
        "CARD_ACTION",
        "INFO",
        "card.toggle_attention_flag triggered"
      );
      toggleAttentionFlag(executionContext);
    },
  });

  return actions;
}

type DomainExecutor = (params: {
  boardState: BoardState;
  ctx: BaseActionContext<"card">;
  cardId: string;
}) => BaseActionContext<"card"> | null;

type DomainExecutorWithResult = (params: {
  boardState: BoardState;
  ctx: BaseActionContext<"card">;
  cardId: string;
}) => { nextCtx: BaseActionContext<"card">; result?: CommandActionResult | null } | null;

function runCardDomainAction(
  executionContext: CommandExecutionContext,
  executor: DomainExecutor
): void {
  const gateway = executionContext.boardDomainGateway;
  if (!gateway) {
    console.warn("[CommandCenter] Domain action sans boardDomainGateway");
    return;
  }
  const cardId = resolveTargetCardId(executionContext);
  if (!cardId) {
    console.warn("[CommandCenter] Domain action sans card active/focused");
    return;
  }
  const boardState = gateway.getBoardState();
  const ctx: BaseActionContext<"card"> = {
    source: "keyboard",
    state: boardState,
  };
  const nextCtx = executor({ boardState, ctx, cardId });
  if (!nextCtx) {
    return;
  }
  gateway.updateBoardState(nextCtx.state);
}

function runCardDomainActionWithResult(
  executionContext: CommandExecutionContext,
  executor: DomainExecutorWithResult
): CommandActionResult | null {
  const gateway = executionContext.boardDomainGateway;
  if (!gateway) {
    console.warn("[CommandCenter] Domain action sans boardDomainGateway");
    return null;
  }
  const cardId = resolveTargetCardId(executionContext);
  if (!cardId) {
    console.warn("[CommandCenter] Domain action sans card active/focused");
    return null;
  }
  const boardState = gateway.getBoardState();
  const ctx: BaseActionContext<"card"> = {
    source: "keyboard",
    state: boardState,
  };
  const actionResult = executor({ boardState, ctx, cardId });
  if (!actionResult) {
    return null;
  }
  gateway.updateBoardState(actionResult.nextCtx.state);
  return actionResult.result ?? null;
}

function createFollowUpCard(
  executionContext: CommandExecutionContext
): CommandActionResult | null {
  return runCardDomainActionWithResult(executionContext, ({ boardState, ctx, cardId }) => {
    const activeCard = getActiveCard(boardState, cardId);
    const parentColumnId =
      activeCard?.columnId ?? getOrderedColumnIds(boardState)[0];

    if (!parentColumnId) {
      console.warn("[CommandCenter] create_follow_up sans colonne", {
        cardId,
      });
      return null;
    }

    const displayTitle = activeCard
      ? `Suivi · ${deriveCardTitle(activeCard)}`
      : "Nouvelle card";

    const nextCtx = runBaseAction("card", "create", ctx, {
      parentId: parentColumnId,
      position: activeCard ? { kind: "after", id: activeCard.id } : undefined,
      payload: {
        title: displayTitle,
        initialYaml: activeCard ? { followUpFrom: activeCard.id } : undefined,
      },
    });
    const createdCardId = findCreatedCardId(boardState, nextCtx.state);
    return {
      nextCtx,
      result: createdCardId
        ? buildCardResult(executionContext, nextCtx.state, createdCardId)
        : null,
    };
  });
}

function duplicateActiveCard(
  executionContext: CommandExecutionContext
): CommandActionResult | null {
  return runCardDomainActionWithResult(executionContext, ({ boardState, ctx, cardId }) => {
    const card = getActiveCard(boardState, cardId);
    if (!card) {
      console.warn("[CommandCenter] duplicate sans card active", {
        cardId,
      });
      return null;
    }

    const nextCtx = runBaseAction("card", "duplicate", ctx, {
      resourceId: card.id,
      toParentId: card.columnId,
      position: { kind: "after", id: card.id },
    });
    const createdCardId = findCreatedCardId(boardState, nextCtx.state);
    return {
      nextCtx,
      result: createdCardId
        ? buildCardResult(executionContext, nextCtx.state, createdCardId)
        : null,
    };
  });
}

function deleteActiveCard(executionContext: CommandExecutionContext): void {
  runCardDomainAction(executionContext, ({ boardState, ctx, cardId }) => {
    const card = getActiveCard(boardState, cardId);
    if (!card) {
      console.warn("[CommandCenter] delete sans card active", {
        cardId,
      });
      return null;
    }
    return runBaseAction("card", "delete", ctx, {
      resourceId: card.id,
      hardDelete: false,
    });
  });
}

function moveActiveCardToNeighbor(
  executionContext: CommandExecutionContext,
  direction: "next" | "previous"
): void {
  runCardDomainAction(executionContext, ({ boardState, ctx, cardId }) => {
    const card = getActiveCard(boardState, cardId);
    if (!card) {
      console.warn("[CommandCenter] move sans card active", { cardId });
      return null;
    }
    const offset = direction === "next" ? 1 : -1;
    const targetColumnId = findNeighborColumnId(
      boardState,
      card.columnId,
      offset
    );

    if (!targetColumnId) {
      console.warn("[CommandCenter] move sans colonne cible", {
        cardId,
        direction,
      });
      return null;
    }

    const nextCtx = runBaseAction("card", "move", ctx, {
      resourceId: card.id,
      toParentId: targetColumnId,
      position: { kind: "bottom" },
    });
    const activeElementDesc =
      typeof document === "undefined"
        ? "no-document"
        : describeDomElement(document.activeElement);
    console.log("[CommandCenter] moveActiveCardToNeighbor", {
      cardId: card.id,
      fromColumnId: card.columnId,
      toColumnId: targetColumnId,
      scope: executionContext.scope,
      activeCardId: executionContext.activeCardId ?? null,
      focusedCardId: executionContext.focusedCardId ?? null,
      activeElement: activeElementDesc,
    });
    return nextCtx;
  });
}

function toggleAttentionFlag(
  executionContext: CommandExecutionContext
): void {
  runCardDomainAction(executionContext, ({ boardState, ctx, cardId }) => {
    const card = getActiveCard(boardState, cardId);
    if (!card) {
      console.warn("[CommandCenter] toggle flag sans card active", { cardId });
      return null;
    }
    const isFlagged = Boolean(card.yaml?.commandCenterFlag);

    return runBaseAction("card", "modify", ctx, {
      resourceId: card.id,
      patch: {
        yaml: {
          commandCenterFlag: !isFlagged,
        },
      },
    });
  });
}

type BoardCard = BoardState["cards"][string];

function resolveTargetCardId(
  executionContext: CommandExecutionContext
): string | null {
  return executionContext.activeCardId ?? executionContext.focusedCardId ?? null;
}

function findCreatedCardId(
  previous: BoardState,
  next: BoardState
): string | null {
  const previousIds = new Set(Object.keys(previous.cards ?? {}));
  const nextIds = Object.keys(next.cards ?? {});
  const created = nextIds.find((cardId) => !previousIds.has(cardId));
  return created ?? null;
}

function buildCardResult(
  executionContext: CommandExecutionContext,
  boardState: BoardState,
  cardId: string
): CommandActionResult | null {
  const boardPath = executionContext.currentBoardId;
  if (!boardPath) {
    return null;
  }
  const card = boardState.cards[cardId];
  if (!card) {
    return null;
  }
  return {
    kind: "card",
    cardId: card.id,
    fsPath: card.path ?? "",
    boardPath,
  };
}

function getActiveCard(
  boardState: BoardState,
  activeCardId?: string | null
): BoardCard | null {
  if (!activeCardId) {
    return null;
  }
  return boardState.cards[activeCardId] ?? null;
}

function getOrderedColumnIds(boardState: BoardState): string[] {
  const explicit = boardState.columnsOrder ?? [];
  const columns = boardState.columns;
  if (explicit.length > 0) {
    return explicit.filter((columnId) => Boolean(columns[columnId]));
  }
  return Object.keys(columns);
}

function findNeighborColumnId(
  boardState: BoardState,
  columnId: string,
  offset: number
): string | null {
  const ordered = getOrderedColumnIds(boardState);
  const index = ordered.findIndex((entry) => entry === columnId);
  if (index === -1) {
    return null;
  }
  const targetIndex = index + offset;
  if (targetIndex < 0 || targetIndex >= ordered.length) {
    return null;
  }
  return ordered[targetIndex] ?? null;
}

function deriveCardTitle(card: BoardCard): string {
  const yaml = card.yaml ?? {};
  const titleCandidates = [yaml.title, yaml.name, yaml.label];
  for (const candidate of titleCandidates) {
    if (typeof candidate === "string" && candidate.trim().length > 0) {
      return candidate.trim();
    }
  }
  if (typeof card.content === "string" && card.content.trim().length > 0) {
    const firstLine = card.content
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line.length > 0);
    if (firstLine) {
      return firstLine;
    }
  }
  return card.id;
}

export { getCardActions };
