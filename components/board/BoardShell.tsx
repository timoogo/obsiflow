"use client";

import { useMemo, useState, useCallback, useEffect } from "react";
import type { BoardWithContext } from "@/lib/server/board/types";
import BoardHeader from "./BoardHeader";
import BoardColumns from "./BoardColumns";
import { CardDialog } from "@/app/board/CardDialog";

type RawCard = BoardWithContext["cards"][string];
export type CardView = RawCard & {
  displayTitle: string;
  descriptionPreview: string;
};
type ColumnView = BoardWithContext["columns"][string] & {
  label: string;
  cards: CardView[];
};

export type BoardShellProps = {
  initialBoard: BoardWithContext | null;
};

function getCardTitle(card: RawCard): string {
  const titleCandidates = [
    card.yaml?.["title"],
    card.yaml?.["name"],
    card.yaml?.["label"],
  ];

  for (const candidate of titleCandidates) {
    if (typeof candidate === "string" && candidate.trim().length > 0) {
      return candidate.trim();
    }
  }

  const firstBodyLine =
    card.content
      ?.split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line.length > 0) ?? "";

  return firstBodyLine || card.id;
}

function getCardExcerpt(card: RawCard): string {
  if (!card.content) return "";
  const lines = card.content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  return lines.slice(1, 4).join(" ");
}

export default function BoardShell({ initialBoard }: BoardShellProps) {
  const [board, setBoard] = useState<BoardWithContext | null>(initialBoard);
  const [selectedCard, setSelectedCard] = useState<CardView | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isMutating, setIsMutating] = useState(false);
  const [isReloading, setIsReloading] = useState(false);

  useEffect(() => {
    setBoard(initialBoard);
  }, [initialBoard]);

  const projectId = board?.projectId ?? null;

  const columns = useMemo<ColumnView[]>(() => {
    if (!board) return [];
    const { columnsOrder = [], columns = {}, cards = {} } = board;

    const orderedIds =
      columnsOrder.length > 0 ? columnsOrder : (Object.keys(columns) as string[]);

    return orderedIds
      .map((columnId) => {
        const column = columns[columnId];
        if (!column) return null;

        const columnCards =
          (column.cardIds ?? [])
            .map((cardId) => cards[cardId])
            .filter((card): card is RawCard => Boolean(card))
            .map((card) => ({
              ...card,
              displayTitle: getCardTitle(card),
              descriptionPreview: getCardExcerpt(card),
            })) ?? [];

        const label =
          typeof column.settings?.label === "string"
            ? column.settings.label
            : typeof column.settings?.name === "string"
              ? column.settings.name
              : columnId;

        return {
          ...column,
          label,
          cards: columnCards,
        };
      })
      .filter((column): column is ColumnView => Boolean(column));
  }, [board]);

  const flatNodes = useMemo<CardView[]>(() => {
    if (!board) return [];
    return Object.values(board.cards ?? {}).map((card) => ({
      ...card,
      displayTitle: getCardTitle(card),
      descriptionPreview: getCardExcerpt(card),
    }));
  }, [board]);

  const reloadBoard = useCallback(async () => {
    if (!board) {
      throw new Error("Board not loaded");
    }
    setIsReloading(true);
    setActionError(null);
    try {
      const params = new URLSearchParams({
        projectId: board.projectId,
        branch: board.branchName,
      });
      const response = await fetch(`/api/board?${params.toString()}`, {
        cache: "no-store",
      });
      if (!response.ok) {
        throw new Error("Impossible de recharger le board");
      }
      const payload = (await response.json()) as BoardWithContext;
      setBoard(payload);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Erreur lors du rechargement";
      console.error("[Board] reload failed", error);
      setActionError(message);
      throw error;
    } finally {
      setIsReloading(false);
    }
  }, [board]);

  const mutateBoard = useCallback(
    async (endpoint: string, body: Record<string, string>) => {
      if (!projectId) throw new Error("Project not loaded");
      setIsMutating(true);
      setActionError(null);
      try {
        const response = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            projectId,
            ...body,
          }),
        });

        const payload = await response.json().catch(() => null);
        if (!response.ok || payload?.success === false) {
          throw new Error(payload?.error ?? "Une erreur est survenue");
        }

        await reloadBoard();
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Une erreur est survenue";
        console.error(`[Board] ${endpoint} failed`, error);
        setActionError(message);
        throw error;
      } finally {
        setIsMutating(false);
      }
    },
    [projectId, reloadBoard]
  );

  const handleOpenCard = useCallback((card: CardView) => {
    setSelectedCard(card);
    setIsDialogOpen(true);
  }, []);

  const handleDialogChange = useCallback((open: boolean) => {
    setIsDialogOpen(open);
    if (!open) {
      setSelectedCard(null);
    }
  }, []);

  const handleMoveCard = useCallback(
    async (card: CardView, targetColumnId: string) => {
      try {
        await mutateBoard("/api/cards/move", {
          cardPath: card.path,
          targetColumnId,
        });
        setSelectedCard((current) =>
          current && current.id === card.id ? null : current
        );
      } catch {
        // error already handled in mutateBoard
      }
    },
    [mutateBoard]
  );

  const handleDeleteCard = useCallback(
    async (card: CardView) => {
      try {
        await mutateBoard("/api/cards/delete", {
          cardPath: card.path,
        });
        setSelectedCard((current) =>
          current && current.id === card.id ? null : current
        );
      } catch {
        // error already handled in mutateBoard
      }
    },
    [mutateBoard]
  );

  return (
    <div className="flex min-h-screen flex-col">
      <BoardHeader />

      {actionError && (
        <div className="mx-4 mt-4 rounded-md border border-destructive bg-destructive/10 px-4 py-2 text-sm text-destructive">
          {actionError}
        </div>
      )}

      <BoardColumns
        columns={columns}
        flatNodes={flatNodes}
        onOpenCard={handleOpenCard}
        onMoveCard={handleMoveCard}
        onDeleteCard={handleDeleteCard}
        isBusy={isMutating || isReloading}
      />

      <CardDialog
        open={isDialogOpen}
        onOpenChange={handleDialogChange}
        card={selectedCard}
        projectId={projectId}
        onSaved={reloadBoard}
        onAddonAdded={reloadBoard}
      />
    </div>
  );
}
