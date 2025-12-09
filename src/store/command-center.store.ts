"use client";

import { create } from "zustand";

import type {
  CardActionHandlers,
  CommandContext,
  CommandExecutionContext,
  SearchableCard,
} from "@/command/command.types";

export type ColumnPickerOption = {
  id: string;
  label: string;
  description?: string | null;
};

type CommandMode = "default" | "card-search" | "column-select" | "card-select";

type CommandCenterState = {
  isOpen: boolean;
  scope: CommandExecutionContext["scope"];
  context: CommandContext;
  currentProjectId: string | null;
  currentBoardId: string | null;
  activeCardId: string | null;
  focusedCardId: string | null;
  currentTemplateId: string | null;
  cardActionHandlers: CardActionHandlers | null | undefined;

  mode: CommandMode;
  searchableCards: SearchableCard[];
  cardPickerCards: SearchableCard[];
  cardPickerColumnsOrder: string[];
  columnPickerOptions: ColumnPickerOption[];
  columnPickerResolver: ((selection: string | null) => void) | null;
  cardPickerResolver: ((selection: string | null) => void) | null;

  open: () => void;
  close: () => void;
  toggle: () => void;

  setHomeScope: () => void;
  setBoardContext: (projectId: string, boardId: string) => void;
  setCardContext: (projectId: string, boardId: string, cardId: string) => void;
  clearContext: () => void;
  setFocusedCard: (cardId: string | null) => void;

  registerCardActionHandlers: (handlers: CardActionHandlers | null | undefined) => void;

  enterCardSearchMode: (cards: SearchableCard[]) => void;
  resetMode: () => void;
  openColumnPicker: (options: ColumnPickerOption[]) => Promise<string | null>;
  completeColumnPicker: (selection: string | null) => void;
  openCardPickerForMove: (
    cards: SearchableCard[],
    columnOrder: string[],
  ) => Promise<string | null>;
  completeCardPicker: (selection: string | null) => void;
};

const buildHomeContextState = () => ({
  scope: "home" as CommandExecutionContext["scope"],
  context: "none" as CommandContext,
  currentProjectId: null,
  currentBoardId: null,
  activeCardId: null,
  focusedCardId: null,
  currentTemplateId: null,
  cardActionHandlers: undefined,
});

const useCommandCenterStore = create<CommandCenterState>((set, get) => ({
  isOpen: false,
  ...buildHomeContextState(),

  mode: "default",
  searchableCards: [],
  cardPickerCards: [],
  cardPickerColumnsOrder: [],
  columnPickerOptions: [],
  columnPickerResolver: null,
  cardPickerResolver: null,

  open: () => set({ isOpen: true }),
  close: () => {
    const columnResolver = get().columnPickerResolver;
    if (columnResolver) {
      columnResolver(null);
    }
    const cardResolver = get().cardPickerResolver;
    if (cardResolver) {
      cardResolver(null);
    }
    set({
      isOpen: false,
      mode: "default",
      searchableCards: [],
      cardPickerCards: [],
      cardPickerColumnsOrder: [],
      columnPickerOptions: [],
      columnPickerResolver: null,
      cardPickerResolver: null,
    });
  },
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
      focusedCardId: null,
      currentTemplateId: null,
    }),

  setCardContext: (projectId, boardId, cardId) =>
    set({
      scope: "card",
      context: "card",
      currentProjectId: projectId,
      currentBoardId: boardId,
      activeCardId: cardId,
      focusedCardId: cardId,
      currentTemplateId: null,
    }),

  clearContext: () => set(buildHomeContextState()),

  setFocusedCard: (cardId) =>
    set((state) => ({
      focusedCardId: cardId,
      scope: state.scope,
      context: state.context,
    })),

  registerCardActionHandlers: (handlers) => set({ cardActionHandlers: handlers }),

  enterCardSearchMode: (cards) =>
    set({
      isOpen: true,
      mode: "card-search",
      searchableCards: cards,
    }),

  resetMode: () =>
    set((state) => {
      if (state.columnPickerResolver) {
        state.columnPickerResolver(null);
      }
      if (state.cardPickerResolver) {
        state.cardPickerResolver(null);
      }
      return {
        mode: "default",
        searchableCards: [],
        cardPickerCards: [],
        cardPickerColumnsOrder: [],
        columnPickerOptions: [],
        columnPickerResolver: null,
        cardPickerResolver: null,
      };
    }),
  openColumnPicker: (options) =>
    new Promise<string | null>((resolve) => {
      const previousResolver = get().columnPickerResolver;
      if (previousResolver) {
        previousResolver(null);
      }
      set({
        isOpen: true,
        mode: "column-select",
        columnPickerOptions: options,
        columnPickerResolver: resolve,
      });
    }),
  completeColumnPicker: (selection) => {
    const resolver = get().columnPickerResolver;
    if (resolver) {
      resolver(selection);
    }
    set({
      columnPickerOptions: [],
      columnPickerResolver: null,
      mode: "default",
    });
  },
  openCardPickerForMove: (cards, columnOrder) =>
    new Promise<string | null>((resolve) => {
      const previousResolver = get().cardPickerResolver;
      if (previousResolver) {
        previousResolver(null);
      }
      set({
        isOpen: true,
        mode: "card-select",
        cardPickerCards: cards,
        cardPickerColumnsOrder: columnOrder,
        cardPickerResolver: resolve,
      });
    }),
  completeCardPicker: (selection) => {
    const resolver = get().cardPickerResolver;
    if (resolver) {
      resolver(selection);
    }
    set({
      cardPickerCards: [],
      cardPickerColumnsOrder: [],
      cardPickerResolver: null,
      mode: "default",
    });
  },
}));

export { useCommandCenterStore };
export type { CommandCenterState };
