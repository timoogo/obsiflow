"use client";

import { useCommandCenterStore } from "@/store/command-center.store";

function openCardFromCommand(
  cardId: string,
  options?: { autoFocus?: boolean }
): void {
  const {
    currentProjectId,
    currentBoardId,
    setCardContext,
    setFocusedCard,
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
  setFocusedCard(cardId);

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
        autoFocus: Boolean(options?.autoFocus),
      },
    }),
  );
}

function requestCardMoveFromCommand(
  cardId: string,
  targetColumnId: string
): void {
  const { currentProjectId, currentBoardId } = useCommandCenterStore.getState();
  if (!currentProjectId || !currentBoardId) {
    console.warn("[CommandCenter] requestCardMove sans contexte complet", {
      cardId,
      targetColumnId,
      currentProjectId,
      currentBoardId,
    });
    return;
  }
  if (typeof window === "undefined") {
    return;
  }
  window.dispatchEvent(
    new CustomEvent("obsiflow:command-move-card-request", {
      detail: {
        projectId: currentProjectId,
        boardId: currentBoardId,
        cardId,
        targetColumnId,
      },
    })
  );
}

export { openCardFromCommand, requestCardMoveFromCommand };
