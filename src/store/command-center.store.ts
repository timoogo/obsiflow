"use client";

import { create } from "zustand";

import type {
  CardActionHandlers,
  CommandContext,
  CommandExecutionContext,
  SearchableCard,
} from "@/command/command.types";

type CommandMode = "default" | "card-search";

type CommandCenterState = {
  isOpen: boolean;
  scope: CommandExecutionContext["scope"];
  context: CommandContext;
  currentProjectId: string | null;
  currentBoardId: string | null;
  activeCardId: string | null;
  currentTemplateId: string | null;
  cardActionHandlers: CardActionHandlers | null | undefined;

  mode: CommandMode;
  searchableCards: SearchableCard[];

  open: () => void;
  close: () => void;
  toggle: () => void;

  setHomeScope: () => void;
  setBoardContext: (projectId: string, boardId: string) => void;
  setCardContext: (projectId: string, boardId: string, cardId: string) => void;
  clearContext: () => void;

  registerCardActionHandlers: (handlers: CardActionHandlers | null | undefined) => void;

  enterCardSearchMode: (cards: SearchableCard[]) => void;
  resetMode: () => void;
};

const buildHomeContextState = () => ({
  scope: "home" as CommandExecutionContext["scope"],
  context: "none" as CommandContext,
  currentProjectId: null,
  currentBoardId: null,
  activeCardId: null,
  currentTemplateId: null,
  cardActionHandlers: undefined,
});

const useCommandCenterStore = create<CommandCenterState>((set) => ({
  isOpen: false,
  ...buildHomeContextState(),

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

  setHomeScope: () => set(buildHomeContextState()),

  setBoardContext: (projectId, boardId) =>
    set({
      scope: "board",
      context: "board",
      currentProjectId: projectId,
      currentBoardId: boardId,
      activeCardId: null,
      currentTemplateId: null,
    }),

  setCardContext: (projectId, boardId, cardId) =>
    set({
      scope: "card",
      context: "card",
      currentProjectId: projectId,
      currentBoardId: boardId,
      activeCardId: cardId,
      currentTemplateId: null,
    }),

  clearContext: () => set(buildHomeContextState()),

  registerCardActionHandlers: (handlers) => set({ cardActionHandlers: handlers }),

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
