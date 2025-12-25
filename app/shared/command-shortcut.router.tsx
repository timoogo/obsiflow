"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
} from "react";

import {
  type CommandFocusKeyboardEvent,
  type CommandFocusInsideCommand,
  useCommandFocusController,
} from "./command-focus.controller";
import { logToExternal } from "@/lib/logging/external-logger";
import { useCommandCenterStore } from "@/store/command-center.store";
import { openCardFromCommand } from "@/command/command.board.helpers";

export type CommandShortcutAction =
  | "delete-current"
  | "move-current-up"
  | "move-current-down"
  | "swap-current-up"
  | "swap-current-down"
  | "toggle-structure-mode"
  | "move-card-to-next-column"
  | "move-card-to-previous-column"
  | (string & {});

export type CommandShortcutHandler = (context: {
  scopeId: string;
  activeParticipantId: string | null;
  event: KeyboardEvent;
}) => boolean | void;

export type CommandScopeShortcutMap = Partial<
  Record<CommandShortcutAction, CommandShortcutHandler>
>;

type ShortcutRegistryContextValue = {
  registerScopeHandlers: (
    scopeId: string,
    handlers: CommandScopeShortcutMap | null
  ) => () => void;
};

const ShortcutRegistryContext =
  createContext<ShortcutRegistryContextValue | null>(null);

function useShortcutRegistry() {
  const context = useContext(ShortcutRegistryContext);
  if (!context) {
    throw new Error(
      "CommandShortcutRouterProvider is missing in the component tree"
    );
  }
  return context;
}

export function useCommandScopeShortcuts(
  scopeId: string,
  handlers: CommandScopeShortcutMap | null
) {
  const { registerScopeHandlers } = useShortcutRegistry();
  useEffect(() => {
    if (!scopeId) {
      return;
    }
    return registerScopeHandlers(scopeId, handlers ?? null);
  }, [scopeId, handlers, registerScopeHandlers]);
}

type PrimaryModifier = "ctrl" | "cmd" | "ctrlOrCmd";

const KEYMOD: {
  PRIMARY: PrimaryModifier;
} = {
  PRIMARY: "ctrlOrCmd",
};

const ARROWS = {
  LEFT: "ArrowLeft",
  RIGHT: "ArrowRight",
  UP: "ArrowUp",
  DOWN: "ArrowDown",
};

type ShortcutCombo = {
  key: string;
  primary: boolean;
  alt: boolean;
  shift: boolean;
};

const DOMAIN_SHORTCUTS = {
  MOVE_CARD_NEXT: {
    key: ARROWS.RIGHT,
    primary: false,
    alt: true,
    shift: true,
  },
  MOVE_CARD_PREV: {
    key: ARROWS.LEFT,
    primary: false,
    alt: true,
    shift: true,
  },
};

const PARTICIPANT_SHORTCUTS = {
  MOVE_UP: { key: ARROWS.UP, primary: true, alt: false, shift: false },
  MOVE_DOWN: { key: ARROWS.DOWN, primary: true, alt: false, shift: false },
  SWAP_UP: { key: ARROWS.UP, primary: true, alt: false, shift: true },
  SWAP_DOWN: { key: ARROWS.DOWN, primary: true, alt: false, shift: true },
};

const FOCUS_SHORTCUTS = {
  NEXT: { key: ARROWS.DOWN, primary: false, alt: false, shift: false },
  PREV: { key: ARROWS.UP, primary: false, alt: false, shift: false },
  NEXT_HORIZONTAL: { key: ARROWS.RIGHT, primary: false, alt: false, shift: false },
  PREV_HORIZONTAL: { key: ARROWS.LEFT, primary: false, alt: false, shift: false },
};

const STRUCTURE_SHORTCUT: ShortcutCombo = {
  key: "ù",
  primary: true,
  alt: false,
  shift: false,
};

const INSIDE_COMMAND_KEYS: Record<
  string,
  CommandFocusInsideCommand | null
> = {
  ArrowDown: "move-down",
  ArrowUp: "move-up",
  Enter: "insert-after",
  Tab: null, // handled separately for indent/outdent
  " ": "toggle",
  Spacebar: "toggle",
  Backspace: "remove",
  Delete: "remove",
};

