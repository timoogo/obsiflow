"use client";

import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

type CommandFocusScopeId = string;

export type CommandFocusInsideCommand =
  | "move-up"
  | "move-down"
  | "toggle"
  | "insert-after"
  | "indent"
  | "outdent"
  | "remove"
  | (string & {});

type CommandFocusKeyboardEvent =
  | KeyboardEvent
  | ReactKeyboardEvent<HTMLElement>;

type CommandFocusInsideHandler = (
  event?: CommandFocusKeyboardEvent
) => boolean | void;

export type CommandFocusInsideHandlers = Partial<
  Record<CommandFocusInsideCommand, CommandFocusInsideHandler>
>;

export type CommandFocusInsideModulesState = {
  currentModuleId: string | null;
  isStructureMode: boolean;
};

export type CommandFocusInsideModulesController = {
  getState: () => CommandFocusInsideModulesState;
  toggleStructureMode: () => CommandFocusInsideModulesState;
  selectNextModule: () => boolean;
  selectPreviousModule: () => boolean;
  swapWithNext: () => boolean;
  swapWithPrevious: () => boolean;
  focusCurrentModule: () => boolean;
};

type CommandFocusParticipantHandlers = {
  onEnterInside?: () => boolean | void;
  onExitInside?: () => void;
  onRemove?: () => void;
  insideHandlers?: CommandFocusInsideHandlers;
  onInsideCommand?: (
    command: CommandFocusInsideCommand,
    event: ReactKeyboardEvent<HTMLElement>
  ) => boolean | void;
};

type CommandFocusParticipantConfig = {
  id: string;
  order: number;
  type?: string;
  handlers?: CommandFocusParticipantHandlers;
};

type ParticipantRecord = CommandFocusParticipantConfig;

type ScopeParticipants = Map<string, ParticipantRecord>;

type CommandFocusControllerContextValue = {
  activeScope: CommandFocusScopeId | null;
  activeParticipantId: string | null;
  isInsideParticipant: boolean;
  setActiveScope: (scopeId: CommandFocusScopeId | null) => void;
  setActiveParticipant: (
    scopeId: CommandFocusScopeId,
    participantId: string | null
  ) => void;
  enterInside: (participantId?: string) => boolean;
  exitInside: () => boolean;
  handleKeyDown: (event: CommandFocusKeyboardEvent) => void;
  sendInsideCommand: (
    command: CommandFocusInsideCommand,
    event?: CommandFocusKeyboardEvent
  ) => boolean;
  registerParticipant: (
    scopeId: CommandFocusScopeId,
    config: CommandFocusParticipantConfig
  ) => () => void;
  updateParticipant: (
    scopeId: CommandFocusScopeId,
    participantId: string,
    config: Partial<CommandFocusParticipantConfig>
  ) => void;
  setInsideModulesController: (
    scopeId: CommandFocusScopeId,
    controller: CommandFocusInsideModulesController | null
  ) => void;
};

const CommandFocusControllerContext =
  createContext<CommandFocusControllerContextValue | null>(null);

