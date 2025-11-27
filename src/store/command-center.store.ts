"use client";

import { create } from "zustand";

import type { CommandContext, SearchableCard } from "@/command/command.types";

type CommandMode = "default" | "card-search";

type CommandCenterState = {
  isOpen: boolean;
  context: CommandContext;
  currentProjectId: string | null;
  currentBoardId: string | null;
  activeCardId: string | null;
  currentTemplateId: string | null;

  mode: CommandMode;
  searchableCards: SearchableCard[];

  open: () => void;
  close: () => void;
  toggle: () => void;

  setBoardContext: (projectId: string, boardId: string) => void;
  setCardContext: (projectId: string, boardId: string, cardId: string) => void;
  clearContext: () => void;

  enterCardSearchMode: (cards: SearchableCard[]) => void;
  resetMode: () => void;
};

const useCommandCenterStore = create<CommandCenterState>((set) => ({
  isOpen: false,
  context: "none",
  currentProjectId: null,
  currentBoardId: null,
  activeCardId: null,
  currentTemplateId: null,

  mode: "default",
  searchableCards: [],

  open: () => set({ isOpen: true }),
  close: () =>
    set({
      isOpen: false,
      mode: "default",
      searchableCards: [],
    }),
  toggle: () =>
    set((state) => ({
      isOpen: !state.isOpen,
    })),

  setBoardContext: (projectId, boardId) =>
    set({
      context: "board",
      currentProjectId: projectId,
      currentBoardId: boardId,
      activeCardId: null,
      currentTemplateId: null,
    }),

  setCardContext: (projectId, boardId, cardId) =>
    set({
      context: "card",
      currentProjectId: projectId,
      currentBoardId: boardId,
      activeCardId: cardId,
      currentTemplateId: null,
    }),

  clearContext: () =>
    set({
      context: "none",
      currentProjectId: null,
      currentBoardId: null,
      activeCardId: null,
      currentTemplateId: null,
    }),

  enterCardSearchMode: (cards) =>
    set({
      isOpen: true,
      mode: "card-search",
      searchableCards: cards,
    }),

  resetMode: () =>
    set({
      mode: "default",
      searchableCards: [],
    }),
}));

export { useCommandCenterStore };
export type { CommandCenterState };