const DELETE_KEYS = new Set(["Delete", "Backspace"]);

function isPrimaryModifier(event: KeyboardEvent) {
  switch (KEYMOD.PRIMARY) {
    case "ctrl":
      return event.ctrlKey;
    case "cmd":
      return event.metaKey;
    case "ctrlOrCmd":
    default:
      return event.ctrlKey || event.metaKey;
  }
}

function matchShortcut(event: KeyboardEvent, combo: ShortcutCombo) {
  const primaryActive = isPrimaryModifier(event);
  if (combo.primary !== primaryActive) {
    return false;
  }
  if (combo.alt !== event.altKey) {
    return false;
  }
  if (combo.shift !== event.shiftKey) {
    return false;
  }
  return event.key === combo.key;
}

function isDomainMoveKey(event: KeyboardEvent) {
  return (
    event.key === DOMAIN_SHORTCUTS.MOVE_CARD_NEXT.key ||
    event.key === DOMAIN_SHORTCUTS.MOVE_CARD_PREV.key
  );
}

function describeCombo(event: KeyboardEvent) {
  const parts: string[] = [];
  if (isPrimaryModifier(event)) {
    parts.push("primary");
  }
  if (event.altKey) {
    parts.push("Alt");
  }
  if (event.shiftKey) {
    parts.push("Shift");
  }
  parts.push(event.key);
  return parts.join("+");
}

function matchesScopeTarget(scopeId: string, target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const owner = target.closest(`[data-command-scope="${scopeId}"]`);
  return Boolean(owner);
}

function isArrowKey(event: KeyboardEvent) {
  return (
    event.key === ARROWS.LEFT ||
    event.key === ARROWS.RIGHT ||
    event.key === ARROWS.UP ||
    event.key === ARROWS.DOWN
  );
}

function shouldBypassScopeTarget(scopeId: string, event: KeyboardEvent) {
  if (scopeId !== "board-cards") {
    return false;
  }
  if (!isArrowKey(event) && event.key !== "Enter") {
    return false;
  }
  if (isEditingContext(event)) {
    return false;
  }
  return true;
}

function describeDomNode(input: EventTarget | Element | null | undefined) {
  if (!input) {
    return "null";
  }
  if (!(input instanceof HTMLElement)) {
    return String(input);
  }
  const parts = [input.tagName];
  if (input.id) {
    parts.push(`#${input.id}`);
  }
  const scope = input.getAttribute("data-command-scope");
  if (scope) {
    parts.push(`(scope=${scope})`);
  }
  return parts.join("");
}

function eventHasComboboxInPath(event: KeyboardEvent) {
  const path = typeof event.composedPath === "function" ? event.composedPath() : [];
  return path.some(
    (node) =>
      node instanceof HTMLElement &&
      node.getAttribute("data-project-file-combobox") === "true"
  );
}

function isEditingContext(event: KeyboardEvent) {
  const target = event.target;
  if (target instanceof HTMLElement) {
    const tag = target.tagName.toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select") {
      return true;
    }
    if (target.isContentEditable) {
      return true;
    }
  }
  return eventHasComboboxInPath(event);
}

function resolveShortcutAction(event: KeyboardEvent): CommandShortcutAction | null {
  if (
    DELETE_KEYS.has(event.key) &&
    !event.altKey &&
    !event.shiftKey &&
    !isPrimaryModifier(event)
  ) {
    return "delete-current";
  }

  if (matchShortcut(event, PARTICIPANT_SHORTCUTS.SWAP_UP)) {
    return "swap-current-up";
  }
  if (matchShortcut(event, PARTICIPANT_SHORTCUTS.SWAP_DOWN)) {
    return "swap-current-down";
  }
  if (matchShortcut(event, PARTICIPANT_SHORTCUTS.MOVE_UP)) {
    return "move-current-up";
  }
  if (matchShortcut(event, PARTICIPANT_SHORTCUTS.MOVE_DOWN)) {
    return "move-current-down";
  }
  if (matchShortcut(event, STRUCTURE_SHORTCUT)) {
    return "toggle-structure-mode";
  }
  if (matchShortcut(event, DOMAIN_SHORTCUTS.MOVE_CARD_NEXT)) {
    return "move-card-to-next-column";
  }
  if (matchShortcut(event, DOMAIN_SHORTCUTS.MOVE_CARD_PREV)) {
    return "move-card-to-previous-column";
  }

  return null;
}