export function CommandFocusControllerProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [participantsByScope, setParticipantsByScope] = useState<
    Map<CommandFocusScopeId, ScopeParticipants>
  >(new Map());
  const [activeScope, setActiveScopeState] =
    useState<CommandFocusScopeId | null>(null);
  const [activeParticipantId, setActiveParticipantId] = useState<string | null>(
    null
  );
  const [isInsideParticipant, setIsInsideParticipant] = useState(false);

  const participantsRef = useRef(participantsByScope);
  useEffect(() => {
    participantsRef.current = participantsByScope;
  }, [participantsByScope]);
  const insideModulesControllersRef = useRef<
    Map<CommandFocusScopeId, CommandFocusInsideModulesController>
  >(new Map());
  const isMacPlatform = useMemo(() => {
    if (typeof navigator === "undefined") {
      return false;
    }
    const platform = navigator.userAgentData?.platform ?? navigator.platform ?? "";
    return /mac|iphone|ipad|ipod/i.test(platform);
  }, []);

  const getSortedParticipants = useCallback(
    (scopeId: CommandFocusScopeId): ParticipantRecord[] => {
      const scope = participantsRef.current.get(scopeId);
      if (!scope) return [];
      return Array.from(scope.values()).sort((a, b) => a.order - b.order);
    },
    []
  );

  const getParticipant = useCallback(
    (scopeId: CommandFocusScopeId, participantId: string | null) => {
      if (!participantId) return null;
      const scope = participantsRef.current.get(scopeId);
      if (!scope) return null;
      return scope.get(participantId) ?? null;
    },
    []
  );

  const resolveParticipantId = useCallback(
    (
      scopeId: CommandFocusScopeId,
      preferredId?: string | null
    ): string | null => {
      const scope = participantsRef.current.get(scopeId);
      if (!scope || scope.size === 0) {
        return null;
      }
      if (preferredId && scope.has(preferredId)) {
        return preferredId;
      }
      const sorted = getSortedParticipants(scopeId);
      return sorted[0]?.id ?? null;
    },
    [getSortedParticipants]
  );

  const registerParticipant = useCallback(
    (scopeId: CommandFocusScopeId, config: CommandFocusParticipantConfig) => {
      console.log("[CommandFocus] registerParticipant", {
        scopeId,
        participantId: config.id,
        order: config.order,
        type: config.type,
      });
      setParticipantsByScope((previous) => {
        const next = new Map(previous);
        const scope = new Map(next.get(scopeId) ?? new Map());
        scope.set(config.id, { ...config });
        next.set(scopeId, scope);
        return next;
      });
      return () => {
        console.log("[CommandFocus] unregisterParticipant", {
          scopeId,
          participantId: config.id,
        });
        setParticipantsByScope((previous) => {
          const next = new Map(previous);
          const scope = new Map(next.get(scopeId) ?? new Map());
          scope.delete(config.id);
          if (scope.size === 0) {
            next.delete(scopeId);
          } else {
            next.set(scopeId, scope);
          }
          return next;
        });
      };
    },
    []
  );

  const updateParticipant = useCallback(
    (
      scopeId: CommandFocusScopeId,
      participantId: string,
      config: Partial<CommandFocusParticipantConfig>
    ) => {
      console.log("[CommandFocus] updateParticipant", {
        scopeId,
        participantId,
        config,
      });
      setParticipantsByScope((previous) => {
        const scope = previous.get(scopeId);
        if (!scope || !scope.has(participantId)) {
          return previous;
        }
        const next = new Map(previous);
        const updatedScope = new Map(scope);
        const current = updatedScope.get(participantId)!;
        updatedScope.set(participantId, {
          ...current,
          ...config,
        });
        next.set(scopeId, updatedScope);
        return next;
      });
    },
    []
  );

  const setInsideModulesController = useCallback(
    (
      scopeId: CommandFocusScopeId,
      controller: CommandFocusInsideModulesController | null
    ) => {
      if (!controller) {
        insideModulesControllersRef.current.delete(scopeId);
        return;
      }
      insideModulesControllersRef.current.set(scopeId, controller);
    },
    []
  );

  const setActiveScope = useCallback(
    (scopeId: CommandFocusScopeId | null) => {
      console.log("[CommandFocus] setActiveScope", { scopeId });
      setActiveScopeState(scopeId);
      setIsInsideParticipant(false);
      if (scopeId === null) {
        setActiveParticipantId(null);
        return;
      }
      setActiveParticipantId((previous) =>
        resolveParticipantId(scopeId, previous)
      );
    },
    [resolveParticipantId]
  );

  const setActiveParticipant = useCallback(
    (scopeId: CommandFocusScopeId, participantId: string | null) => {
      console.log("[CommandFocus] setActiveParticipant", {
        scopeId,
        participantId,
      });
      setActiveScopeState(scopeId);
      setIsInsideParticipant(false);
      setActiveParticipantId(resolveParticipantId(scopeId, participantId));
    },
    [resolveParticipantId]
  );

  const exitInside = useCallback(() => {
    if (!activeScope) {
      return false;
    }
    if (!isInsideParticipant) {
      return false;
    }
    console.log("[CommandFocus] exitInside", {
      scopeId: activeScope,
      participantId: activeParticipantId,
    });
    const participant = getParticipant(activeScope, activeParticipantId);
    participant?.handlers?.onExitInside?.();
    setIsInsideParticipant(false);
    return true;
  }, [activeScope, activeParticipantId, getParticipant, isInsideParticipant]);

  const enterInside = useCallback(
    (participantId?: string) => {
      if (!activeScope) {
        return false;
      }
      const targetId = resolveParticipantId(
        activeScope,
        participantId ?? activeParticipantId
      );
      if (!targetId) {
        return false;
      }
      const participant = getParticipant(activeScope, targetId);
      if (!participant) {
        return false;
      }
      const result = participant.handlers?.onEnterInside?.();
      if (result === false) {
        return false;
      }
      console.log("[CommandFocus] enterInside", {
        scopeId: activeScope,
        participantId: targetId,
      });
      setActiveParticipantId(targetId);
      setIsInsideParticipant(true);
      return true;
    },
    [activeParticipantId, activeScope, getParticipant, resolveParticipantId]
  );

  const sendInsideCommand = useCallback(
    (command: CommandFocusInsideCommand, event?: CommandFocusKeyboardEvent) => {
      if (!activeScope || !activeParticipantId) {
        return false;
      }
      const participant = getParticipant(activeScope, activeParticipantId);
      if (!participant) {
        return false;
      }
      console.log("[CommandFocus] sendInsideCommand", {
        command,
        scopeId: activeScope,
        participantId: activeParticipantId,
      });
      const handler = participant.handlers?.insideHandlers?.[command];
      if (handler) {
        const handled = handler(event as ReactKeyboardEvent<HTMLElement>);
        if (handled !== false) {
          return true;
        }
      }
      const fallback = participant.handlers?.onInsideCommand;
      if (fallback) {
        const handled = fallback(
          command,
          event as ReactKeyboardEvent<HTMLElement>
        );
        if (handled !== false) {
          return true;
        }
      }
      return false;
    },
    [activeParticipantId, activeScope, getParticipant]
  );

  const selectNeighbor = useCallback(
    (direction: -1 | 1) => {
      if (!activeScope) {
        return false;
      }
      const sorted = getSortedParticipants(activeScope);
      if (sorted.length === 0) {
        return false;
      }
      const currentId = resolveParticipantId(activeScope, activeParticipantId);
      if (!currentId) {
        return false;
      }
      const currentIndex = sorted.findIndex((entry) => entry.id === currentId);
      if (currentIndex === -1) {
        return false;
      }
      const targetIndex = Math.min(
        sorted.length - 1,
        Math.max(0, currentIndex + direction)
      );
      if (targetIndex === currentIndex) {
        return false;
      }
      const targetId = sorted[targetIndex].id;
      console.log("[CommandFocus] selectNeighbor", {
        direction: direction === 1 ? "down" : "up",
        scopeId: activeScope,
        fromParticipantId: currentId,
        toParticipantId: targetId,
      });
      setIsInsideParticipant(false);
      setActiveParticipantId(targetId);
      return true;
    },
    [
      activeParticipantId,
      activeScope,
      getSortedParticipants,
      resolveParticipantId,
    ]
  );

  const handleKeyDown = useCallback(
    (event: CommandFocusKeyboardEvent) => {
      if (!activeScope) {
        return;
      }
      console.groupCollapsed("[CommandFocus] handleKeyDown", {
        key: event.key,
        scopeId: activeScope,
        defaultPrevented: event.defaultPrevented,
        altKey: event.altKey,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
        shiftKey: event.shiftKey,
        target: event.target,
      });
      try {
        const insideModulesController =
          insideModulesControllersRef.current.get(activeScope) ?? null;
        const structureState = insideModulesController?.getState();
        const previousStructureMode =
          structureState?.isStructureMode ?? false;
        const normalizedKey =
          typeof event.key === "string" ? event.key.toLowerCase() : "";
        const eventTarget = event.target;
        const isTargetInScope =
          eventTarget instanceof HTMLElement &&
          Boolean(
            eventTarget.closest(`[data-command-scope="${activeScope}"]`)
          );

        const macShortcut = event.metaKey;
        const ctrlShortcut = !isMacPlatform && event.ctrlKey;
        if (
          insideModulesController &&
          normalizedKey === "ù" &&
          (macShortcut || ctrlShortcut)
        ) {
          const comboLabel = macShortcut ? "Cmd+ù" : "Ctrl+ù";
          console.log(`[CommandFocus] keyDown: ${comboLabel} (toggle structure mode)`, {
            scopeId: activeScope,
          });
          event.preventDefault();
          const nextState = insideModulesController.toggleStructureMode();
          console.log("[CommandFocus] structure mode state", {
            scopeId: activeScope,
            previousMode: previousStructureMode,
            nextMode: nextState.isStructureMode,
            currentModuleId: nextState.currentModuleId,
          });
          if (nextState.isStructureMode) {
            exitInside();
          } else {
            const entered = enterInside(nextState.currentModuleId ?? undefined);
            if (!entered) {
              insideModulesController.focusCurrentModule();
            }
          }
          return;
        }

        const isStructureModeActive =
          Boolean(structureState?.isStructureMode) && Boolean(insideModulesController);

        if (isStructureModeActive && insideModulesController) {
          const hasStructureModifier = event.ctrlKey || event.metaKey;
          if (!hasStructureModifier) {
            return;
          }
          const consumeStructureEvent = (reason: string) => {
            console.log("[CommandFocus] structure-mode event", reason, {
              currentModuleId: structureState?.currentModuleId,
            });
            event.preventDefault();
            const maybeNative = event as KeyboardEvent;
            if (typeof maybeNative.stopImmediatePropagation === "function") {
              maybeNative.stopImmediatePropagation();
            } else if ("stopPropagation" in event) {
              event.stopPropagation();
            }
          };
          if (event.key === "ArrowDown") {
            if (event.shiftKey) {
              consumeStructureEvent("swap next");
              insideModulesController.swapWithNext();
            } else {
              consumeStructureEvent("select next");
              insideModulesController.selectNextModule();
            }
            return;
          }
          if (event.key === "ArrowUp") {
            if (event.shiftKey) {
              consumeStructureEvent("swap previous");
              insideModulesController.swapWithPrevious();
            } else {
              consumeStructureEvent("select previous");
              insideModulesController.selectPreviousModule();
            }
            return;
          }
        }

        if (!isTargetInScope) {
          console.log("[CommandFocus] Event target outside scope, ignore.");
          return;
        }

        if (event.defaultPrevented) {
          console.log("[CommandFocus] Event already prevented, abort.");
          return;
        }

        if (event.altKey || event.metaKey || event.ctrlKey) {
          console.log("[CommandFocus] Modifier pressed, ignore.");
          return;
        }

        if (!isInsideParticipant) {
          if (event.key === "ArrowDown") {
            console.log(
              "[CommandFocus] keyDown: ArrowDown (selectNeighbor down)"
            );
            const handled = selectNeighbor(1);
            if (handled) {
              event.preventDefault();
            }
            return;
          }
          if (event.key === "ArrowUp") {
            console.log("[CommandFocus] keyDown: ArrowUp (selectNeighbor up)");
            const handled = selectNeighbor(-1);
            if (handled) {
              event.preventDefault();
            }
            return;
          }
          if (event.key === "Enter" || event.key === " ") {
            console.log("[CommandFocus] keyDown: Enter/Space (enterInside)");
            const entered = enterInside();
            if (entered) {
              event.preventDefault();
            }
            return;
          }
          if (event.key === "Delete") {
            console.log("[CommandFocus] keyDown: Delete (remove participant)");
            const participant = getParticipant(activeScope, activeParticipantId);
            if (participant?.handlers?.onRemove) {
              participant.handlers.onRemove();
              event.preventDefault();
            }
          }
          return;
        }

        if (event.key === "Escape") {
          console.log("[CommandFocus] keyDown: Escape (exitInside)");
          const exited = exitInside();
          if (exited) {
            event.preventDefault();
          }
          return;
        }

        if (event.key === "ArrowDown") {
          console.log("[CommandFocus] keyDown: ArrowDown (move-down)");
          sendInsideCommand("move-down", event);
          event.preventDefault();
          return;
        }
        if (event.key === "ArrowUp") {
          console.log("[CommandFocus] keyDown: ArrowUp (move-up)");
          sendInsideCommand("move-up", event);
          event.preventDefault();
          return;
        }
        if (event.key === "Enter" && !event.shiftKey) {
          console.log("[CommandFocus] keyDown: Enter (insert-after)");
          const handled = sendInsideCommand("insert-after", event);
          if (handled) {
            event.preventDefault();
          }
          return;
        }
        if (event.key === "Tab") {
          const command = event.shiftKey ? "outdent" : "indent";
          console.log("[CommandFocus] keyDown: Tab", {
            shiftKey: event.shiftKey,
            command,
          });
          const handled = event.shiftKey
            ? sendInsideCommand("outdent", event)
            : sendInsideCommand("indent", event);
          if (handled) {
            event.preventDefault();
          }
          return;
        }
        if (event.key === " " || event.code === "Space") {
          console.log("[CommandFocus] keyDown: Space (toggle)");
          sendInsideCommand("toggle", event);
          event.preventDefault();
          return;
        }
        if (event.key === "Backspace" || event.key === "Delete") {
          console.log("[CommandFocus] keyDown: Backspace/Delete (remove)");
          const handled = sendInsideCommand("remove", event);
          if (handled) {
            event.preventDefault();
          }
        }
      } finally {
        console.groupEnd();
      }
    },
    [
      activeParticipantId,
      activeScope,
      enterInside,
      exitInside,
      getParticipant,
      isInsideParticipant,
      selectNeighbor,
      isMacPlatform,
      sendInsideCommand,
    ]
  );


  useEffect(() => {
    if (!activeScope) {
      // Optionnel : reset si on sort du scope
      if (activeParticipantId !== null) {
        setActiveParticipantId(null);
      }
      return;
    }

    const nextId = resolveParticipantId(activeScope, activeParticipantId);

    // Crucial pour éviter la boucle : ne pas setter si rien ne change
    if (nextId !== activeParticipantId) {
      setActiveParticipantId(nextId);
    }
  }, [activeScope, activeParticipantId, resolveParticipantId]);

  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      handleKeyDown(event as unknown as CommandFocusKeyboardEvent);
    };
    window.addEventListener("keydown", listener, true);
    return () => {
      window.removeEventListener("keydown", listener, true);
    };
  }, [handleKeyDown]);
  const value = useMemo(
    () => ({
      activeScope,
      activeParticipantId,
      isInsideParticipant,
      setActiveScope,
      setActiveParticipant,
      enterInside,
      exitInside,
      handleKeyDown,
      sendInsideCommand,
      registerParticipant,
      updateParticipant,
      setInsideModulesController,
    }),
    [
      activeScope,
      activeParticipantId,
      enterInside,
      exitInside,
      handleKeyDown,
      isInsideParticipant,
      registerParticipant,
      setInsideModulesController,
      sendInsideCommand,
      setActiveParticipant,
      setActiveScope,
      updateParticipant,
    ]
  );

  return (
    <CommandFocusControllerContext.Provider value={value}>
      {children}
    </CommandFocusControllerContext.Provider>
  );
}

export function useCommandFocusController() {
  const context = useContext(CommandFocusControllerContext);
  if (!context) {
    throw new Error(
      "useCommandFocusController must be used within CommandFocusControllerProvider"
    );
  }
  return context;
}

export function useCommandFocusParticipant(
  scopeId: CommandFocusScopeId,
  config: CommandFocusParticipantConfig
) {
  const controller = useCommandFocusController();
  const { id, order, type, handlers } = config;

  useEffect(
    () =>
      controller.registerParticipant(scopeId, {
        id,
        order: 0,
      }),
    [controller, scopeId, id]
  );

  useEffect(() => {
    controller.updateParticipant(scopeId, id, { order, type, handlers });
  }, [controller, scopeId, id, order, type, handlers]);

  const isActive =
    controller.activeScope === scopeId && controller.activeParticipantId === id;
  const isInside = isActive && controller.isInsideParticipant;

  return { isActive, isInside };
}
