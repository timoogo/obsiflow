import type { BoardColumnId, CardId } from "@/lib/vault/types";

export type CardsOrderMap = Record<BoardColumnId, CardId[]>;

export function normalizeCardsOrder(input: unknown): CardsOrderMap {
  if (!input || typeof input !== "object") {
    return {};
  }

  const entries = Object.entries(input as Record<string, unknown>);
  const normalized: CardsOrderMap = {};

  for (const [columnId, value] of entries) {
    if (typeof columnId !== "string" || !Array.isArray(value)) {
      continue;
    }
    const seen = new Set<CardId>();
    const values: CardId[] = [];
    for (const entry of value) {
      if (typeof entry !== "string") {
        continue;
      }
      if (seen.has(entry)) {
        continue;
      }
      seen.add(entry);
      values.push(entry);
    }
    normalized[columnId] = values;
  }

  return normalized;
}

export function mergeCardIdsWithOrder(
  filesystemCardIds: CardId[],
  persistedOrder: CardId[] | undefined
): CardId[] {
  const uniqueFsIds: CardId[] = [];
  const seen = new Set<CardId>();

  for (const cardId of filesystemCardIds) {
    if (typeof cardId !== "string" || seen.has(cardId)) {
      continue;
    }
    seen.add(cardId);
    uniqueFsIds.push(cardId);
  }

  const existingSet = new Set(uniqueFsIds);
  const merged: CardId[] = [];
  const mergedSet = new Set<CardId>();

  if (Array.isArray(persistedOrder)) {
    for (const cardId of persistedOrder) {
      if (!existingSet.has(cardId) || mergedSet.has(cardId)) {
        continue;
      }
      merged.push(cardId);
      mergedSet.add(cardId);
    }
  }

  const extras = uniqueFsIds.filter((cardId) => !mergedSet.has(cardId));
  extras.sort();
  merged.push(...extras);

  return merged;
}

export function moveCardInOrderMap(
  currentOrder: CardsOrderMap,
  cardId: CardId,
  fromColumnId: BoardColumnId,
  toColumnId: BoardColumnId,
  toIndex?: number | null
): CardsOrderMap {
  const nextOrder: CardsOrderMap = {};

  for (const [columnId, ids] of Object.entries(currentOrder)) {
    nextOrder[columnId] = [...ids];
  }

  if (!nextOrder[fromColumnId]) {
    nextOrder[fromColumnId] = [];
  }
  if (!nextOrder[toColumnId]) {
    nextOrder[toColumnId] = [];
  }

  nextOrder[fromColumnId] = nextOrder[fromColumnId].filter(
    (id) => id !== cardId
  );

  const targetIds = nextOrder[toColumnId].filter((id) => id !== cardId);
  const safeIndex = resolveInsertionIndex(toIndex, targetIds.length);
  targetIds.splice(safeIndex, 0, cardId);
  nextOrder[toColumnId] = targetIds;

  return nextOrder;
}

function resolveInsertionIndex(
  requestedIndex: number | null | undefined,
  length: number
): number {
  if (typeof requestedIndex !== "number" || !Number.isFinite(requestedIndex)) {
    return length;
  }
  if (requestedIndex <= 0) {
    return 0;
  }
  if (requestedIndex >= length) {
    return length;
  }
  return Math.floor(requestedIndex);
}