function stopEvent(event: KeyboardEvent) {
  event.preventDefault();
  if (typeof event.stopImmediatePropagation === "function") {
    event.stopImmediatePropagation();
  } else {
    event.stopPropagation();
  }
}

export function CommandShortcutRouterProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const {
    activeScope,
    activeParticipantId,
    isInsideParticipant,
    focusNextParticipant,
    focusPreviousParticipant,
    focusNextHorizontalParticipant,
    focusPreviousHorizontalParticipant,
    enterInside,
    exitInside,
    sendInsideCommand,
  } = useCommandFocusController();

  const handlersRef = useRef<Map<string, CommandScopeShortcutMap>>(new Map());
  const focusStateRef = useRef<{
    activeScope: string | null;
    activeParticipantId: string | null;
    isInsideParticipant: boolean;
  }>({
    activeScope: null,
    activeParticipantId: null,
    isInsideParticipant: false,
  });
  const domainMoveKeyRef = useRef<string | null>(null);

  useEffect(() => {
    focusStateRef.current = {
      activeScope,
      activeParticipantId,
      isInsideParticipant,
    };
  }, [activeScope, activeParticipantId, isInsideParticipant]);

  const registerScopeHandlers = useCallback<
    ShortcutRegistryContextValue["registerScopeHandlers"]
  >((scopeId, handlers) => {
    if (!scopeId) {
      return () => undefined;
    }
    if (!handlers) {
      handlersRef.current.delete(scopeId);
      return () => undefined;
    }
    handlersRef.current.set(scopeId, handlers);
    return () => {
      const current = handlersRef.current.get(scopeId);
      if (current === handlers) {
        handlersRef.current.delete(scopeId);
      }
    };
  }, []);

  const handleInsideKey = useCallback(
    (event: KeyboardEvent):
      | { action: string; handled: boolean }
      | null => {
      if (event.key === "Escape") {
        return {
          action: "inside:exit",
          handled: exitInside(),
        };
      }
      if (event.key === "Tab") {
        const command: CommandFocusInsideCommand = event.shiftKey
          ? "outdent"
          : "indent";
        const handled = sendInsideCommand(
          command,
          event as unknown as CommandFocusKeyboardEvent
        );
        return {
          action: `inside:${command}`,
          handled: handled !== false,
        };
      }
      const mappedCommand = INSIDE_COMMAND_KEYS[event.key];
      if (!mappedCommand) {
        return null;
      }
      if (mappedCommand === "insert-after" && event.shiftKey) {
        return null;
      }
      const handled = sendInsideCommand(
        mappedCommand,
        event as unknown as CommandFocusKeyboardEvent
      );
      return {
        action: `inside:${mappedCommand}`,
        handled: handled !== false,
      };
    },
    [exitInside, sendInsideCommand]
  );

  const handleFocusNavigation = useCallback(
    (event: KeyboardEvent):
      | { action: string; handled: boolean }
      | null => {
      if (matchShortcut(event, FOCUS_SHORTCUTS.NEXT)) {
        return {
          action: "focus:next-vertical",
          handled: focusNextParticipant(),
        };
      }
      if (matchShortcut(event, FOCUS_SHORTCUTS.PREV)) {
        return {
          action: "focus:previous-vertical",
          handled: focusPreviousParticipant(),
        };
      }
      if (matchShortcut(event, FOCUS_SHORTCUTS.NEXT_HORIZONTAL)) {
        return {
          action: "focus:next-horizontal",
          handled: focusNextHorizontalParticipant(),
        };
      }
      if (matchShortcut(event, FOCUS_SHORTCUTS.PREV_HORIZONTAL)) {
        return {
          action: "focus:previous-horizontal",
          handled: focusPreviousHorizontalParticipant(),
        };
      }
      if (
        event.key === "Enter" &&
        !event.shiftKey &&
        !event.altKey &&
        !isPrimaryModifier(event)
      ) {
        return {
          action: "focus:enter-inside",
          handled: enterInside(),
        };
      }
      if (
        (event.key === " " || event.code === "Space") &&
        !event.shiftKey &&
        !event.altKey &&
        !isPrimaryModifier(event)
      ) {
        return {
          action: "focus:enter-inside",
          handled: enterInside(),
        };
      }
      return null;
    },
    [enterInside, focusNextParticipant, focusPreviousParticipant]
  );

  const handleDomainShortcut = useCallback(
    (action: CommandShortcutAction, event: KeyboardEvent): boolean => {
      if (
        action !== "move-card-to-next-column" &&
        action !== "move-card-to-previous-column"
      ) {
        return false;
      }
      const commandId =
        action === "move-card-to-next-column"
          ? "card.move_next_column"
          : "card.move_previous_column";
      const state = useCommandCenterStore.getState();
      logToExternal(
        "KEYBOARD_SHORTCUT",
        "DEBUG",
        `Shortcut ${describeCombo(event)} -> command ${commandId} (activeCardId=${
          state.activeCardId ?? "none"
        })`
      );
      const result = state.executeCommandById(commandId);
      // convention : false = échec explicite, tout le reste = OK
      return result !== false;
      
    },
    []
  );

  const handleKeyDown = useCallback(
    (event: KeyboardEvent) => {
      const {
        activeScope: scopeId,
        activeParticipantId,
        isInsideParticipant,
      } = focusStateRef.current;
      const eventTarget = event.target;
      const activeElement =
        typeof document !== "undefined" ? document.activeElement : null;
      console.log(
        "[Keyboard] keydown",
        describeCombo(event),
        "target=",
        describeDomNode(eventTarget),
        "activeElement=",
        describeDomNode(activeElement)
      );
      const debugInfo = {
        key: event.key,
        code: event.code,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
        altKey: event.altKey,
        shiftKey: event.shiftKey,
        repeat: event.repeat,
        targetTag:
          eventTarget && eventTarget instanceof HTMLElement
            ? eventTarget.tagName
            : null,
        targetNode: describeDomNode(eventTarget),
        activeElement: describeDomNode(activeElement),
        activeScope: scopeId,
        activeParticipantId,
        isInsideParticipant,
        combo: describeCombo(event),
        action: null as string | null,
        hasHandler: false,
        registeredActions: [] as string[],
        executed: "no" as "yes" | "no",
        reason: null as string | null,
      };
      const flushLog = () => {
        console.log(
          "[Keyboard]",
          debugInfo.combo,
          "action=" + (debugInfo.action ?? "null"),
          "executed=" + debugInfo.executed,
          "reason=" + (debugInfo.reason ?? "null"),
          "scope=" + debugInfo.activeScope,
          "target=" + debugInfo.targetNode,
          "activeElement=" + debugInfo.activeElement,
          "participant=" + (debugInfo.activeParticipantId ?? "null")
        );
      };
      
  
      if (!scopeId) {
        debugInfo.reason = "no-active-scope";
        flushLog();
        return;
      }
      if (event.defaultPrevented) {
        debugInfo.reason = "default-prevented";
        flushLog();
        return;
      }
      if (
        scopeId === "board-cards" &&
        event.key === "Enter" &&
        !event.shiftKey &&
        !event.altKey &&
        !isPrimaryModifier(event)
      ) {
        const commandState = useCommandCenterStore.getState();
        if (commandState.isOpen) {
          debugInfo.reason = "command-center-open";
          flushLog();
          return;
        }
        if (isEditingContext(event)) {
          debugInfo.reason = "enter-target-text-input";
          flushLog();
          return;
        }
        if (!activeParticipantId) {
          debugInfo.reason = "enter-missing-participant";
          flushLog();
          return;
        }
        console.log("[Board] open via Enter", { cardId: activeParticipantId });
        openCardFromCommand(activeParticipantId, { autoFocus: true });
        debugInfo.action = "board:open-card";
        debugInfo.executed = "yes";
        flushLog();
        stopEvent(event);
        return;
      }
      const allowOutOfScope = shouldBypassScopeTarget(scopeId, event);
      if (!matchesScopeTarget(scopeId, event.target) && !allowOutOfScope) {
        debugInfo.reason = "target-outside-scope";
        flushLog();
        return;
      }
  
      if (isInsideParticipant) {
        const result = handleInsideKey(event);
        if (result) {
          debugInfo.action = result.action;
          debugInfo.hasHandler = result.handled;
          debugInfo.executed = result.handled ? "yes" : "no";
          flushLog();
          if (result.handled) {
            stopEvent(event);
          }
        } else {
          debugInfo.reason = "inside-unhandled";
          flushLog();
        }
        return;
      }

      if (DELETE_KEYS.has(event.key) && isEditingContext(event)) {
        debugInfo.reason = "delete-target-text-input";
        flushLog();
        return;
      }
  
      if (event.key === "Escape") {
        const exited = exitInside();
        debugInfo.action = "focus:exit-inside";
        debugInfo.hasHandler = true;
        debugInfo.executed = exited ? "yes" : "no";
        flushLog();
        if (exited) {
          stopEvent(event);
        }
        return;
      }
  
      const navigated = handleFocusNavigation(event);
      if (navigated) {
        debugInfo.action = navigated.action;
        debugInfo.hasHandler = true;
        debugInfo.executed = navigated.handled ? "yes" : "no";
        flushLog();
        if (navigated.handled) {
          stopEvent(event);
        }
        return;
      }
  
      const action = resolveShortcutAction(event);
      if (!action) {
        debugInfo.reason = "no-action";
        flushLog();
        return;
      }
      debugInfo.action = action;
  
      if (
        action === "move-card-to-next-column" ||
        action === "move-card-to-previous-column"
      ) {
        domainMoveKeyRef.current = event.key;

        const executedByCommandCenter = handleDomainShortcut(action, event);
        debugInfo.hasHandler = executedByCommandCenter;
        debugInfo.executed = executedByCommandCenter ? "yes" : "no";
        if (!executedByCommandCenter) {
          debugInfo.reason = "domain-shortcut-fallback";
        }
        flushLog();
  
        // On consomme TOUJOURS l’évènement clavier pour bloquer la navigation navigateur.
        stopEvent(event);
  
        // Si la commande domaine a réussi, on s’arrête là.
        // Sinon, on laisse la suite (handlers de scope) décider quoi faire.
        if (executedByCommandCenter) {
          return;
        }
      }
  
      const handlers = handlersRef.current.get(scopeId);
      debugInfo.registeredActions = handlers ? Object.keys(handlers) : [];
      if (!handlers) {
        debugInfo.reason = "no-scope-handlers";
        flushLog();
        return;
      }
  
      const handler = handlers[action];
      debugInfo.hasHandler = Boolean(handler);
      if (!handler) {
        debugInfo.reason = "no-handler";
        flushLog();
        return;
      }
  
      const context = {
        scopeId,
        activeParticipantId,
        event,
      };
      const handled = handler(context);
      debugInfo.executed = "yes";
      flushLog();
      if (handled !== false) {
        stopEvent(event);
      }
    },
    [exitInside, handleDomainShortcut, handleFocusNavigation, handleInsideKey]
  );
  
  const handleKeyUp = useCallback(
    (event: KeyboardEvent) => {
      if (domainMoveKeyRef.current !== event.key && !isDomainMoveKey(event)) {
        return;
      }
      domainMoveKeyRef.current = null;
      stopEvent(event);
    },
    []
  );
  

  useEffect(() => {
    window.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("keyup", handleKeyUp, true);
    return () => {
      window.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("keyup", handleKeyUp, true);
    };
  }, [handleKeyDown, handleKeyUp]);
  


  const contextValue = useMemo<ShortcutRegistryContextValue>(
    () => ({
      registerScopeHandlers,
    }),
    [registerScopeHandlers]
  );

  return (
    <ShortcutRegistryContext.Provider value={contextValue}>
      {children}
    </ShortcutRegistryContext.Provider>
  );
}
