"use client";

import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import type { Module } from "./card-modules.logic";
import { flattenModules } from "./card-modules.tree";

export type ModulesStructureControllerState = {
  currentModuleId: string | null;
  isStructureMode: boolean;
};

export type ModulesStructureController = {
  getState: () => ModulesStructureControllerState;
  toggleStructureMode: () => ModulesStructureControllerState;
  selectNextModule: () => boolean;
  selectPreviousModule: () => boolean;
  swapWithNext: () => boolean;
  swapWithPrevious: () => boolean;
  focusCurrentModule: () => boolean;
};

type ModuleDescriptor = {
  id: string;
  kind: Module["kind"];
};

type UseModulesStructureControllerOptions = {
  modules: Module[];
  selectedModuleId: string | null;
  onMoveModule: (moduleId: string, direction: -1 | 1) => boolean;
  focusModuleContainer: (moduleId: string | null) => void;
  focusFirstInteractiveElement: (moduleId: string | null) => boolean;
  resetKey?: string | number | null;
};

const STRUCTURE_LOG_PREFIX = "[ModulesStructure]";

function logStructureEvent(
  message: string,
  payload?: Record<string, unknown>
) {
  console.log(`${STRUCTURE_LOG_PREFIX} ${message}`, payload ?? {});
}

export function useModulesStructureController({
  modules,
  selectedModuleId,
  onMoveModule,
  focusModuleContainer,
  focusFirstInteractiveElement,
  resetKey: _resetKey,
}: UseModulesStructureControllerOptions) {
  void _resetKey;
  const [structureState, setStructureState] = useState<ModulesStructureControllerState>({
    currentModuleId: null,
    isStructureMode: false,
  });
  const stateRef = useRef(structureState);
  useEffect(() => {
    stateRef.current = structureState;
  }, [structureState]);

  const assignState = useCallback((nextState: ModulesStructureControllerState) => {
    stateRef.current = nextState;
    setStructureState(nextState);
  }, []);

  const orderedModules = useMemo<ModuleDescriptor[]>(() => {
    return flattenModules(modules).map((module) => ({
      id: module.id,
      kind: module.kind,
    }));
  }, [modules]);

  const moduleIndex = useMemo(() => {
    const map = new Map<string, number>();
    orderedModules.forEach((module, index) => {
      map.set(module.id, index);
    });
    return map;
  }, [orderedModules]);

  const setCurrentModuleId = useCallback(
    (moduleId: string | null) => {
      if (stateRef.current.currentModuleId === moduleId) {
        return false;
      }
      const nextState: ModulesStructureControllerState = {
        ...stateRef.current,
        currentModuleId: moduleId,
      };
      assignState(nextState);
      logStructureEvent("current module change", {
        currentModuleId: moduleId,
      });
      return true;
    },
    [assignState],
  );

  const resolveCurrentModuleId = useCallback(() => {
    const refState = stateRef.current;
    if (refState.currentModuleId && moduleIndex.has(refState.currentModuleId)) {
      return refState.currentModuleId;
    }
    if (selectedModuleId && moduleIndex.has(selectedModuleId)) {
      return selectedModuleId;
    }
    return orderedModules[0]?.id ?? null;
  }, [moduleIndex, orderedModules, selectedModuleId]);

  useEffect(() => {
    if (!selectedModuleId) {
      return;
    }
    if (!moduleIndex.has(selectedModuleId)) {
      return;
    }
    setCurrentModuleId(selectedModuleId);
  }, [moduleIndex, selectedModuleId, setCurrentModuleId]);

  useEffect(() => {
    const previousState = stateRef.current;
    const currentId = previousState.currentModuleId;
    if (!orderedModules.length) {
      if (currentId !== null) {
        assignState({
          ...previousState,
          currentModuleId: null,
        });
      }
      return;
    }
    if (currentId && moduleIndex.has(currentId)) {
      return;
    }
    const resolved = resolveCurrentModuleId();
    logStructureEvent("resolved missing current module", {
      previousModuleId: currentId,
      resolvedModuleId: resolved,
    });
    setCurrentModuleId(resolved);
  }, [
    assignState,
    moduleIndex,
    orderedModules,
    resolveCurrentModuleId,
    setCurrentModuleId,
  ]);

  const focusCurrentModule = useCallback(() => {
    const targetId = resolveCurrentModuleId();
    if (!targetId) {
      return false;
    }
    setCurrentModuleId(targetId);
    if (focusFirstInteractiveElement(targetId)) {
      return true;
    }
    focusModuleContainer(targetId);
    return true;
  }, [
    focusFirstInteractiveElement,
    focusModuleContainer,
    resolveCurrentModuleId,
    setCurrentModuleId,
  ]);

  const selectNeighbor = useCallback(
    (direction: -1 | 1) => {
      const currentId = resolveCurrentModuleId();
      if (!currentId) {
        return false;
      }
      const currentPosition = moduleIndex.get(currentId);
      if (currentPosition === undefined) {
        return false;
      }
      const targetIndex = currentPosition + direction;
      if (targetIndex < 0 || targetIndex >= orderedModules.length) {
        return false;
      }
      const targetId = orderedModules[targetIndex]?.id;
      if (!targetId || targetId === currentId) {
        return false;
      }
      setCurrentModuleId(targetId);
      return true;
    },
    [moduleIndex, orderedModules, resolveCurrentModuleId, setCurrentModuleId],
  );

  const swapWithNeighbor = useCallback(
    (direction: -1 | 1) => {
      const currentId = resolveCurrentModuleId();
      if (!currentId) {
        return false;
      }
      const currentPosition = moduleIndex.get(currentId);
      if (currentPosition === undefined) {
        return false;
      }
      const targetIndex = currentPosition + direction;
      if (targetIndex < 0 || targetIndex >= orderedModules.length) {
        return false;
      }
      const swapped = onMoveModule(currentId, direction);
      return swapped;
    },
    [moduleIndex, onMoveModule, orderedModules, resolveCurrentModuleId],
  );

  const toggleStructureMode = useCallback(() => {
    const nextMode = !stateRef.current.isStructureMode;
    const resolvedModuleId = resolveCurrentModuleId();
    const nextState: ModulesStructureControllerState = {
      currentModuleId: resolvedModuleId,
      isStructureMode: nextMode,
    };
    assignState(nextState);
    logStructureEvent("toggle structure mode", {
      previousMode: !nextMode,
      nextMode,
      currentModuleId: resolvedModuleId,
    });
    return nextState;
  }, [assignState, resolveCurrentModuleId]);

  const controller = useMemo<ModulesStructureController>(
    () => ({
      getState: () => stateRef.current,
      toggleStructureMode,
      selectNextModule: () => selectNeighbor(1),
      selectPreviousModule: () => selectNeighbor(-1),
      swapWithNext: () => swapWithNeighbor(1),
      swapWithPrevious: () => swapWithNeighbor(-1),
      focusCurrentModule,
    }),
    [focusCurrentModule, selectNeighbor, swapWithNeighbor, toggleStructureMode],
  );

  return {
    state: structureState,
    controller,
  };
}
