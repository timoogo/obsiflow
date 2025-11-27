"use client";

import type { SearchableCard } from "@/command/command.types";
import { useCommandCenterStore } from "@/store/command-center.store";

async function getCardsForBoard(
  projectId: string,
  boardId: string,
): Promise<SearchableCard[]> {
  try {
    console.debug("[CommandCenter] getCardsForBoard fetch", {
      projectId,
      boardId,
    });
    const query = new URLSearchParams({
      projectId,
    });
    const response = await fetch(
      `/api/boards/${encodeURIComponent(boardId)}/cards?${query.toString()}`,
      {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
        },
      },
    );

    if (!response.ok) {
      console.error("[CommandCenter] getCardsForBoard failed", {
        projectId,
        boardId,
        status: response.status,
      });
      return [];
    }

    const payload = (await response.json()) as unknown;
    console.debug("[CommandCenter] getCardsForBoard payload", {
      projectId,
      boardId,
      payload,
    });
    if (!Array.isArray(payload)) {
      console.error("[CommandCenter] getCardsForBoard invalid payload", {
        projectId,
        boardId,
        payload,
      });
      return [];
    }

    return payload.filter((item): item is SearchableCard => {
      if (!item || typeof item !== "object") return false;
      if (!("id" in item) || typeof item.id !== "string") return false;
      if (!("title" in item) || typeof item.title !== "string") return false;
      return true;
    });
  } catch (error) {
    console.error("[CommandCenter] getCardsForBoard error", {
      projectId,
      boardId,
      error,
    });
    return [];
  }
}

function openCardFromCommand(cardId: string): void {
  const {
    currentProjectId,
    currentBoardId,
    setCardContext,
  } = useCommandCenterStore.getState();
  if (!currentProjectId || !currentBoardId) {
    console.warn("[CommandCenter] openCardFromCommand sans contexte complet", {
      cardId,
      currentProjectId,
      currentBoardId,
    });
    return;
  }

  setCardContext(currentProjectId, currentBoardId, cardId);

  if (typeof window === "undefined") {
    return;
  }

  const url = new URL(window.location.href);
  url.searchParams.set("projectId", currentProjectId);
  url.searchParams.set("branch", currentBoardId);
  url.searchParams.set("card", cardId);
  const nextUrl = `${url.pathname}?${url.searchParams.toString()}`;
  window.history.pushState({}, "", nextUrl);
  window.dispatchEvent(
    new CustomEvent("obsiflow:command-card-request", {
      detail: {
        cardId,
        projectId: currentProjectId,
        boardId: currentBoardId,
      },
    }),
  );
}

export { getCardsForBoard, openCardFromCommand };
