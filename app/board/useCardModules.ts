import type { DragEvent } from "react";
import { useCallback, useRef, useState } from "react";
import type { ChecklistItem, DateModuleConfig, Module } from "./card-modules.logic";
import {
  createChecklistModule,
  createDateModule,
  createFileContextEntry,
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
import {
  indentChecklistItem,
  insertChecklistChild,
  insertChecklistSibling,
  outdentChecklistItem,
  removeChecklistItem,
  toggleChecklistItem,
  updateChecklistItemLabel,
} from "./checklist.tree";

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

  const handleAddDateModule = useCallback((config: DateModuleConfig) => {
    let createdId: string | null = null;
    setModules((prev) => {
      const module = createDateModule(config);
      createdId = module.id;
      return [...prev, module];
    });
    return createdId;
  }, []);

  const handleChecklistAddItem = useCallback((moduleId: string) => {
    let createdId: string | null = null;
    setModules((prev) => {
      const result = updateModuleTree(prev, moduleId, (module) => {
        if (module.kind !== "checklist") return module;
        const nextItem: ChecklistItem = { id: generateId(), label: "", checked: false };
        createdId = nextItem.id;
        return {
          ...module,
          config: { items: [...module.config.items, nextItem] },
        };
      });
      return result.changed ? result.modules : prev;
    });
    return createdId;
  }, []);

  const handleChecklistToggleItem = useCallback((moduleId: string, itemId: string) => {
    setModules((prev) => {
      const result = updateModuleTree(prev, moduleId, (module) => {
        if (module.kind !== "checklist") return module;
        const toggleResult = toggleChecklistItem(module.config.items, itemId);
        if (!toggleResult.changed) return module;
        return {
          ...module,
          config: { items: toggleResult.items },
        };
      });
      return result.changed ? result.modules : prev;
    });
  }, []);

  const handleChecklistRemoveItem = useCallback((moduleId: string, itemId: string) => {
    setModules((prev) => {
      const result = updateModuleTree(prev, moduleId, (module) => {
        if (module.kind !== "checklist") return module;
        const removal = removeChecklistItem(module.config.items, itemId);
        if (!removal.changed) return module;
        return {
          ...module,
          config: { items: removal.items },
        };
      });
      return result.changed ? result.modules : prev;
    });
  }, []);

  const handleChecklistInsertAfter = useCallback((moduleId: string, targetItemId: string) => {
    let createdId: string | null = null;
    setModules((prev) => {
      const result = updateModuleTree(prev, moduleId, (module) => {
        if (module.kind !== "checklist") return module;
        const newItem: ChecklistItem = { id: generateId(), label: "", checked: false };
        const insertResult = insertChecklistSibling(module.config.items, targetItemId, newItem);
        if (!insertResult.changed) return module;
        createdId = newItem.id;
        return {
          ...module,
          config: { items: insertResult.items },
        };
      });
      return result.changed ? result.modules : prev;
    });
    return createdId;
  }, []);

  const handleChecklistInsertChild = useCallback((moduleId: string, targetItemId: string) => {
    let createdId: string | null = null;
    setModules((prev) => {
      const result = updateModuleTree(prev, moduleId, (module) => {
        if (module.kind !== "checklist") return module;
        const newItem: ChecklistItem = { id: generateId(), label: "", checked: false };
        const insertResult = insertChecklistChild(module.config.items, targetItemId, newItem);
        if (!insertResult.changed) return module;
        createdId = newItem.id;
        return {
          ...module,
          config: { items: insertResult.items },
        };
      });
      return result.changed ? result.modules : prev;
    });
    return createdId;
  }, []);

  const handleChecklistIndentItem = useCallback((moduleId: string, itemId: string) => {
    let moved = false;
    setModules((prev) => {
      const result = updateModuleTree(prev, moduleId, (module) => {
        if (module.kind !== "checklist") return module;
        const indentResult = indentChecklistItem(module.config.items, itemId);
        if (!indentResult.changed) return module;
        moved = true;
        return {
          ...module,
          config: { items: indentResult.items },
        };
      });
      return result.changed ? result.modules : prev;
    });
    return moved;
  }, []);

  const handleChecklistOutdentItem = useCallback((moduleId: string, itemId: string) => {
    let moved = false;
    setModules((prev) => {
      const result = updateModuleTree(prev, moduleId, (module) => {
        if (module.kind !== "checklist") return module;
        const outdentResult = outdentChecklistItem(module.config.items, itemId);
        if (!outdentResult.changed) return module;
        moved = true;
        return {
          ...module,
          config: { items: outdentResult.items },
        };
      });
      return result.changed ? result.modules : prev;
    });
    return moved;
  }, []);

  const handleChecklistItemLabelChange = useCallback(
    (moduleId: string, itemId: string, label: string) => {
      setModules((prev) => {
        const result = updateModuleTree(prev, moduleId, (module) => {
          if (module.kind !== "checklist") return module;
          const updateResult = updateChecklistItemLabel(module.config.items, itemId, label);
          if (!updateResult.changed) return module;
          return {
            ...module,
            config: { items: updateResult.items },
          };
        });
        return result.changed ? result.modules : prev;
      });
    },
    [],
  );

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

  const handleFileContextChange = useCallback(
    (
      moduleId: string,
      fileId: string,
      update: Partial<{
        path: string;
        label: string;
      }>,
    ) => {
      setModules((prev) => {
        const result = updateModuleTree(prev, moduleId, (module) => {
          if (module.kind !== "fileContext") return module;
          const index = module.config.files.findIndex((entry) => entry.id === fileId);
          if (index === -1) {
            return module;
          }
          const target = module.config.files[index];
          let changed = false;
          const nextEntry = { ...target };
          if (Object.prototype.hasOwnProperty.call(update, "path")) {
            const nextPath = (update.path ?? "").replace(/\r?\n/g, "");
            if (nextPath !== target.path) {
              nextEntry.path = nextPath;
              changed = true;
            }
          }
          if (Object.prototype.hasOwnProperty.call(update, "label")) {
            const nextLabel = (update.label ?? "").replace(/\r?\n/g, "");
            if (target.label !== nextLabel) {
              nextEntry.label = nextLabel;
              changed = true;
            }
          }
          if (!changed) {
            return module;
          }
          const files = [...module.config.files];
          files[index] = nextEntry;
          return {
            ...module,
            config: { files },
          };
        });
        return result.changed ? result.modules : prev;
      });
    },
    [],
  );

  const handleFileContextAddFile = useCallback(
    (moduleId: string, entry: { path: string; label: string }) => {
      setModules((prev) => {
        const result = updateModuleTree(prev, moduleId, (module) => {
          if (module.kind !== "fileContext") return module;
          const normalizedPath = entry.path.trim();
          const normalizedLabel = entry.label.trim();
          if (!normalizedPath || !normalizedLabel) {
            return module;
          }
          const hasDuplicate = module.config.files.some(
            (file) => file.path.trim().toLowerCase() === normalizedPath.toLowerCase(),
          );
          if (hasDuplicate) {
            return module;
          }
          return {
            ...module,
            config: {
              files: [
                ...module.config.files,
                createFileContextEntry({
                  path: normalizedPath,
                  label: normalizedLabel,
                }),
              ],
            },
          };
        });
        return result.changed ? result.modules : prev;
      });
    },
    [],
  );

  const handleFileContextRemoveFile = useCallback((moduleId: string, fileId: string) => {
    setModules((prev) => {
      const result = updateModuleTree(prev, moduleId, (module) => {
        if (module.kind !== "fileContext") return module;
        const files = module.config.files.filter((entry) => entry.id !== fileId);
        if (files.length === module.config.files.length) {
          return module;
        }
        return {
          ...module,
          config: { files },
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
    handleAddDateModule,
    handleChecklistAddItem,
    handleChecklistToggleItem,
    handleChecklistRemoveItem,
    handleChecklistInsertAfter,
    handleChecklistInsertChild,
    handleChecklistIndentItem,
    handleChecklistOutdentItem,
    handleChecklistItemLabelChange,
    handleTextareaChange,
    handleFileContextChange,
    handleFileContextAddFile,
    handleFileContextRemoveFile,
    handleModuleDragStart,
    handleModuleDragOver,
    handleModuleDrop,
    handleModuleDragEnd,
  };
}
