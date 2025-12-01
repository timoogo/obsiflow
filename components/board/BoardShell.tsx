"use client";

import { useMemo, useState, useCallback, useEffect, useRef } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { BoardWithContext } from "@/lib/server/board/types";
import { descriptorToIdentifier, descriptorToQuery } from "@/lib/obsiflow/board.identity";
import BoardHeader from "./BoardHeader";
import BoardColumns from "./BoardColumns";
import { CardDialog } from "@/app/board/CardDialog";
import { CreateCardFromTemplateDialog, type TemplateCreationResult } from "./CreateCardFromTemplateDialog";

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
  requestedCardId?: string | null;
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

export default function BoardShell({ initialBoard, requestedCardId }: BoardShellProps) {
  const [board, setBoard] = useState<BoardWithContext | null>(initialBoard);
  const [selectedCard, setSelectedCard] = useState<CardView | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isMutating, setIsMutating] = useState(false);
  const [isReloading, setIsReloading] = useState(false);
  const autoOpenCardIdRef = useRef<string | null>(null);
  const [createDialogState, setCreateDialogState] = useState<{
    open: boolean;
    columnId: string | null;
  }>({ open: false, columnId: null });
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const repoPath = board?.repoPath ?? null;

  useEffect(() => {
    setBoard(initialBoard);
  }, [initialBoard]);

  const descriptor = board?.descriptor ?? null;
  const projectId = descriptor?.projectId ?? null;
  const branchName = descriptor?.branchName ?? null;
  const boardIdentifier = descriptor ? descriptorToIdentifier(descriptor) : null;

  const updateQueryParams = useCallback(
    (patch: Record<string, string | null>, options?: { replace?: boolean }) => {
      if (!pathname) return;
      const params = new URLSearchParams(searchParams.toString());
      Object.entries(patch).forEach(([key, value]) => {
        if (value === null || value === undefined || value === "") {
          params.delete(key);
        } else {
          params.set(key, value);
        }
      });
      const query = params.toString();
      const url = query ? `${pathname}?${query}` : pathname;
      if (options?.replace) {
        router.replace(url);
      } else {
        router.push(url);
      }
    },
    [pathname, router, searchParams],
  );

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

  const openCardPathInObsidian = useCallback(
    (relativePath?: string | null) => {
      if (!relativePath || !repoPath || typeof window === "undefined") {
        return;
      }
  
      const sanitizedRoot = repoPath.replace(/\/+$/, "");
      const sanitizedRelative = relativePath.replace(/^\/+/, "");
  
      const targetPath = `${sanitizedRoot}/${sanitizedRelative}`;
      const url = `obsidian://open?path=${encodeURIComponent(targetPath)}`;
  
      // Important : ne PAS utiliser window.open(url)
      window.location.href = url;
    },
    [repoPath],
  );
  

  const reloadBoard = useCallback(async () => {
    if (!descriptor) {
      console.warn("[BoardShell] reloadBoard without descriptor");
      return;
    }
    setIsReloading(true);
    setActionError(null);
    try {
      const params = descriptorToQuery(descriptor);
      const response = await fetch(`/api/board?${params.toString()}`, {
        cache: "no-store",
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload) {
        const reason =
          payload && typeof payload === "object" && "error" in payload
            ? (payload as { error?: string }).error
            : null;
        throw new Error(reason ?? "Impossible de recharger le board");
      }
      setBoard(payload as BoardWithContext);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Erreur lors du rechargement";
      console.error("[Board] reload failed", error);
      setActionError(message);
      throw error;
    } finally {
      setIsReloading(false);
    }
  }, [descriptor]);

  const mutateBoard = useCallback(
    async (endpoint: string, body: Record<string, unknown>) => {
      if (!descriptor) {
        throw new Error("Board descriptor is missing");
      }
      setIsMutating(true);
      setActionError(null);
      try {
        const response = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            projectId: descriptor.projectId,
            branch: descriptor.branchName,
            mode: descriptor.mode,
            slug: descriptor.slug,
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
    [descriptor, reloadBoard]
  );

  const openCard = useCallback(
    (card: CardView, shouldUpdateUrl: boolean) => {
      setSelectedCard(card);
      setIsDialogOpen(true);
      if (!shouldUpdateUrl) {
        return;
      }
      if (!projectId || !branchName) {
        return;
      }
      updateQueryParams({
        projectId,
        branch: branchName,
        card: card.id,
      });
    },
    [branchName, projectId, updateQueryParams],
  );

  const handleOpenCard = useCallback(
    (card: CardView) => {
      openCard(card, true);
    },
    [openCard],
  );

  const handleDialogChange = useCallback(
    (open: boolean) => {
      setIsDialogOpen(open);
      if (!open) {
        setSelectedCard(null);
        updateQueryParams(
          {
            card: null,
          },
          { replace: true },
        );
      }
    },
    [updateQueryParams],
  );

  useEffect(() => {
    if (!requestedCardId) {
      autoOpenCardIdRef.current = null;
      return;
    }
    if (autoOpenCardIdRef.current === requestedCardId) {
      return;
    }
    const targetCard = flatNodes.find((card) => card.id === requestedCardId);
    if (targetCard) {
      autoOpenCardIdRef.current = requestedCardId;
      openCard(targetCard, false);
    }
  }, [requestedCardId, flatNodes, openCard]);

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

  const openCreateDialog = useCallback((columnId?: string | null) => {
    setCreateDialogState({ open: true, columnId: columnId ?? null });
  }, []);

  const handleCreateCardInColumn = useCallback(
    (columnId: string) => {
      openCreateDialog(columnId);
    },
    [openCreateDialog]
  );

  const handleTemplateCreate = useCallback(
    async ({
      columnId,
      templateId,
      variables,
    }: {
      columnId: string;
      templateId: string;
      variables: Record<string, unknown>;
    }): Promise<TemplateCreationResult> => {
      if (!descriptor) {
        throw new Error("Board descriptor manquant");
      }
      const response = await fetch("/api/cards/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: descriptor.projectId,
          branch: descriptor.branchName,
          mode: descriptor.mode,
          slug: descriptor.slug,
          columnId,
          templateId,
          variables: variables ?? {},
        }),
      });
      const payload = await response.json().catch(() => null);
      if (
        !response.ok ||
        payload?.success === false ||
        !payload?.cardId ||
        !payload?.columnId ||
        !payload?.path
      ) {
        throw new Error(
          payload?.error ?? "Impossible de créer la card depuis le template."
        );
      }
      await reloadBoard();
      return {
        cardId: payload.cardId as string,
        columnId: payload.columnId as string,
        path: payload.path as string,
      };
    },
    [descriptor, reloadBoard]
  );

  const handleTemplateCardCreated = useCallback(
    (result: TemplateCreationResult) => {
      if (typeof window === "undefined" || !descriptor) return;
      const boardId = descriptorToIdentifier(descriptor);
      window.dispatchEvent(
        new CustomEvent("obsiflow:command-card-request", {
          detail: {
            projectId: descriptor.projectId,
            boardId,
            cardId: result.cardId,
          },
        })
      );
    },
    [descriptor]
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleReloadRequest = () => {
      void reloadBoard().catch((error) =>
        console.error("[BoardShell] reload request failed", error)
      );
    };
    const handleCreateRequest = (event: Event) => {
      const detail = (event as CustomEvent<{ columnId?: string | null }>).detail;
      openCreateDialog(detail?.columnId ?? null);
    };
    window.addEventListener("obsiflow:board-reload-request", handleReloadRequest);
    window.addEventListener("obsiflow:create-card-request", handleCreateRequest);
    return () => {
      window.removeEventListener(
        "obsiflow:board-reload-request",
        handleReloadRequest
      );
      window.removeEventListener(
        "obsiflow:create-card-request",
        handleCreateRequest
      );
    };
  }, [descriptor, openCreateDialog, reloadBoard]);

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
        onOpenInObsidian={(card) => openCardPathInObsidian(card.path)}
        onColumnCreateCard={handleCreateCardInColumn}
        isBusy={isMutating || isReloading}
      />

      <CardDialog
        open={isDialogOpen}
        onOpenChange={handleDialogChange}
        card={selectedCard}
        projectId={projectId}
        relativePath={selectedCard?.path ?? null}
        boardId={boardIdentifier}
        descriptor={descriptor ?? null}
        onSaved={reloadBoard}
        onOpenInObsidian={
          selectedCard?.path
            ? () => openCardPathInObsidian(selectedCard.path)
            : undefined
        }
      />
      <CreateCardFromTemplateDialog
        open={createDialogState.open}
        onOpenChange={(nextOpen) => {
          setCreateDialogState((current) => ({
            open: nextOpen,
            columnId: nextOpen ? current.columnId : null,
          }));
        }}
        descriptor={descriptor ?? null}
        columnId={createDialogState.columnId}
        onCreate={handleTemplateCreate}
        onCardCreated={handleTemplateCardCreated}
      />
    </div>
  );
}
