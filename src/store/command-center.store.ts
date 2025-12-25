"use client";

import { create } from "zustand";

import type {
  CardActionHandlers,
  CommandContext,
  CommandExecutionContext,
  SearchableCard,
} from "@/command/command.types";
import { getAvailableActions } from "@/command/command.registry";
import { logToExternal } from "@/lib/logging/external-logger";

function describeDebugElement(node: Element | null | undefined) {
  if (!node) {
    return "null";
  }
  const parts = [node.tagName];
  if ("id" in node && node.id) {
    parts.push(`#${node.id}`);
  }
  if (node instanceof HTMLElement) {
    const scope = node.getAttribute("data-command-scope");
    if (scope) {
      parts.push(`(scope=${scope})`);
    }
  }
  return parts.join("");
}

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
  boardDomainGateway: CommandExecutionContext["boardDomainGateway"];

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
  registerBoardDomainGateway: (
    gateway: CommandExecutionContext["boardDomainGateway"]
  ) => void;

  enterCardSearchMode: (cards: SearchableCard[]) => void;
  resetMode: () => void;
  openColumnPicker: (options: ColumnPickerOption[]) => Promise<string | null>;
  completeColumnPicker: (selection: string | null) => void;
  openCardPickerForMove: (
    cards: SearchableCard[],
    columnOrder: string[],
  ) => Promise<string | null>;
  completeCardPicker: (selection: string | null) => void;
  executeCommandById: (actionId: string) => boolean;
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
  boardDomainGateway: undefined as unknown as CommandExecutionContext["boardDomainGateway"],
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
  registerBoardDomainGateway: (gateway) =>
    set({
      boardDomainGateway: gateway ?? undefined,
    }),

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
  executeCommandById: (actionId) => {
    if (!actionId) {
      return false;
    }
    const state = get();
    const executionContext: CommandExecutionContext = {
      scope: state.scope,
      context: state.context,
      currentProjectId: state.currentProjectId,
      currentBoardId: state.currentBoardId,
      activeCardId: state.activeCardId,
      focusedCardId: state.focusedCardId,
      currentTemplateId: state.currentTemplateId,
      cardActionHandlers: state.cardActionHandlers ?? undefined,
      boardDomainGateway: state.boardDomainGateway ?? undefined,
    };
    const availableActions = getAvailableActions(executionContext);
    const availableActionIds = availableActions.map((entry) => entry.id);
    const activeElementDesc =
      typeof document === "undefined"
        ? "no-document"
        : describeDebugElement(document.activeElement);
    console.log("[CommandCenter] executeCommandById", {
      actionId,
      scope: executionContext.scope,
      context: executionContext.context,
      activeCardId: executionContext.activeCardId ?? null,
      focusedCardId: executionContext.focusedCardId ?? null,
      available: availableActionIds,
      hasGateway: Boolean(executionContext.boardDomainGateway),
      activeElement: activeElementDesc,
    });
    logToExternal(
      "COMMAND",
      "DEBUG",
      `executeCommandById lookup action=${actionId} scope=${executionContext.scope} context=${executionContext.context} activeCardId=${executionContext.activeCardId ?? "none"} hasGateway=${Boolean(
        executionContext.boardDomainGateway
      )} available=[${availableActions.map((entry) => entry.id).join(",")}]`
    );
    const action = availableActions.find((entry) => entry.id === actionId);
    if (!action) {
      logToExternal(
        "COMMAND",
        "WARN",
        `executeCommandById: action ${actionId} introuvable (scope=${executionContext.scope}, context=${executionContext.context})`
      );
      console.warn("[CommandCenter] executeCommandById ignored", {
        actionId,
        reason: "not-found",
        scope: executionContext.scope,
        context: executionContext.context,
        available: availableActionIds,
      });
      return false;
    }
    console.log("[CommandCenter] executeCommandById run", {
      actionId,
      scope: executionContext.scope,
      context: executionContext.context,
      targetActionId: action.id,
    });
    try {
      const result = action.run(executionContext);
      if (action.kind === "create" && action.autoClose !== false) {
        get().close();
      }
      Promise.resolve(result)
        .then((resolved) => {
          if (action.autoClose !== false && action.kind !== "create") {
            get().close();
          }
        })
        .catch((error) => {
        const message =
          error instanceof Error ? error.message : "Unknown failure";
        console.error(`[CommandCenterStore] action ${actionId} failed`, error);
        logToExternal(
          "COMMAND",
          "ERROR",
          `executeCommandById: action ${actionId} failed: ${message}`
        );
        if (action.autoClose !== false && action.kind !== "create") {
          get().close();
        }
      });
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown failure";
      console.error(`[CommandCenterStore] action ${actionId} threw`, error);
      logToExternal(
        "COMMAND",
        "ERROR",
        `executeCommandById: action ${actionId} threw: ${message}`
      );
      return false;
    }
  },
}));

export { useCommandCenterStore };
export type { CommandCenterState };
