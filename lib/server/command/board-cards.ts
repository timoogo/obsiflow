import type { SearchableCard } from "@/command/command.types";
import { buildBranchContext, loadBoardForBranch } from "@/lib/server/board";

function resolveCardTitle(card: {
  id: string;
  content?: string | null;
  yaml?: Record<string, unknown>;
}) {
  const titleCandidates = [
    (card.yaml?.title as string | undefined) ?? null,
    (card.yaml?.name as string | undefined) ?? null,
    (card.yaml?.label as string | undefined) ?? null,
  ];

  for (const candidate of titleCandidates) {
    if (typeof candidate === "string" && candidate.trim()) {
      return candidate.trim();
    }
  }

  const firstContentLine =
    card.content
      ?.split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => Boolean(line)) ?? "";

  return firstContentLine || card.id;
}

function resolveColumnLabel(column: {
  id: string;
  settings?: Record<string, unknown>;
}) {
  const labelCandidate =
    (typeof column.settings?.label === "string" && column.settings.label) ||
    (typeof column.settings?.name === "string" && column.settings.name);

  return labelCandidate && String(labelCandidate).trim().length > 0
    ? String(labelCandidate).trim()
    : column.id;
}

async function getBoardCardsFromVault(
  projectId: string,
  boardId: string,
): Promise<SearchableCard[]> {
  console.log("[getBoardCardsFromVault] context:", { projectId, boardId });
  const branchContext = await buildBranchContext(projectId, boardId);
  const board = await loadBoardForBranch(branchContext);

  const cards = Object.values(board.cards).map((card) => {
    const column = board.columns[card.columnId];
    return {
      id: card.id,
      title: resolveCardTitle(card),
      path: card.path ?? null,
      columnName: column ? resolveColumnLabel(column) : null,
    };
  });

  console.log("[getBoardCardsFromVault] result:", cards);
  return cards;
}

export { getBoardCardsFromVault };
