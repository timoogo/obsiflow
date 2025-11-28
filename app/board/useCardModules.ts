import type { DragEvent } from "react";
import { useCallback, useRef, useState } from "react";
import type {
  ChecklistItem,
  Module,
} from "./card-modules.logic";
import {
  createChecklistModule,
  createFileContextModule,
  createMeetingNotesModule,
  createTextareaModule,
  generateId,
} from "./card-modules.logic";
import {
  moveModuleWithinList,
  removeModuleFromTree,
  reorderModules,
  updateModuleTree,
  flattenModules,
} from "./card-modules.tree";

export type CardModuleRemoveResult = {
  removed: boolean;
  modules: Module[];
  fallbackSelectedId: string | null;
};

export type CardModuleDropResult = {
  moved: boolean;
  sourceId: string | null;
};

export function useCardModules() {
  const [modules, setModules] = useState<Module[]>([]);
  const dragSourceId = useRef<string | null>(null);

  const handleRemoveModule = useCallback((moduleId: string): CardModuleRemoveResult => {
    let removed = false;
    let nextModules: Module[] = [];
    setModules((prev) => {
      const result = removeModuleFromTree(prev, moduleId);
      removed = result.removed;
      nextModules = result.removed ? result.modules : prev;
      return result.removed ? result.modules : prev;
    });
    const fallbackSelectedId = removed ? flattenModules(nextModules)[0]?.id ?? null : null;
    return { removed, modules: nextModules, fallbackSelectedId };
  }, []);

  const handleMoveModule = useCallback((moduleId: string, direction: -1 | 1) => {
    let moved = false;
    setModules((prev) => {
      const result = moveModuleWithinList(prev, moduleId, direction);
      moved = result.moved;
      return result.moved ? result.modules : prev;
    });
    return moved;
  }, []);

  const handleAddChecklistModule = useCallback(() => {
    let createdId: string | null = null;
    setModules((prev) => {
      const module = createChecklistModule();
      createdId = module.id;
      return [...prev, module];
    });
    return createdId;
  }, []);

  const handleAddTextareaModule = useCallback(() => {
    let createdId: string | null = null;
    setModules((prev) => {
      const module = createTextareaModule();
      createdId = module.id;
      return [...prev, module];
    });
    return createdId;
  }, []);

  const handleAddFileContextModule = useCallback(() => {
    let createdId: string | null = null;
    setModules((prev) => {
      const module = createFileContextModule();
      createdId = module.id;
      return [...prev, module];
    });
    return createdId;
  }, []);

  const handleAddMeetingNotesModule = useCallback(() => {
    let createdId: string | null = null;
    setModules((prev) => {
      const module = createMeetingNotesModule();
      createdId = module.id;
      return [...prev, module];
    });
    return createdId;
  }, []);

  const handleChecklistDraftChange = useCallback((moduleId: string, value: string) => {
    setModules((prev) => {
      const result = updateModuleTree(prev, moduleId, (module) => {
        if (module.kind !== "checklist") return module;
        return { ...module, draft: value };
      });
      return result.changed ? result.modules : prev;
    });
  }, []);

  const handleChecklistAddItem = useCallback((moduleId: string) => {
    setModules((prev) => {
      const result = updateModuleTree(prev, moduleId, (module) => {
        if (module.kind !== "checklist") return module;
        const draft = (module.draft ?? "").trim();
        if (!draft) return module;
        const nextItem: ChecklistItem = { id: generateId(), label: draft, checked: false };
        return {
          ...module,
          config: { items: [...module.config.items, nextItem] },
          draft: "",
        };
      });
      return result.changed ? result.modules : prev;
    });
  }, []);

  const handleChecklistToggleItem = useCallback((moduleId: string, itemId: string) => {
    setModules((prev) => {
      const result = updateModuleTree(prev, moduleId, (module) => {
        if (module.kind !== "checklist") return module;
        return {
          ...module,
          config: {
            items: module.config.items.map((item) =>
              item.id === itemId ? { ...item, checked: !item.checked } : item,
            ),
          },
        };
      });
      return result.changed ? result.modules : prev;
    });
  }, []);

  const handleChecklistRemoveItem = useCallback((moduleId: string, itemId: string) => {
    setModules((prev) => {
      const result = updateModuleTree(prev, moduleId, (module) => {
        if (module.kind !== "checklist") return module;
        return {
          ...module,
          config: {
            items: module.config.items.filter((item) => item.id !== itemId),
          },
        };
      });
      return result.changed ? result.modules : prev;
    });
  }, []);

  const handleTextareaChange = useCallback((moduleId: string, value: string) => {
    setModules((prev) => {
      const result = updateModuleTree(prev, moduleId, (module) => {
        if (module.kind !== "textarea") return module;
        return {
          ...module,
          config: { content: value },
        };
      });
      return result.changed ? result.modules : prev;
    });
  }, []);

  const handleFileContextDraftChange = useCallback((moduleId: string, value: string) => {
    setModules((prev) => {
      const result = updateModuleTree(prev, moduleId, (module) => {
        if (module.kind !== "fileContext") return module;
        return { ...module, draft: value };
      });
      return result.changed ? result.modules : prev;
    });
  }, []);

  const handleFileContextAddLink = useCallback((moduleId: string) => {
    setModules((prev) => {
      const result = updateModuleTree(prev, moduleId, (module) => {
        if (module.kind !== "fileContext") return module;
        const alias = (module.draft ?? "").trim();
        if (!alias || module.config.files.includes(alias)) {
          return { ...module, draft: "" };
        }
        return {
          ...module,
          config: { files: [...module.config.files, alias] },
          draft: "",
        };
      });
      return result.changed ? result.modules : prev;
    });
  }, []);

  const handleFileContextRemoveLink = useCallback((moduleId: string, alias: string) => {
    setModules((prev) => {
      const result = updateModuleTree(prev, moduleId, (module) => {
        if (module.kind !== "fileContext") return module;
        return {
          ...module,
          config: {
            files: module.config.files.filter((entry) => entry !== alias),
          },
        };
      });
      return result.changed ? result.modules : prev;
    });
  }, []);

  const handleModuleDragStart = useCallback((moduleId: string) => {
    dragSourceId.current = moduleId;
  }, []);

  const handleModuleDragOver = useCallback(
    (event: DragEvent<HTMLDivElement>, targetId: string) => {
      if (!dragSourceId.current || dragSourceId.current === targetId) {
        return;
      }
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
    },
    [],
  );

  const handleModuleDrop = useCallback(
    (targetId: string): CardModuleDropResult => {
      const sourceId = dragSourceId.current;
      dragSourceId.current = null;
      if (!sourceId || sourceId === targetId) return { moved: false, sourceId };
      let moved = false;
      setModules((prev) => {
        const result = reorderModules(prev, sourceId, targetId);
        moved = result.moved;
        return result.moved ? result.modules : prev;
      });
      return { moved, sourceId };
    },
    [],
  );

  const handleModuleDragEnd = useCallback(() => {
    dragSourceId.current = null;
  }, []);

  return {
    modules,
    setModules,
    handleRemoveModule,
    handleMoveModule,
    handleAddChecklistModule,
    handleAddTextareaModule,
    handleAddFileContextModule,
    handleAddMeetingNotesModule,
    handleChecklistDraftChange,
    handleChecklistAddItem,
    handleChecklistToggleItem,
    handleChecklistRemoveItem,
    handleTextareaChange,
    handleFileContextDraftChange,
    handleFileContextAddLink,
    handleFileContextRemoveLink,
    handleModuleDragStart,
    handleModuleDragOver,
    handleModuleDrop,
    handleModuleDragEnd,
  };
}
