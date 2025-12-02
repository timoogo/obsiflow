import type { KeyboardEvent } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Module } from "./card-modules.logic";
import { flattenModules } from "./card-modules.tree";
import type { CardModuleRemoveResult } from "./useCardModules";

export type InteractionMode = "modules-list" | "inside-module";

type UseCardKeyboardNavigationParams = {
  modules: Module[];
  onRemoveModule: (moduleId: string) => CardModuleRemoveResult;
  onMoveModule: (moduleId: string, direction: -1 | 1) => void;
};

export function useCardKeyboardNavigation({
  modules,
  onRemoveModule,
  onMoveModule,
}: UseCardKeyboardNavigationParams) {
  const [selectedModuleId, setSelectedModuleId] = useState<string | null>(null);
  const [interactionMode, setInteractionMode] = useState<InteractionMode>("modules-list");
  const moduleRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const setModuleRef = useCallback((moduleId: string, node: HTMLDivElement | null) => {
    if (node) {
      moduleRefs.current.set(moduleId, node);
    } else {
      moduleRefs.current.delete(moduleId);
    }
  }, []);

  const focusModuleContainer = useCallback((moduleId: string | null) => {
    if (!moduleId) return;
    const target = moduleRefs.current.get(moduleId);
    target?.focus();
  }, []);

  const focusFirstInteractiveElement = useCallback((moduleId: string | null) => {
    if (!moduleId) return false;
    const container = moduleRefs.current.get(moduleId);
    if (!container) return false;
    const selector = "input, textarea, button, select, [contenteditable='true'], [tabindex]";
    const first = container.querySelector<HTMLElement>(selector);
    if (first) {
      first.focus();
      return true;
    }
    return false;
  }, []);

  useEffect(() => {
    if (!selectedModuleId) return;
    if (interactionMode !== "modules-list") return;
    const target = moduleRefs.current.get(selectedModuleId);
    target?.focus();
  }, [selectedModuleId, interactionMode]);

  useEffect(() => {
    if (!selectedModuleId) return;
    const flat = flattenModules(modules);
    if (!flat.some((mod) => mod.id === selectedModuleId)) {
      setSelectedModuleId(flat[0]?.id ?? null);
      setInteractionMode("modules-list");
    }
  }, [modules, selectedModuleId, setInteractionMode, setSelectedModuleId]);

  const enterModuleInteraction = useCallback(
    (moduleId: string) => {
      setSelectedModuleId(moduleId);
      const focused = focusFirstInteractiveElement(moduleId);
      if (focused) {
        setInteractionMode("inside-module");
      }
    },
    [focusFirstInteractiveElement],
  );

  const exitModuleInteraction = useCallback(() => {
    setInteractionMode("modules-list");
    focusModuleContainer(selectedModuleId);
  }, [focusModuleContainer, selectedModuleId]);

  const handleModuleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>, moduleId: string) => {
      if (event.target !== event.currentTarget) {
        return;
      }
      if (interactionMode !== "modules-list") return;
      const flat = flattenModules(modules);
      const currentIndex = flat.findIndex((mod) => mod.id === moduleId);
      if (currentIndex === -1) return;

      if (event.key === "ArrowDown") {
        event.preventDefault();
        const next = flat[Math.min(flat.length - 1, currentIndex + 1)];
        if (next) {
          setSelectedModuleId(next.id);
        }
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        const prev = flat[Math.max(0, currentIndex - 1)];
        if (prev) {
          setSelectedModuleId(prev.id);
        }
      } else if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        enterModuleInteraction(moduleId);
      } else if (event.key === "Delete") {
        event.preventDefault();
        const result = onRemoveModule(moduleId);
        if (result.removed) {
          setSelectedModuleId(result.fallbackSelectedId);
          setInteractionMode("modules-list");
        }
      }
    },
    [enterModuleInteraction, interactionMode, modules, onRemoveModule],
  );

  const handleModuleKeyDownCapture = useCallback(
    (event: KeyboardEvent<HTMLDivElement>, moduleId: string) => {
      if (interactionMode !== "inside-module") {
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        exitModuleInteraction();
        return;
      }
      if (event.key === "ArrowUp" || event.key === "ArrowDown") {
        event.preventDefault();
        const direction = event.key === "ArrowUp" ? -1 : 1;
        onMoveModule(moduleId, direction);
        requestAnimationFrame(() => {
          if (!focusFirstInteractiveElement(moduleId)) {
            focusModuleContainer(moduleId);
          }
        });
        return;
      }
      if (event.key === "Tab") {
        const container = moduleRefs.current.get(moduleId);
        if (!container) return;
        const focusables = Array.from(
          container.querySelectorAll<HTMLElement>(
            "input, textarea, button, select, [contenteditable='true'], [tabindex]",
          ),
        ).filter((el) => !el.hasAttribute("disabled") && el.tabIndex !== -1);
        if (focusables.length === 0) {
          event.preventDefault();
          exitModuleInteraction();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;
        if (!event.shiftKey && active === last) {
          event.preventDefault();
          exitModuleInteraction();
        } else if (event.shiftKey && active === first) {
          event.preventDefault();
          exitModuleInteraction();
        }
      }
    },
    [exitModuleInteraction, focusFirstInteractiveElement, focusModuleContainer, interactionMode, onMoveModule],
  );

  const handleModuleClick = useCallback((moduleId: string) => {
    setSelectedModuleId(moduleId);
    setInteractionMode("modules-list");
  }, []);

  const handleModuleFocus = useCallback((moduleId: string) => {
    setSelectedModuleId(moduleId);
  }, []);

  const state = useMemo(
    () => ({
      selectedModuleId,
      interactionMode,
    }),
    [interactionMode, selectedModuleId],
  );

  return {
    ...state,
    setSelectedModuleId,
    setInteractionMode,
    registerModuleRef: setModuleRef,
    focusModuleContainer,
    focusFirstInteractiveElement,
    enterModuleInteraction,
    exitModuleInteraction,
    handleModuleKeyDown,
    handleModuleKeyDownCapture,
    handleModuleClick,
    handleModuleFocus,
  };
}
