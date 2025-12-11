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

function isPrimaryModifier(event: KeyboardEvent) {
  return event.metaKey || event.ctrlKey;
}

function describeCombo(event: KeyboardEvent) {
  const parts: string[] = [];
  if (event.metaKey || event.ctrlKey) {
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

function resolveShortcutAction(event: KeyboardEvent): CommandShortcutAction | null {
  const normalizedKey =
    typeof event.key === "string" ? event.key.toLowerCase() : "";

  if (!event.altKey && !event.metaKey && !event.ctrlKey && !event.shiftKey) {
    if (event.key === "Delete" || event.key === "Backspace") {
      return "delete-current";
    }
  }

  if (isPrimaryModifier(event) && !event.altKey) {
    if (event.key === "ArrowUp") {
      return event.shiftKey ? "swap-current-up" : "move-current-up";
    }
    if (event.key === "ArrowDown") {
      return event.shiftKey ? "swap-current-down" : "move-current-down";
    }
    if (normalizedKey === "ù") {
      return "toggle-structure-mode";
    }
  }

  if (event.altKey && !isPrimaryModifier(event) && !event.shiftKey) {
    if (event.key === "ArrowRight") {
      return "move-card-to-next-column";
    }
    if (event.key === "ArrowLeft") {
      return "move-card-to-previous-column";
    }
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
      if (event.altKey || event.metaKey || event.ctrlKey) {
        return null;
      }
      if (event.key === "ArrowDown") {
        return {
          action: "focus:next-participant",
          handled: focusNextParticipant(),
        };
      }
      if (event.key === "ArrowUp") {
        return {
          action: "focus:previous-participant",
          handled: focusPreviousParticipant(),
        };
      }
      if (event.key === "Enter" && !event.shiftKey) {
        return {
          action: "focus:enter-inside",
          handled: enterInside(),
        };
      }
      if ((event.key === " " || event.code === "Space") && !event.shiftKey) {
        return {
          action: "focus:enter-inside",
          handled: enterInside(),
        };
      }
      return null;
    },
    [enterInside, focusNextParticipant, focusPreviousParticipant]
  );

  const handleKeyDown = useCallback(
    (event: KeyboardEvent) => {
      const {
        activeScope: scopeId,
        activeParticipantId,
        isInsideParticipant,
      } = focusStateRef.current;
      const eventTarget = event.target;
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
        console.log("[Keyboard] Event", debugInfo);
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
      if (!matchesScopeTarget(scopeId, event.target)) {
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
    [exitInside, handleFocusNavigation, handleInsideKey]
  );

  useEffect(() => {
    window.addEventListener("keydown", handleKeyDown, true);
    return () => {
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [handleKeyDown]);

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
