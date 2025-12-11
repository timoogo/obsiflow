import type { Position } from "@/actions/actions.base";
import type {
  BoardWithContext,
  CardData,
  ColumnData,
} from "@/lib/server/board/types";
import type { InvalidCard } from "@/lib/vault/types";

export type BoardState = BoardWithContext;

export type CardCreatePayload = {
  title?: string;
  templateId?: string;
  initialYaml?: Record<string, unknown>;
  initialModules?: unknown;
};

export type CardModifyPatch = {
  title?: string;
  yaml?: Record<string, unknown>;
};

type CreateCardArgs = {
  columnId: string;
  position?: Position;
} & CardCreatePayload;

type MoveCardArgs = {
  cardId: string;
  toColumnId?: string;
  position?: Position;
};

type DuplicateCardArgs = {
  cardId: string;
  toColumnId?: string;
  position?: Position;
};

type DeleteCardArgs = {
  cardId: string;
  hardDelete: boolean;
};

type ModifyCardArgs = {
  cardId: string;
} & CardModifyPatch;

const FALLBACK_PATH_ROOT = "cards";

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function generateId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return Math.random().toString(36).slice(2, 10);
}

function timestamp(): string {
  return new Date().toISOString();
}

function cloneCard(card: CardData): CardData {
  return {
    ...card,
    yaml: { ...(card.yaml ?? {}) },
    sys: {
      ...card.sys,
      lastEditor: card.sys.lastEditor ? { ...card.sys.lastEditor } : undefined,
    },
  };
}

function removeCardId(list: string[] | undefined, cardId: string): string[] {
  if (!list || list.length === 0) {
    return [];
  }
  return list.filter((entry) => entry !== cardId);
}

function buildCardPath(column: ColumnData | undefined, cardId: string): string {
  const base =
    typeof column?.path === "string" && column.path.trim().length > 0
      ? column.path.replace(/\/+$/, "")
      : FALLBACK_PATH_ROOT;
  return `${base}/${cardId}.md`;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(value, max));
}

function resolvePositionIndex(list: string[], position?: Position): number {
  if (!position) {
    return list.length;
  }

  switch (position.kind) {
    case "top":
      return 0;
    case "bottom":
      return list.length;
    case "index":
      return clamp(position.index, 0, list.length);
    case "before": {
      const targetIndex = list.findIndex((entry) => entry === position.id);
      return targetIndex === -1 ? list.length : targetIndex;
    }
    case "after": {
      const targetIndex = list.findIndex((entry) => entry === position.id);
      return targetIndex === -1
        ? list.length
        : clamp(targetIndex + 1, 0, list.length);
    }
    default:
      return list.length;
  }
}

function insertCardId(
  list: string[],
  cardId: string,
  position?: Position
): string[] {
  const next = [...list];
  const index = resolvePositionIndex(next, position);
  next.splice(index, 0, cardId);
  return next;
}

export function createCardPure(
  state: BoardState,
  args: CreateCardArgs
): BoardState {
  const column = state.columns[args.columnId];
  if (!column) {
    throw new Error(`Column '${args.columnId}' not found while creating card.`);
  }

  const now = timestamp();
  const cardId = generateId();
  const yaml = isPlainObject(args.initialYaml) ? { ...args.initialYaml } : {};

  if (typeof args.title === "string" && args.title.trim().length > 0) {
    yaml.title = args.title;
  }
  if (
    typeof args.templateId === "string" &&
    args.templateId.trim().length > 0
  ) {
    yaml.templateId = args.templateId;
  }
  if (args.initialModules !== undefined) {
    yaml.modules = args.initialModules;
  }

  const newCard: CardData = {
    id: cardId,
    columnId: column.id,
    path: buildCardPath(column, cardId),
    yaml,
    sys: {
      id: cardId,
      createdAt: now,
      updatedAt: now,
      lastColumn: column.id,
      lastEditor: {
        source: "ui",
        at: now,
      },
    },
    content: "",
    corrected: false,
  };

  const nextColumns = {
    ...state.columns,
    [column.id]: {
      ...column,
      cardIds: insertCardId(column.cardIds ?? [], cardId, args.position),
    },
  };

  return {
    ...state,
    cards: {
      ...state.cards,
      [cardId]: newCard,
    },
    columns: nextColumns,
  };
}

