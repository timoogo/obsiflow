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

export type CommandFocusKeyboardEvent =
  | KeyboardEvent
  | ReactKeyboardEvent<HTMLElement>;

type CommandFocusInsideHandler = (
  event?: CommandFocusKeyboardEvent
) => boolean | void;

export type CommandFocusInsideHandlers = Partial<
  Record<CommandFocusInsideCommand, CommandFocusInsideHandler>
>;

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

type CommandFocusNavigationHandler = (direction: -1 | 1) => boolean;

type CommandFocusNavigationHandlers = {
  vertical?: CommandFocusNavigationHandler | null;
  horizontal?: CommandFocusNavigationHandler | null;
};

type CommandFocusControllerContextValue = {
  activeScope: CommandFocusScopeId | null;
  activeParticipantId: string | null;
  isInsideParticipant: boolean;
  focusNextParticipant: () => boolean;
  focusPreviousParticipant: () => boolean;
  focusNextHorizontalParticipant: () => boolean;
  focusPreviousHorizontalParticipant: () => boolean;
  setActiveScope: (scopeId: CommandFocusScopeId | null) => void;
  setActiveParticipant: (
    scopeId: CommandFocusScopeId,
    participantId: string | null
  ) => void;
  enterInside: (participantId?: string) => boolean;
  exitInside: () => boolean;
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
  registerNavigationHandlers: (
    scopeId: CommandFocusScopeId,
    handlers: CommandFocusNavigationHandlers | null
  ) => () => void;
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
  const navigationHandlersRef = useRef<
    Map<CommandFocusScopeId, CommandFocusNavigationHandlers>
  >(new Map());

  const participantsRef = useRef(participantsByScope);
  useEffect(() => {
    participantsRef.current = participantsByScope;
  }, [participantsByScope]);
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

  const registerNavigationHandlers = useCallback(
    (
      scopeId: CommandFocusScopeId,
      handlers: CommandFocusNavigationHandlers | null
    ) => {
      if (!scopeId) {
        return () => undefined;
      }
      if (!handlers) {
        navigationHandlersRef.current.delete(scopeId);
        return () => undefined;
      }
      navigationHandlersRef.current.set(scopeId, handlers);
      return () => {
        const current = navigationHandlersRef.current.get(scopeId);
        if (current === handlers) {
          navigationHandlersRef.current.delete(scopeId);
        }
      };
    },
    []
  );

  const runNavigationHandler = useCallback(
    (axis: "vertical" | "horizontal", direction: -1 | 1) => {
      if (!activeScope) {
        return false;
      }
      const handlers = navigationHandlersRef.current.get(activeScope);
      if (!handlers) {
        return false;
      }
      const handler =
        axis === "horizontal" ? handlers.horizontal : handlers.vertical;
      if (!handler) {
        return false;
      }
      const result = handler(direction);
      return result !== false;
    },
    [activeScope]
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

  const focusNextParticipant = useCallback(
    () => {
      if (runNavigationHandler("vertical", 1)) {
        return true;
      }
      return selectNeighbor(1);
    },
    [runNavigationHandler, selectNeighbor]
  );

  const focusPreviousParticipant = useCallback(
    () => {
      if (runNavigationHandler("vertical", -1)) {
        return true;
      }
      return selectNeighbor(-1);
    },
    [runNavigationHandler, selectNeighbor]
  );

  const focusNextHorizontalParticipant = useCallback(
    () => {
      if (runNavigationHandler("horizontal", 1)) {
        return true;
      }
      return selectNeighbor(1);
    },
    [runNavigationHandler, selectNeighbor]
  );

  const focusPreviousHorizontalParticipant = useCallback(
    () => {
      if (runNavigationHandler("horizontal", -1)) {
        return true;
      }
      return selectNeighbor(-1);
    },
    [runNavigationHandler, selectNeighbor]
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

  const value = useMemo(
    () => ({
      activeScope,
      activeParticipantId,
      isInsideParticipant,
      focusNextParticipant,
      focusPreviousParticipant,
      focusNextHorizontalParticipant,
      focusPreviousHorizontalParticipant,
      setActiveScope,
      setActiveParticipant,
      enterInside,
      exitInside,
      sendInsideCommand,
      registerParticipant,
      updateParticipant,
      registerNavigationHandlers,
    }),
    [
      activeScope,
      activeParticipantId,
      enterInside,
      exitInside,
      focusNextParticipant,
      focusPreviousParticipant,
      focusNextHorizontalParticipant,
      focusPreviousHorizontalParticipant,
      isInsideParticipant,
      registerParticipant,
      registerNavigationHandlers,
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
  const {
    registerParticipant,
    updateParticipant,
    activeScope,
    activeParticipantId,
    isInsideParticipant,
  } = useCommandFocusController();
  const { id, order, type, handlers } = config;

  useEffect(
    () =>
      registerParticipant(scopeId, {
        id,
        order: 0,
      }),
    [registerParticipant, scopeId, id]
  );

  useEffect(() => {
    updateParticipant(scopeId, id, { order, type, handlers });
  }, [updateParticipant, scopeId, id, order, type, handlers]);

  const isActive =
    activeScope === scopeId && activeParticipantId === id;
  const isInside = isActive && isInsideParticipant;

  return { isActive, isInside };
}
