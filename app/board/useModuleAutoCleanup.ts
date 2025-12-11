"use client";

import { useCallback, useEffect, useRef } from "react";

import type { Module } from "./card-modules.logic";

const MODULE_FRESH_DURATION_MS = 4000;
const MODULE_CLEANUP_DELAY_MS = 1200;

function isModuleEmpty(module: Module): boolean {
  if (module.kind === "textarea") {
    return !module.config.content.trim();
  }
  if (module.kind === "checklist") {
    return module.config.items.length === 0;
  }
  if (module.kind === "fileContext") {
    return !module.config.files.some((entry) => {
      const path = entry.path.trim();
      const label = (entry.label ?? "").trim();
      return path.length > 0 || label.length > 0;
    });
  }
  return false;
}

type UseModuleAutoCleanupOptions = {
  modules: Module[];
  selectedModuleId: string | null;
  isStructureMode: boolean;
  onRemoveModule: (moduleId: string) => void;
};

export function useModuleAutoCleanup({
  modules,
  selectedModuleId,
  isStructureMode,
  onRemoveModule,
}: UseModuleAutoCleanupOptions) {
  const cleanupTimersRef = useRef<
    Map<string, ReturnType<typeof setTimeout>>
  >(new Map());
  const freshUntilRef = useRef<Map<string, number>>(new Map());
  const modulesRef = useRef(modules);
  const selectedModuleRef = useRef<string | null>(selectedModuleId);
  const structureModeRef = useRef(isStructureMode);
  const previousSelectedModuleRef = useRef<string | null>(null);
  const interactingModulesRef = useRef<Set<string>>(new Set());
  const freshModulesRef = useRef<Set<string>>(new Set());
  const knownModuleIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    modulesRef.current = modules;
  }, [modules]);

  useEffect(() => {
    selectedModuleRef.current = selectedModuleId;
  }, [selectedModuleId]);

  useEffect(() => {
    structureModeRef.current = isStructureMode;
    if (isStructureMode) {
      cleanupTimersRef.current.forEach((timeoutId) => {
        clearTimeout(timeoutId);
      });
      cleanupTimersRef.current.clear();
    }
  }, [isStructureMode]);

  useEffect(() => {
    const existingIds = new Set(modules.map((module) => module.id));
    const previousIds = knownModuleIdsRef.current;
    modules.forEach((module) => {
      if (!previousIds.has(module.id)) {
        freshModulesRef.current.add(module.id);
      }
    });
    previousIds.forEach((moduleId) => {
      if (!existingIds.has(moduleId)) {
        freshModulesRef.current.delete(moduleId);
      }
    });
    knownModuleIdsRef.current = existingIds;
    cleanupTimersRef.current.forEach((timeoutId, moduleId) => {
      if (!existingIds.has(moduleId)) {
        clearTimeout(timeoutId);
        cleanupTimersRef.current.delete(moduleId);
      }
    });
    freshUntilRef.current.forEach((_, moduleId) => {
      if (!existingIds.has(moduleId)) {
        freshUntilRef.current.delete(moduleId);
      }
    });
    interactingModulesRef.current.forEach((moduleId) => {
      if (!existingIds.has(moduleId)) {
        interactingModulesRef.current.delete(moduleId);
      }
    });
  }, [modules]);

  useEffect(() => {
    const timers = cleanupTimersRef.current;
    return () => {
      timers.forEach((timeoutId) => clearTimeout(timeoutId));
      timers.clear();
    };
  }, []);

  const keepModuleAlive = useCallback((moduleId: string | null) => {
    if (!moduleId) return;
    freshUntilRef.current.set(moduleId, Date.now() + MODULE_FRESH_DURATION_MS);
    const existingTimeout = cleanupTimersRef.current.get(moduleId);
    if (existingTimeout) {
      clearTimeout(existingTimeout);
      cleanupTimersRef.current.delete(moduleId);
    }
  }, []);

  const runCleanupCheck = useCallback(
    function handleCleanup(moduleId: string) {
      cleanupTimersRef.current.delete(moduleId);
      if (structureModeRef.current) {
        return;
      }
      const targetModule = modulesRef.current.find(
        (entry) => entry.id === moduleId
      );
      if (!targetModule) {
        freshUntilRef.current.delete(moduleId);
        return;
      }
      if (selectedModuleRef.current === moduleId) {
        return;
      }
      if (freshModulesRef.current.has(moduleId)) {
        return;
      }
      if (interactingModulesRef.current.has(moduleId)) {
        return;
      }
      if (!isModuleEmpty(targetModule)) {
        return;
      }
      const freshUntil = freshUntilRef.current.get(moduleId) ?? 0;
      const now = Date.now();
      if (freshUntil > now) {
        const delay = Math.max(MODULE_CLEANUP_DELAY_MS, freshUntil - now);
        const timeoutId = setTimeout(() => handleCleanup(moduleId), delay);
        cleanupTimersRef.current.set(moduleId, timeoutId);
        return;
      }
      onRemoveModule(moduleId);
    },
    [onRemoveModule]
  );

  const requestEmptyModuleCleanup = useCallback(
    (moduleId: string | null) => {
      if (!moduleId) return;
      if (structureModeRef.current) {
        return;
      }
      if (cleanupTimersRef.current.has(moduleId)) {
        return;
      }
      const targetModule = modulesRef.current.find(
        (entry) => entry.id === moduleId
      );
      if (!targetModule) return;
      if (selectedModuleRef.current === moduleId) {
        return;
      }
      if (freshModulesRef.current.has(moduleId)) {
        return;
      }
      if (interactingModulesRef.current.has(moduleId)) {
        return;
      }
      if (!isModuleEmpty(targetModule)) {
        return;
      }
      const timeoutId = setTimeout(
        () => runCleanupCheck(moduleId),
        MODULE_CLEANUP_DELAY_MS
      );
      cleanupTimersRef.current.set(moduleId, timeoutId);
    },
    [runCleanupCheck]
  );

  const handleModuleInteractionChange = useCallback(
    (moduleId: string, isActive: boolean) => {
      if (!moduleId) return;
      if (isActive) {
        if (!interactingModulesRef.current.has(moduleId)) {
          interactingModulesRef.current.add(moduleId);
        }
        if (freshModulesRef.current.has(moduleId)) {
          freshModulesRef.current.delete(moduleId);
        }
        keepModuleAlive(moduleId);
        return;
      }
      if (!interactingModulesRef.current.has(moduleId)) {
        return;
      }
      interactingModulesRef.current.delete(moduleId);
      requestEmptyModuleCleanup(moduleId);
    },
    [keepModuleAlive, requestEmptyModuleCleanup]
  );

  useEffect(() => {
    if (selectedModuleId) {
      keepModuleAlive(selectedModuleId);
    }
  }, [keepModuleAlive, selectedModuleId]);

  useEffect(() => {
    const previous = previousSelectedModuleRef.current;
    if (previous && previous !== selectedModuleId) {
      freshModulesRef.current.delete(previous);
      requestEmptyModuleCleanup(previous);
    }
    previousSelectedModuleRef.current = selectedModuleId;
  }, [requestEmptyModuleCleanup, selectedModuleId]);

  useEffect(() => {
    if (isStructureMode) {
      return;
    }
    modules.forEach((module) => {
      if (module.id === selectedModuleId) {
        return;
      }
      if (freshModulesRef.current.has(module.id)) {
        return;
      }
      if (interactingModulesRef.current.has(module.id)) {
        return;
      }
      if (!isModuleEmpty(module)) {
        return;
      }
      requestEmptyModuleCleanup(module.id);
    });
  }, [
    isStructureMode,
    modules,
    requestEmptyModuleCleanup,
    selectedModuleId,
  ]);

  return {
    keepModuleAlive,
    requestEmptyModuleCleanup,
    handleModuleInteractionChange,
  };
}