export function moveCardPure(
  state: BoardState,
  args: MoveCardArgs
): BoardState {
  const card = state.cards[args.cardId];
  if (!card) {
    throw new Error(`Card '${args.cardId}' not found while moving.`);
  }

  const sourceColumn = state.columns[card.columnId];
  if (!sourceColumn) {
    throw new Error(
      `Source column '${card.columnId}' not found for card '${card.id}'.`
    );
  }

  const destinationColumnId = args.toColumnId ?? card.columnId;
  const destinationColumn = state.columns[destinationColumnId];
  if (!destinationColumn) {
    throw new Error(`Destination column '${destinationColumnId}' not found.`);
  }

  const cleanedSourceIds = removeCardId(sourceColumn.cardIds, card.id);

  const nextColumns = {
    ...state.columns,
    [sourceColumn.id]: {
      ...sourceColumn,
      cardIds: cleanedSourceIds,
    },
  };

  const baseDestinationIds =
    destinationColumnId === sourceColumn.id
      ? cleanedSourceIds
      : destinationColumn.cardIds ?? [];

  const destinationIds = insertCardId(
    baseDestinationIds,
    card.id,
    args.position
  );

  nextColumns[destinationColumn.id] = {
    ...destinationColumn,
    cardIds: destinationIds,
  };

  const now = timestamp();
  const updatedCard: CardData = {
    ...card,
    columnId: destinationColumnId,
    path:
      destinationColumnId === sourceColumn.id
        ? card.path
        : buildCardPath(destinationColumn, card.id),
    sys: {
      ...card.sys,
      updatedAt: now,
      lastColumn: destinationColumnId,
      lastEditor: {
        source: "ui",
        at: now,
      },
    },
  };

  return {
    ...state,
    cards: {
      ...state.cards,
      [card.id]: updatedCard,
    },
    columns: nextColumns,
  };
}

export function duplicateCardPure(
  state: BoardState,
  args: DuplicateCardArgs
): BoardState {
  const sourceCard = state.cards[args.cardId];
  if (!sourceCard) {
    throw new Error(`Card '${args.cardId}' not found while duplicating.`);
  }

  const destinationColumnId = args.toColumnId ?? sourceCard.columnId;
  const destinationColumn = state.columns[destinationColumnId];
  if (!destinationColumn) {
    throw new Error(
      `Destination column '${destinationColumnId}' not found for duplication.`
    );
  }

  const newCardId = generateId();
  const now = timestamp();
  const duplicatedCard: CardData = {
    ...cloneCard(sourceCard),
    id: newCardId,
    columnId: destinationColumn.id,
    path: buildCardPath(destinationColumn, newCardId),
    sys: {
      ...sourceCard.sys,
      id: newCardId,
      createdAt: now,
      updatedAt: now,
      lastColumn: destinationColumn.id,
      lastEditor: {
        source: "ui",
        at: now,
      },
    },
  };

  const nextDestinationIds = insertCardId(
    destinationColumn.cardIds ?? [],
    newCardId,
    args.position
  );

  return {
    ...state,
    cards: {
      ...state.cards,
      [newCardId]: duplicatedCard,
    },
    columns: {
      ...state.columns,
      [destinationColumn.id]: {
        ...destinationColumn,
        cardIds: nextDestinationIds,
      },
    },
  };
}

export function deleteCardPure(
  state: BoardState,
  args: DeleteCardArgs
): BoardState {
  const card = state.cards[args.cardId];
  if (!card) {
    throw new Error(`Card '${args.cardId}' not found while deleting.`);
  }

  const column = state.columns[card.columnId];
  if (!column) {
    throw new Error(
      `Column '${card.columnId}' not found while deleting card '${card.id}'.`
    );
  }

  const nextColumns = {
    ...state.columns,
    [column.id]: {
      ...column,
      cardIds: removeCardId(column.cardIds, card.id),
    },
  };

  const { [card.id]: _removed, ...remainingCards } = state.cards;

  let invalidCards: InvalidCard[] = state.invalidCards;
  if (!args.hardDelete) {
    const nextInvalid: InvalidCard = {
      path: card.path,
      trace: {
        from: card.path,
        date: timestamp(),
        reason: ["soft-delete"],
      },
      rawYaml: card.yaml,
    };
    invalidCards = [...state.invalidCards, nextInvalid];
  }

  return {
    ...state,
    cards: remainingCards,
    columns: nextColumns,
    invalidCards,
  };
}

export function modifyCardPure(
  state: BoardState,
  args: ModifyCardArgs
): BoardState {
  const card = state.cards[args.cardId];
  if (!card) {
    throw new Error(`Card '${args.cardId}' not found while modifying.`);
  }

  let nextYaml = card.yaml ?? {};
  if (isPlainObject(args.yaml)) {
    nextYaml = {
      ...nextYaml,
      ...args.yaml,
    };
  }

  if (typeof args.title === "string") {
    nextYaml = {
      ...nextYaml,
      title: args.title,
    };
  }

  const now = timestamp();
  const updatedCard: CardData = {
    ...card,
    yaml: nextYaml,
    sys: {
      ...card.sys,
      updatedAt: now,
      lastEditor: {
        source: "ui",
        at: now,
      },
    },
  };

  return {
    ...state,
    cards: {
      ...state.cards,
      [card.id]: updatedCard,
    },
  };
}
