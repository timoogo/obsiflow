"use client";

import { parseModulesFromCard } from "@/app/board/card-modules.logic";
import { CardDialog } from "@/app/board/CardDialog";
import { useCommandFocusController } from "@/app/shared/command-focus.controller";
import {
  type CommandScopeShortcutMap,
  useCommandScopeShortcuts,
} from "@/app/shared/command-shortcut.router";
import { getCardPreviewFromModules } from "@/lib/card/card-preview";
import { logToExternal } from "@/lib/logging/external-logger";
import {
  descriptorToIdentifier,
  descriptorToQuery,
} from "@/lib/obsiflow/board.identity";
import type { BoardWithContext } from "@/lib/server/board/types";
import { useCommandCenterStore } from "@/store/command-center.store";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import BoardColumns from "./BoardColumns";
import BoardHeader from "./BoardHeader";
import {
  CreateCardFromTemplateDialog,
  type TemplateCreationResult,
} from "./CreateCardFromTemplateDialog";

type RawCard = BoardWithContext["cards"][string];
export type CardView = RawCard & {
  displayTitle: string;
  previewText: string;
};
type ColumnView = BoardWithContext["columns"][string] & {
  label: string;
  cards: CardView[];
};

const BOARD_SCOPE_ID = "board-cards";

export type BoardShellProps = {
  initialBoard: BoardWithContext | null;
  requestedCardId?: string | null;
  requestedCardAutoFocus?: boolean;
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

function getCardPreview(card: RawCard): string {
  const modules = parseModulesFromCard(card);
  return getCardPreviewFromModules(modules);
}

export default function BoardShell({
  initialBoard,
  requestedCardId,
  requestedCardAutoFocus = false,
}: BoardShellProps) {
  const [board, setBoard] = useState<BoardWithContext | null>(initialBoard);
  const [selectedCard, setSelectedCard] = useState<CardView | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [autoFocusCardId, setAutoFocusCardId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isMutating, setIsMutating] = useState(false);
  const [isReloading, setIsReloading] = useState(false);
  const autoOpenCardIdRef = useRef<string | null>(null);
  const boardStateRef = useRef<BoardWithContext | null>(initialBoard);
  const cardPositionRef = useRef<
    Map<string, { columnId: string; columnIndex: number; cardIndex: number }>
  >(new Map());
  const columnStructureRef = useRef<Array<{ id: string; cards: string[] }>>([]);
  const activeParticipantRef = useRef<string | null>(null);
  const [createDialogState, setCreateDialogState] = useState<{
    open: boolean;
    columnId: string | null;
    source: "command" | "context" | null;
    requestId: string | null;
  }>({ open: false, columnId: null, source: null, requestId: null });
  const createDialogResolvedRef = useRef(false);

  const generateRequestId = useCallback(() => {
    if (
      typeof crypto !== "undefined" &&
      typeof crypto.randomUUID === "function"
    ) {
      return crypto.randomUUID();
    }
    return Math.random().toString(36).slice(2, 10);
  }, []);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const setFocusedCard = useCommandCenterStore((state) => state.setFocusedCard);
  const setCardContext = useCommandCenterStore((state) => state.setCardContext);
  const registerBoardDomainGateway = useCommandCenterStore(
    (state) => state.registerBoardDomainGateway
  );
  const activeCardId = useCommandCenterStore((state) => state.activeCardId);
  const focusedCardId = useCommandCenterStore((state) => state.focusedCardId);
  const {
    activeScope,
    activeParticipantId,
    setActiveScope,
    setActiveParticipant,
    registerNavigationHandlers,
  } = useCommandFocusController();

  useEffect(() => {
    activeParticipantRef.current = activeParticipantId ?? null;
  }, [activeParticipantId]);

  useEffect(() => {
    setBoard(initialBoard);
  }, [initialBoard]);

  useEffect(() => {
    boardStateRef.current = board;
  }, [board]);

  useEffect(() => {
    const gateway = {
      getBoardState: () => {
        const current = boardStateRef.current;
        if (!current) {
          throw new Error("Board state unavailable");
        }
        return current;
      },
      updateBoardState: (next: BoardWithContext) => {
        boardStateRef.current = next;
        setBoard(next);
        logToExternal(
          "BOARD_DOMAIN",
          "DEBUG",
          `BoardDomainGateway updateBoardState applied (cardCount=${
            Object.keys(next.cards ?? {}).length
          })`
        );
      },
    };
    registerBoardDomainGateway(gateway);
    return () => {
      registerBoardDomainGateway(undefined);
    };
  }, [registerBoardDomainGateway]);

  const descriptor = board?.descriptor ?? null;
  const projectId = descriptor?.projectId ?? null;
  const branchName = descriptor?.branchName ?? null;
  const boardIdentifier = descriptor
    ? descriptorToIdentifier(descriptor)
    : null;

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
    [pathname, router, searchParams]
  );

  const columns = useMemo<ColumnView[]>(() => {
    if (!board) return [];
    const { columnsOrder = [], columns = {}, cards = {} } = board;

    const orderedIds =
      columnsOrder.length > 0
        ? columnsOrder
        : (Object.keys(columns) as string[]);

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
              previewText: getCardPreview(card),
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

  useEffect(() => {
    const positions = new Map<
      string,
      { columnId: string; columnIndex: number; cardIndex: number }
    >();
    const structure = columns.map((column, columnIndex) => {
      const cardIds = column.cards.map((card, cardIndex) => {
        positions.set(card.id, { columnId: column.id, columnIndex, cardIndex });
        return card.id;
      });
      return { id: column.id, cards: cardIds };
    });
    cardPositionRef.current = positions;
    columnStructureRef.current = structure;
  }, [columns]);

  const flatNodes = useMemo<CardView[]>(() => {
    if (!board) return [];
    return Object.values(board.cards ?? {}).map((card) => ({
      ...card,
      displayTitle: getCardTitle(card),
      previewText: getCardPreview(card),
    }));
  }, [board]);

  const cardIndexMap = useMemo(() => {
    const map = new Map<string, { card: CardView; columnIndex: number }>();
    columns.forEach((column, columnIndex) => {
      column.cards.forEach((card) => {
        map.set(card.id, { card, columnIndex });
      });
    });
    return map;
  }, [columns]);

  useEffect(() => {
    if (isDialogOpen) {
      console.log("[Scopes] Board -> dialog open, skip activation", {
        scopeId: BOARD_SCOPE_ID,
      });
      return;
    }
    if (!columns.length) {
      console.log("[Scopes] Board -> no columns available", {
        scopeId: BOARD_SCOPE_ID,
      });
      return;
    }
    console.log("[Scopes] Board -> activate", { scopeId: BOARD_SCOPE_ID });
    setActiveScope(BOARD_SCOPE_ID);
  }, [columns.length, isDialogOpen, setActiveScope]);

  useEffect(() => {
    if (isDialogOpen) {
      return;
    }
    const targetCardId = focusedCardId ?? activeCardId;
    if (!targetCardId) {
      return;
    }
    if (!cardIndexMap.has(targetCardId)) {
      return;
    }
    setActiveScope(BOARD_SCOPE_ID);
    setActiveParticipant(BOARD_SCOPE_ID, targetCardId);
  }, [
    activeCardId,
    focusedCardId,
    cardIndexMap,
    isDialogOpen,
    setActiveParticipant,
    setActiveScope,
  ]);

  const openCardInObsidian = useCallback(
    async (relativePath?: string | null) => {
      if (!projectId || !relativePath) {
        return;
      }
      const sanitizedPath = relativePath.trim();
      if (!sanitizedPath) {
        return;
      }
      try {
        const response = await fetch("/api/obsidian/open-card", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            projectId,
            relativePath: sanitizedPath,
          }),
        });
        if (!response.ok) {
          const payload = await response.json().catch(() => null);
          const message =
            payload && typeof payload === "object" && "error" in payload
              ? (payload as { error?: string }).error ?? "Unknown error"
              : "Unknown error";
          console.error("[BoardShell] openCardInObsidian failed", message);
        }
      } catch (error) {
        console.error("[BoardShell] openCardInObsidian error", error);
      }
    },
    [projectId]
  );

  const reloadBoard = useCallback(async () => {
    if (!descriptor) {
      console.warn("[BoardShell] reloadBoard without descriptor");
      return;
    }
    setIsReloading(true);
    setActionError(null);
    const startedAt =
      typeof performance !== "undefined" ? performance.now() : Date.now();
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
      const finishedAt =
        typeof performance !== "undefined" ? performance.now() : Date.now();
      const duration = Math.max(0, Math.round(finishedAt - startedAt));
      logToExternal("BOARD_LOAD", "DEBUG", `board reloaded in ${duration}ms`);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Erreur lors du rechargement";
      console.error("[Board] reload failed", error);
      setActionError(message);
      logToExternal("BOARD_LOAD", "WARN", `Failed to reload board: ${message}`);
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
        logToExternal(
          "BOARD_MUTATION",
          "WARN",
          `${endpoint} failed: ${message}`
        );
        throw error;
      } finally {
        setIsMutating(false);
      }
    },
    [descriptor, reloadBoard]
  );

  const scrollCardIntoView = useCallback((cardId: string) => {
    if (typeof document === "undefined") {
      return;
    }
    const node = document.querySelector<HTMLElement>(
      `[data-card-id="${cardId}"]`
    );
    if (!node) {
      return;
    }
    node.scrollIntoView({
      behavior: "smooth",
      block: "center",
      inline: "center",
    });
  }, []);

  const openCard = useCallback(
    (
      card: CardView,
      shouldUpdateUrl: boolean,
      options?: { autoFocus?: boolean; scrollToCard?: boolean }
    ) => {
      setSelectedCard(card);
      setIsDialogOpen(true);
      setAutoFocusCardId(options?.autoFocus ? card.id : null);
      if (options?.scrollToCard) {
        scrollCardIntoView(card.id);
      }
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
    [branchName, projectId, scrollCardIntoView, updateQueryParams]
  );

  const focusCardForCommands = useCallback(
    (cardId: string) => {
      setFocusedCard(cardId);
      if (projectId && boardIdentifier) {
        setCardContext(projectId, boardIdentifier, cardId);
      }
    },
    [boardIdentifier, projectId, setCardContext, setFocusedCard]
  );

  const handleVerticalNavigation = useCallback(
    (direction: -1 | 1) => {
      const activeId = activeParticipantRef.current;
      if (!activeId) {
        return false;
      }
      const metadata = cardPositionRef.current.get(activeId);
      if (!metadata) {
        return false;
      }
      const columnStructure = columnStructureRef.current[metadata.columnIndex];
      if (!columnStructure || columnStructure.cards.length === 0) {
        return false;
      }
      const targetIndex = Math.min(
        columnStructure.cards.length - 1,
        Math.max(0, metadata.cardIndex + direction)
      );
      if (
        targetIndex === metadata.cardIndex ||
        targetIndex < 0 ||
        targetIndex >= columnStructure.cards.length
      ) {
        return false;
      }
      const targetCardId = columnStructure.cards[targetIndex];
      if (!targetCardId) {
        return false;
      }
      console.log("[Board] arrow nav", direction === 1 ? "down" : "up");
      setActiveParticipant(BOARD_SCOPE_ID, targetCardId);
      return true;
    },
    [setActiveParticipant]
  );

  const handleHorizontalNavigation = useCallback(
    (direction: -1 | 1) => {
      const activeId = activeParticipantRef.current;
      if (!activeId) {
        return false;
      }
      const metadata = cardPositionRef.current.get(activeId);
      if (!metadata) {
        return false;
      }
      const structures = columnStructureRef.current;
      let targetColumnIndex = metadata.columnIndex + direction;
      while (targetColumnIndex >= 0 && targetColumnIndex < structures.length) {
        const candidate = structures[targetColumnIndex];
        if (candidate && candidate.cards.length > 0) {
          const targetCardIndex = Math.min(
            candidate.cards.length - 1,
            metadata.cardIndex
          );
          const targetCardId = candidate.cards[targetCardIndex];
          if (targetCardId) {
            console.log(
              "[Board] arrow nav",
              direction === 1 ? "right" : "left"
            );
            setActiveParticipant(BOARD_SCOPE_ID, targetCardId);
            return true;
          }
        }
        targetColumnIndex += direction;
      }
      return false;
    },
    [setActiveParticipant]
  );

  useEffect(() => {
    return registerNavigationHandlers(BOARD_SCOPE_ID, {
      vertical: handleVerticalNavigation,
      horizontal: handleHorizontalNavigation,
    });
  }, [
    handleHorizontalNavigation,
    handleVerticalNavigation,
    registerNavigationHandlers,
  ]);

  useEffect(() => {
    if (activeScope !== BOARD_SCOPE_ID) {
      return;
    }
    if (!activeParticipantId) {
      return;
    }
    if (!cardIndexMap.has(activeParticipantId)) {
      return;
    }
    focusCardForCommands(activeParticipantId);
  }, [activeParticipantId, activeScope, cardIndexMap, focusCardForCommands]);

  const handleOpenCard = useCallback(
    (card: CardView) => {
      focusCardForCommands(card.id);
      openCard(card, true);
    },
    [focusCardForCommands, openCard]
  );

  const handleDialogChange = useCallback(
    (open: boolean) => {
      setIsDialogOpen(open);
      if (!open) {
        setSelectedCard(null);
        setAutoFocusCardId(null);
        updateQueryParams(
          {
            card: null,
          },
          { replace: true }
        );
      }
    },
    [updateQueryParams]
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
      focusCardForCommands(targetCard.id);
      openCard(targetCard, false, {
        autoFocus: requestedCardAutoFocus,
        scrollToCard: requestedCardAutoFocus,
      });
    }
  }, [
    requestedCardAutoFocus,
    requestedCardId,
    flatNodes,
    openCard,
    focusCardForCommands,
  ]);

  const handleMoveCard = useCallback(
    async (
      card: CardView,
      targetColumnId: string,
      source: "context_menu" | "command_palette" = "context_menu"
    ) => {
      try {
        focusCardForCommands(card.id);
        logToExternal(
          "BOARD_ACTION",
          "INFO",
          `move_card (source=${source}) id=${card.id} from=${card.columnId} to=${targetColumnId}`
        );
        await mutateBoard("/api/cards/move", {
          cardPath: card.path,
          targetColumnId,
        });
        logToExternal(
          "MOVE_CARD",
          "INFO",
          `Move requested for ${card.id} (${card.columnId} -> ${targetColumnId}) succeeded`
        );
        setSelectedCard((current) =>
          current && current.id === card.id
            ? source === "command_palette"
              ? { ...current, columnId: targetColumnId }
              : null
            : current
        );
      } catch {
        // error already handled in mutateBoard
      }
    },
    [focusCardForCommands, mutateBoard]
  );

  const handleDeleteCard = useCallback(
    async (card: CardView) => {
      try {
        focusCardForCommands(card.id);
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
    [focusCardForCommands, mutateBoard]
  );

  const openCreateDialog = useCallback(
    (
      columnId?: string | null,
      options?: { source?: "command" | "context"; requestId?: string | null }
    ) => {
      createDialogResolvedRef.current = false;
      const source = options?.source ?? null;
      const requestId =
        source === "command"
          ? options?.requestId ?? generateRequestId()
          : options?.requestId ?? null;
      setCreateDialogState({
        open: true,
        columnId: columnId ?? null,
        source,
        requestId,
      });
    },
    [generateRequestId]
  );
  const handleCardFocus = useCallback(
    (card: CardView) => {
      focusCardForCommands(card.id);
    },
    [focusCardForCommands]
  );

  const handleCreateCardInColumn = useCallback(
    (columnId: string) => {
      openCreateDialog(columnId, { source: "context", requestId: null });
    },
    [openCreateDialog]
  );

  const getCardFromBoardState = useCallback((cardId: string) => {
    const current = boardStateRef.current;
    return current?.cards?.[cardId] ?? null;
  }, []);

  const findCardByPath = useCallback((cardPath?: string | null) => {
    if (!cardPath) return null;
    const current = boardStateRef.current;
    if (!current) return null;
    return (
      Object.values(current.cards ?? {}).find(
        (entry) => entry.path === cardPath
      ) ?? null
    );
  }, []);

  const waitForCardInBoardState = useCallback(
    async (cardId: string, cardPath?: string | null) => {
      const findNow = () => getCardFromBoardState(cardId);
      let card = findNow();
      if (card) return card;
      if (typeof window === "undefined") {
        return cardPath ? findCardByPath(cardPath) : null;
      }
      for (let attempt = 0; attempt < 3; attempt += 1) {
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => resolve())
        );
        card = findNow();
        if (card) return card;
      }
      return cardPath ? findCardByPath(cardPath) : null;
    },
    [findCardByPath, getCardFromBoardState]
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
      console.log("[Create] created", {
        cardId: payload.cardId,
        path: payload.path,
      });
      await reloadBoard();
      const createdCard = await waitForCardInBoardState(
        payload.cardId as string,
        payload.path as string
      );
      console.log("[Create] board has card?", Boolean(createdCard));

      return {
        cardId: payload.cardId as string,
        columnId: payload.columnId as string,
        path: payload.path as string,
      };
    },
    [descriptor, reloadBoard, waitForCardInBoardState]
  );

  const handleTemplateCardCreated = useCallback(
    (result: TemplateCreationResult) => {
      if (typeof window === "undefined" || !descriptor) return;

      createDialogResolvedRef.current = true;

      const boardId = descriptorToIdentifier(descriptor);

      // 1) resolve pour le flow "command" (waitForCreateCardResult)
      if (createDialogState.source === "command") {
        if (createDialogState.requestId) {
          window.dispatchEvent(
            new CustomEvent("obsiflow:command-create-card-resolved", {
              detail: {
                requestId: createDialogState.requestId,
                cardId: result.cardId,
                fsPath: result.path,
                boardPath: boardId,
              },
            })
          );
        } else {
          console.warn(
            "[BoardShell] Missing requestId for command-driven create dialog"
          );
        }
      }

      // 2) ouverture locale (no event, no parent prop)
      void (async () => {
        const raw = await waitForCardInBoardState(result.cardId, result.path);
        if (!raw) {
          console.warn("[BoardShell] created card not found in board state", {
            cardId: result.cardId,
            path: result.path,
            hasBoard: Boolean(boardStateRef.current),
          });
          return;
        }

        const cardView: CardView = {
          ...raw,
          displayTitle: getCardTitle(raw),
          previewText: getCardPreview(raw),
        };

        console.log("[Create] opening", result.cardId);
        focusCardForCommands(cardView.id);
        openCard(cardView, false, { autoFocus: true, scrollToCard: true });
      })();
    },
    [
      createDialogState.requestId,
      createDialogState.source,
      descriptor,
      focusCardForCommands,
      openCard,
      waitForCardInBoardState,
    ]
  );

  const boardScopeShortcuts = useMemo<CommandScopeShortcutMap>(() => {
    const getCardEntry = (cardId: string | null) => {
      if (!cardId) return null;
      return cardIndexMap.get(cardId) ?? null;
    };
    return {
      "delete-current": ({ activeParticipantId }) => {
        const entry = getCardEntry(activeParticipantId);
        if (!entry) {
          return false;
        }
        void handleDeleteCard(entry.card);
        return true;
      },
    };
  }, [cardIndexMap, handleDeleteCard]);
  useCommandScopeShortcuts(BOARD_SCOPE_ID, boardScopeShortcuts);
  useEffect(() => {
    console.log("[Shortcuts] Board register", {
      scopeId: BOARD_SCOPE_ID,
      actions: Object.keys(boardScopeShortcuts),
    });
  }, [boardScopeShortcuts]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleReloadRequest = () => {
      void reloadBoard().catch((error) =>
        console.error("[BoardShell] reload request failed", error)
      );
    };
    const handleCreateRequest = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          columnId?: string | null;
          source?: "command" | "context";
          requestId?: string;
        }>
      ).detail;
      openCreateDialog(detail?.columnId ?? null, {
        source: detail?.source ?? "command",
        requestId: detail?.requestId ?? null,
      });
    };
    window.addEventListener(
      "obsiflow:board-reload-request",
      handleReloadRequest
    );
    window.addEventListener(
      "obsiflow:create-card-request",
      handleCreateRequest
    );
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

  useEffect(() => {
    if (typeof window === "undefined") return;
    const boardIdentifier = descriptor
      ? descriptorToIdentifier(descriptor)
      : null;
    const handler = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          projectId?: string;
          boardId?: string;
          cardId?: string;
          targetColumnId?: string;
        }>
      ).detail;
      if (!detail || !board || !detail.cardId || !detail.targetColumnId) {
        return;
      }
      if (
        detail.projectId &&
        descriptor &&
        detail.projectId !== descriptor.projectId
      ) {
        return;
      }
      if (
        detail.boardId &&
        boardIdentifier &&
        detail.boardId !== boardIdentifier
      ) {
        return;
      }
      const rawCard = board.cards?.[detail.cardId];
      if (!rawCard) {
        logToExternal(
          "BOARD_ACTION",
          "WARN",
          `move_card request for unknown card ${detail.cardId}`
        );
        return;
      }
      const cardView: CardView = {
        ...rawCard,
        displayTitle: getCardTitle(rawCard),
        previewText: getCardPreview(rawCard),
      };
      focusCardForCommands(detail.cardId);
      void handleMoveCard(cardView, detail.targetColumnId, "command_palette");
    };
    window.addEventListener("obsiflow:command-move-card-request", handler);
    return () => {
      window.removeEventListener("obsiflow:command-move-card-request", handler);
    };
  }, [board, descriptor, focusCardForCommands, handleMoveCard]);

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
        commandScopeId={BOARD_SCOPE_ID}
        onOpenCard={handleOpenCard}
        onMoveCard={handleMoveCard}
        onDeleteCard={handleDeleteCard}
        onOpenInObsidian={(card) => openCardInObsidian(card.path)}
        onCardFocus={handleCardFocus}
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
        autoFocus={autoFocusCardId === selectedCard?.id}
        onOpenInObsidian={
          selectedCard?.path
            ? () => {
                logToExternal(
                  "BOARD_ACTION",
                  "INFO",
                  `open_in_obsidian (source=dialog) path=${selectedCard.path} id=${selectedCard.id} column=${selectedCard.columnId}`
                );
                openCardInObsidian(selectedCard.path);
              }
            : undefined
        }
      />
      <CreateCardFromTemplateDialog
        open={createDialogState.open}
        onOpenChange={(nextOpen) => {
          setCreateDialogState((current) => {
            if (!nextOpen) {
              if (
                current.source === "command" &&
                current.requestId &&
                !createDialogResolvedRef.current &&
                typeof window !== "undefined"
              ) {
                window.dispatchEvent(
                  new CustomEvent("obsiflow:command-create-card-cancelled", {
                    detail: { requestId: current.requestId },
                  })
                );
              }
              return {
                open: false,
                columnId: null,
                source: null,
                requestId: null,
              };
            }
            return {
              ...current,
              open: true,
            };
          });
        }}
        descriptor={descriptor ?? null}
        columnId={createDialogState.columnId}
        onCreate={handleTemplateCreate}
        onCardCreated={handleTemplateCardCreated}
      />
    </div>
  );
}
