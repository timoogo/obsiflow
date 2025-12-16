"use client";

import {
  useCommandFocusParticipant,
  type CommandFocusInsideHandlers,
} from "@/app/shared/command-focus.controller";
import { ProjectFileCombobox } from "@/components/ProjectFileCombobox";
import { Checkbox } from "@/components/ui/checkbox";
import {
  ChevronDownIcon,
  ChevronRightIcon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react";
import type {
  Dispatch,
  DragEvent,
  JSX,
  KeyboardEvent,
  ReactNode,
  SetStateAction,
} from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  ChecklistItem,
  ChecklistModule,
  Module,
} from "./card-modules.logic";
import { MODULE_TYPE_LABELS } from "./card-modules.logic";
import { flattenModules } from "./card-modules.tree";
import { findChecklistNeighborIds, findChecklistPath } from "./checklist.tree";
import type { ModulesStructureControllerState } from "./useModulesStructureController";

type ContextFileDraft = {
  path: string;
  label: string;
  error?: string;
};

type ContextFileAnalysisStats = {
  functionsFound: number;
  constantsFound: number;
  functionsAdded: number;
  constantsAdded: number;
};

type ContextFileAnalysisEntry = {
  status: "idle" | "loading" | "success" | "error";
  message?: string;
  created?: boolean;
  updated?: boolean;
  stats?: ContextFileAnalysisStats;
};

type ContextFileAnalyzeResponse = {
  ok?: boolean;
  created?: boolean;
  updated?: boolean;
  stats?: ContextFileAnalysisStats;
  error?: string;
};

type ContextFileDocEntry = {
  status: "idle" | "copied" | "error";
  message?: string;
};

type ChecklistHandlers = {
  onAddRootItem: (moduleId: string) => string | null;
  onInsertAfter: (moduleId: string, targetItemId: string) => string | null;
  onInsertChild: (moduleId: string, targetItemId: string) => string | null;
  onToggleItem: (moduleId: string, itemId: string) => void;
  onRemoveItem: (moduleId: string, itemId: string) => void;
  onLabelChange: (moduleId: string, itemId: string, label: string) => void;
  onIndentItem: (moduleId: string, itemId: string) => boolean;
  onOutdentItem: (moduleId: string, itemId: string) => boolean;
};

type FileContextHandlers = {
  onFileChange: (
    moduleId: string,
    fileId: string,
    update: {
      path?: string;
      label?: string;
    }
  ) => void;
  onAddFile: (
    moduleId: string,
    entry: {
      path: string;
      label: string;
    }
  ) => void;
  onRemoveFile: (moduleId: string, fileId: string) => void;
};

type ModulesPanelProps = {
  modules: Module[];
  projectId: string;
  cardId: string;
  selectedModuleId: string | null;
  isInsideMode: boolean;
  structureState: ModulesStructureControllerState;
  structureSelectionId: string | null;
  onRequestEmptyCleanup: (moduleId: string | null) => void;
  onKeepModuleAlive: (moduleId: string | null) => void;
  onModuleInteractionChange: (moduleId: string, isActive: boolean) => void;
  commandScopeId: string;
  disabled: boolean;
  registerModuleRef: (moduleId: string, node: HTMLDivElement | null) => void;
  focusModuleContainer: (moduleId: string | null) => void;
  focusFirstInteractiveElement: (moduleId: string | null) => boolean;
  onModuleClick: (moduleId: string) => void;
  onModuleFocus: (moduleId: string) => void;
  onModuleDragStart: (moduleId: string) => void;
  onModuleDragOver: (
    event: DragEvent<HTMLDivElement>,
    moduleId: string
  ) => void;
  onModuleDrop: (moduleId: string) => void;
  onModuleDragEnd: () => void;
  onMoveModule: (moduleId: string, direction: -1 | 1) => void;
  onRemoveModule: (moduleId: string) => void;
  onTextareaChange: (moduleId: string, value: string) => void;
  checklistHandlers: ChecklistHandlers;
  fileContextHandlers: FileContextHandlers;
  onModuleSectionChange: (moduleId: string, section: string) => void;
  onChecklistItemFocus?: (moduleId: string, itemId: string) => void;
  checklistFocusRequest?: {
    moduleId: string;
    itemId: string;
    nonce: number;
  } | null;
  onChecklistFocusRequestHandled?: () => void;
  activeChecklistItem?: {
    moduleId: string;
    itemId: string;
  } | null;
};

export function ModulesPanel({
  modules,
  projectId,
  cardId,
  selectedModuleId,
  isInsideMode,
  structureState,
  structureSelectionId,
  onRequestEmptyCleanup,
  onKeepModuleAlive,
  onModuleInteractionChange,
  commandScopeId,
  disabled,
  registerModuleRef,
  focusModuleContainer,
  focusFirstInteractiveElement,
  onModuleClick,
  onModuleFocus,
  onModuleDragStart,
  onModuleDragOver,
  onModuleDrop,
  onModuleDragEnd,
  onMoveModule,
  onRemoveModule,
  onTextareaChange,
  checklistHandlers,
  fileContextHandlers,
  onModuleSectionChange,
  onChecklistItemFocus,
  checklistFocusRequest,
  onChecklistFocusRequestHandled,
  activeChecklistItem,
}: ModulesPanelProps) {
  const [collapsedItems, setCollapsedItems] = useState<Record<string, boolean>>(
    {}
  );
  const [draftPaths, setDraftPaths] = useState<Record<string, string>>({});
  const [newContextFileDrafts, setNewContextFileDrafts] = useState<
    Record<string, ContextFileDraft>
  >({});
  const [contextFileAnalysisState, setContextFileAnalysisState] = useState<
    Record<string, ContextFileAnalysisEntry>
  >({});
  const [contextFileDocState, setContextFileDocState] = useState<
    Record<string, ContextFileDocEntry>
  >({});
  const itemInputRefs = useRef<Map<string, HTMLInputElement>>(new Map());
  const pendingFocusRef = useRef<string | null>(null);
  const moduleOrderMap = useMemo(() => {
    const map = new Map<string, number>();
    flattenModules(modules).forEach((entry, index) => {
      map.set(entry.id, index);
    });
    return map;
  }, [modules]);

  const registerItemInput = (itemId: string, node: HTMLInputElement | null) => {
    if (node) {
      itemInputRefs.current.set(itemId, node);
    } else {
      itemInputRefs.current.delete(itemId);
    }
  };

  useEffect(() => {
    if (!pendingFocusRef.current) return;
    const target = itemInputRefs.current.get(pendingFocusRef.current);
    if (target) {
      target.focus();
      target.select();
      pendingFocusRef.current = null;
    }
  }, [modules]);

  useEffect(() => {
    if (!checklistFocusRequest) return;
    let raf: number | null = null;
    const targetModule = modules.find(
      (candidate): candidate is ChecklistModule =>
        candidate.id === checklistFocusRequest.moduleId &&
        candidate.kind === "checklist"
    );
    if (targetModule) {
      const path = findChecklistPath(
        targetModule.config.items,
        checklistFocusRequest.itemId
      );
      if (path) {
        const ancestorIds = collectAncestorIds(targetModule.config.items, path);
        if (ancestorIds.length > 0) {
          raf = requestAnimationFrame(() => {
            setCollapsedItems((prev) => {
              let next = prev;
              ancestorIds.forEach((ancestorId) => {
                if (prev[ancestorId]) {
                  if (next === prev) {
                    next = { ...prev };
                  }
                  next[ancestorId] = false;
                }
              });
              return next;
            });
          });
        }
        pendingFocusRef.current = checklistFocusRequest.itemId;
      }
    }
    onChecklistFocusRequestHandled?.();
    return () => {
      if (raf !== null) {
        cancelAnimationFrame(raf);
      }
    };
  }, [checklistFocusRequest, modules, onChecklistFocusRequestHandled]);

  useEffect(() => {
    const validFileIds = new Set<string>();
    modules.forEach((moduleEntry) => {
      if (moduleEntry.kind !== "fileContext") {
        return;
      }
      moduleEntry.config.files.forEach((file) => {
        validFileIds.add(file.id);
      });
    });
    setDraftPaths((previous) => {
      let mutated = false;
      const next: Record<string, string> = {};
      Object.entries(previous).forEach(([fileId, value]) => {
        if (validFileIds.has(fileId)) {
          next[fileId] = value;
        } else {
          mutated = true;
        }
      });
      return mutated ? next : previous;
    });
  }, [modules]);

  useEffect(() => {
    const validModuleIds = new Set(
      modules.filter((moduleEntry) => moduleEntry.kind === "fileContext").map((module) => module.id)
    );
    setNewContextFileDrafts((previous) => {
      let mutated = false;
      const next: typeof previous = {};
      Object.entries(previous).forEach(([moduleId, draft]) => {
        if (validModuleIds.has(moduleId)) {
          next[moduleId] = draft;
        } else {
          mutated = true;
        }
      });
      return mutated ? next : previous;
    });
  }, [modules]);

  useEffect(() => {
    const validContextIds = new Set<string>();
    modules.forEach((moduleEntry) => {
      if (moduleEntry.kind !== "fileContext") {
        return;
      }
      moduleEntry.config.files.forEach((file) => {
        validContextIds.add(file.contextFileId);
      });
    });
    setContextFileAnalysisState((previous) => {
      let mutated = false;
      const next: typeof previous = {};
      Object.entries(previous).forEach(([contextId, state]) => {
        if (validContextIds.has(contextId)) {
          next[contextId] = state;
        } else {
          mutated = true;
        }
      });
      return mutated ? next : previous;
    });
  }, [modules]);
  useEffect(() => {
    const validContextIds = new Set<string>();
    modules.forEach((moduleEntry) => {
      if (moduleEntry.kind !== "fileContext") {
        return;
      }
      moduleEntry.config.files.forEach((file) => {
        validContextIds.add(file.contextFileId);
      });
    });
    setContextFileDocState((previous) => {
      let mutated = false;
      const next: typeof previous = {};
      Object.entries(previous).forEach(([contextId, state]) => {
        if (validContextIds.has(contextId)) {
          next[contextId] = state;
        } else {
          mutated = true;
        }
      });
      return mutated ? next : previous;
    });
  }, [modules]);
  const analyzeContextFile = useCallback(
    async (contextFileId: string, currentPath: string) => {
      setContextFileAnalysisState((previous) => ({
        ...previous,
        [contextFileId]: { status: "loading" },
      }));
      const normalizedPath = currentPath.trim();
      if (!normalizedPath) {
        setContextFileAnalysisState((previous) => ({
          ...previous,
          [contextFileId]: {
            status: "error",
            message: "Chemin du fichier manquant.",
          },
        }));
        return;
      }
      try {
        const response = await fetch("/api/obsiflow/context-files/analyze", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            projectId,
            cardId,
            contextFileId,
            path: normalizedPath,
          }),
        });
        const payload: ContextFileAnalyzeResponse = await response
          .json()
          .catch(() => ({}));
        if (!response.ok || !payload?.ok) {
          const message =
            payload?.error ?? "Impossible d'analyser le ContextFile.";
          throw new Error(message);
        }
        const stats = payload.stats;
        const messageParts: string[] = [];
        if (payload.created) {
          messageParts.push("Fichier créé");
        }
        if (stats) {
          if ((stats.functionsAdded ?? 0) > 0) {
            const count = stats.functionsAdded;
            messageParts.push(
              `+${count} fonction${count > 1 ? "s" : ""}`
            );
          }
          if ((stats.constantsAdded ?? 0) > 0) {
            const count = stats.constantsAdded;
            messageParts.push(
              `+${count} constante${count > 1 ? "s" : ""}`
            );
          }
        }
        if (
          !stats ||
          ((stats.functionsAdded ?? 0) === 0 &&
            (stats.constantsAdded ?? 0) === 0)
        ) {
          messageParts.push(payload.updated ? "Mise à jour" : "Déjà à jour");
        }
        const message = messageParts.filter(Boolean).join(" · ") || "Déjà à jour";
        setContextFileAnalysisState((previous) => ({
          ...previous,
          [contextFileId]: {
            status: "success",
            created: Boolean(payload.created),
            updated: Boolean(payload.updated),
            message,
            stats,
          },
        }));
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "Impossible d'analyser le ContextFile.";
        setContextFileAnalysisState((previous) => ({
          ...previous,
          [contextFileId]: {
            status: "error",
            message,
          },
        }));
      }
    },
    [cardId, projectId]
  );

  const requestItemFocus = (itemId: string | null) => {
    if (!itemId) return;
    pendingFocusRef.current = itemId;
  };

  const toggleCollapseState = (itemId: string) => {
    setCollapsedItems((prev) => ({
      ...prev,
      [itemId]: !prev[itemId],
    }));
  };

  const handleOpenDocReference = useCallback(
    async (contextFileId: string) => {
      const reference = `![[${contextFileId}.md]]`;
      setContextFileDocState((previous) => ({
        ...previous,
        [contextFileId]: { status: "copied", message: "Référence copiée" },
      }));
      try {
        if (navigator?.clipboard?.writeText) {
          await navigator.clipboard.writeText(reference);
        } else {
          const textarea = document.createElement("textarea");
          textarea.value = reference;
          textarea.style.position = "fixed";
          textarea.style.opacity = "0";
          document.body.appendChild(textarea);
          textarea.select();
          document.execCommand("copy");
          document.body.removeChild(textarea);
        }
        setContextFileDocState((previous) => ({
          ...previous,
          [contextFileId]: { status: "copied", message: "Référence copiée" },
        }));
      } catch (error) {
        console.error("Unable to copy reference", error);
        setContextFileDocState((previous) => ({
          ...previous,
          [contextFileId]: {
            status: "error",
            message: "Impossible de copier la référence.",
          },
        }));
      }
    },
    []
  );

  const getVisibleChecklistIds = (checklistModule: ChecklistModule) => {
    const ids: string[] = [];
    const visit = (items: ChecklistItem[]) => {
      items.forEach((item) => {
        ids.push(item.id);
        if (item.children?.length && !collapsedItems[item.id]) {
          visit(item.children);
        }
      });
    };
    visit(checklistModule.config.items);
    return ids;
  };

  const moveFocusByOffset = (
    checklistModule: ChecklistModule,
    currentId: string,
    offset: number
  ) => {
    const visibleIds = getVisibleChecklistIds(checklistModule);
    const index = visibleIds.indexOf(currentId);
    if (index === -1) return;
    const targetId = visibleIds[index + offset];
    if (targetId) {
      requestItemFocus(targetId);
    }
  };

  const handleItemRemoval = (moduleEntry: ChecklistModule, itemId: string) => {
    const { previous, next } = findChecklistNeighborIds(
      moduleEntry.config.items,
      itemId
    );
    checklistHandlers.onRemoveItem(moduleEntry.id, itemId);
    requestItemFocus(previous ?? next ?? null);
  };

  const handleInputKeyDown = (
    event: KeyboardEvent<HTMLInputElement>,
    currentModule: ChecklistModule,
    item: ChecklistItem,
    isInsideActiveModule: boolean
  ) => {
    if (isInsideActiveModule || disabled) {
      return;
    }
    if (event.key === "Enter" && !event.shiftKey) {
      if (event.currentTarget.value.trim() === "") {
        return;
      }
      event.preventDefault();
      const newId = checklistHandlers.onInsertAfter(currentModule.id, item.id);
      if (newId) {
        requestItemFocus(newId);
      }
      return;
    }
    if (event.key === "Tab" && !event.shiftKey) {
      event.preventDefault();
      const moved = checklistHandlers.onIndentItem(currentModule.id, item.id);
      if (moved) {
        requestItemFocus(item.id);
      }
      return;
    }
    if (event.key === "Tab" && event.shiftKey) {
      event.preventDefault();
      const moved = checklistHandlers.onOutdentItem(currentModule.id, item.id);
      if (moved) {
        requestItemFocus(item.id);
      }
      return;
    }
    if (
      (event.key === "Backspace" || event.key === "Delete") &&
      event.currentTarget.value.trim() === ""
    ) {
      event.preventDefault();
      handleItemRemoval(currentModule, item.id);
    }
  };

  const handleAddRootItem = (moduleId: string) => {
    const newId = checklistHandlers.onAddRootItem(moduleId);
    if (newId) {
      requestItemFocus(newId);
    }
  };

  const handleAddChildItem = (moduleId: string, itemId: string) => {
    const newId = checklistHandlers.onInsertChild(moduleId, itemId);
    if (newId) {
      requestItemFocus(newId);
      setCollapsedItems((prev) => {
        if (!prev[itemId]) {
          return prev;
        }
        return {
          ...prev,
          [itemId]: false,
        };
      });
    }
  };

  const renderChecklistItems = (
    moduleEntry: ChecklistModule,
    isInsideActiveModule: boolean
  ) => {
    const { completed, total } = summarizeChecklist(moduleEntry.config.items);
    const hasItems = moduleEntry.config.items.length > 0;

    const summaryHasHierarchy = moduleEntry.config.items.some(
      (item) => item.children?.length
    );

    return (
      <div className="mt-3 space-y-3">
        <p className="text-xs text-muted-foreground">
          {total === 0
            ? "Aucune tâche pour le moment"
            : `${completed} / ${total} tâches complétées`}
          {summaryHasHierarchy && (
            <span
              className="ml-1 cursor-help text-[10px]"
              title="Les tâches avec sous-tâches sont complètes uniquement quand toutes leurs sous-tâches directes sont cochées. Cocher une tâche parent coche/décoche ses sous-tâches directes."
            >
              *
            </span>
          )}
        </p>

        {hasItems ? (
          <div className="space-y-1">
            {renderChecklistTree(
              moduleEntry,
              moduleEntry.config.items,
              0,
              isInsideActiveModule
            )}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">Checklist vide.</p>
        )}

        <button
          type="button"
          className="flex w-full items-center gap-2 rounded px-2 py-1 text-sm text-muted-foreground transition hover:text-foreground disabled:opacity-50"
          onClick={() => handleAddRootItem(moduleEntry.id)}
          disabled={disabled}
        >
          <span className="inline-flex h-5 w-5 items-center justify-center rounded border border-dashed border-muted-foreground/50 text-muted-foreground">
            <PlusIcon className="h-3 w-3" />
          </span>
          <span className="text-left italic">Nouvelle tâche…</span>
        </button>
      </div>
    );
  };

  const renderChecklistTree = (
    moduleEntry: ChecklistModule,
    items: ChecklistItem[],
    depth = 0,
    isInsideActiveModule = false
  ): JSX.Element[] => {
    const elements: JSX.Element[] = [];

    items.forEach((item) => {
      const hasChildren = Boolean(item.children?.length);
      const isCollapsed = hasChildren
        ? Boolean(collapsedItems[item.id])
        : false;

      const isActiveRow =
        isInsideActiveModule &&
        activeChecklistItem?.moduleId === moduleEntry.id &&
        activeChecklistItem?.itemId === item.id;

      elements.push(
        <div
          key={item.id}
          className={`group flex items-center gap-2 rounded px-2 py-1 text-sm ${
            isActiveRow ? "bg-muted/60" : ""
          }`}
          style={{ paddingLeft: depth * 16 }}
        >
          {hasChildren ? (
            <button
              type="button"
              className="inline-flex h-5 w-5 items-center justify-center rounded text-muted-foreground hover:text-foreground"
              onClick={() => toggleCollapseState(item.id)}
              aria-label={
                isCollapsed
                  ? "Déplier les sous-tâches"
                  : "Replier les sous-tâches"
              }
            >
              {isCollapsed ? (
                <ChevronRightIcon className="h-4 w-4" />
              ) : (
                <ChevronDownIcon className="h-4 w-4" />
              )}
            </button>
          ) : (
            <span className="inline-flex h-5 w-5 shrink-0" />
          )}
          <Checkbox
            checked={item.checked}
            onCheckedChange={() =>
              checklistHandlers.onToggleItem(moduleEntry.id, item.id)
            }
            onFocus={() => onChecklistItemFocus?.(moduleEntry.id, item.id)}
            disabled={disabled}
          />
          <input
            ref={(node) => registerItemInput(item.id, node)}
            type="text"
            className="flex-1 bg-transparent px-1 py-0.5 text-sm focus:outline-none focus:ring-0 disabled:cursor-not-allowed"
            value={item.label}
            placeholder="Tâche..."
            onChange={(event) =>
              checklistHandlers.onLabelChange(
                moduleEntry.id,
                item.id,
                event.target.value
              )
            }
            onKeyDown={(event) =>
              handleInputKeyDown(event, moduleEntry, item, isInsideActiveModule)
            }
            onFocus={() => onChecklistItemFocus?.(moduleEntry.id, item.id)}
            disabled={disabled}
          />
          <div className="flex items-center gap-1 opacity-0 transition group-hover:opacity-100">
            <button
              type="button"
              className="inline-flex h-6 w-6 items-center justify-center rounded-md border text-muted-foreground hover:text-foreground disabled:opacity-50"
              onClick={() => handleAddChildItem(moduleEntry.id, item.id)}
              disabled={disabled}
              aria-label="Ajouter une sous-tâche"
            >
              <PlusIcon className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              className="inline-flex h-6 w-6 items-center justify-center rounded-md border text-muted-foreground hover:text-destructive disabled:opacity-50"
              onClick={() => handleItemRemoval(moduleEntry, item.id)}
              disabled={disabled}
              aria-label="Supprimer la tâche"
            >
              <Trash2Icon className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      );

      if (hasChildren && !isCollapsed) {
        elements.push(
          ...renderChecklistTree(
            moduleEntry,
            item.children ?? [],
            depth + 1,
            isInsideActiveModule
          )
        );
      }
    });

    return elements;
  };

  const renderModuleTree = (items: Module[], depth = 0): JSX.Element[] => {
    return items.map((moduleEntry) => (
      <ModuleCard
        key={moduleEntry.id}
        moduleEntry={moduleEntry}
        depth={depth}
        order={moduleOrderMap.get(moduleEntry.id) ?? 0}
        scopeId={commandScopeId}
        disabled={disabled}
        registerModuleRef={registerModuleRef}
        focusModuleContainer={focusModuleContainer}
        focusFirstInteractiveElement={focusFirstInteractiveElement}
        onModuleClick={onModuleClick}
        onModuleFocus={onModuleFocus}
        onModuleDragStart={onModuleDragStart}
        onModuleDragOver={onModuleDragOver}
        onModuleDrop={onModuleDrop}
        onModuleDragEnd={onModuleDragEnd}
        onMoveModule={onMoveModule}
        onRemoveModule={onRemoveModule}
        onTextareaChange={onTextareaChange}
        checklistHandlers={checklistHandlers}
        fileContextHandlers={fileContextHandlers}
        onModuleSectionChange={onModuleSectionChange}
        handleItemRemoval={handleItemRemoval}
        renderChecklistItems={renderChecklistItems}
        renderChildren={(children) => renderModuleTree(children, depth + 1)}
        activeChecklistItem={activeChecklistItem}
        requestItemFocus={requestItemFocus}
        moveFocusByOffset={moveFocusByOffset}
        draftPaths={draftPaths}
        setDraftPaths={setDraftPaths}
        newContextFileDrafts={newContextFileDrafts}
        setNewContextFileDrafts={setNewContextFileDrafts}
        contextFileAnalysisState={contextFileAnalysisState}
        onAnalyzeContextFile={analyzeContextFile}
        contextFileDocState={contextFileDocState}
        onOpenDocReference={handleOpenDocReference}
        isStructureMode={structureState.isStructureMode}
        structureSelectionId={structureSelectionId}
        onRequestEmptyCleanup={onRequestEmptyCleanup}
        onKeepModuleAlive={onKeepModuleAlive}
        onModuleInteractionChange={onModuleInteractionChange}
      />
    ));
  };

  return (
    <section className="flex-1 space-y-4" data-command-scope={commandScopeId}>
      <div>
        <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Modules
        </h3>
        <div
          className="mt-2 space-y-3 outline-none"
          role="listbox"
          aria-activedescendant={
            selectedModuleId ? `card-module-${selectedModuleId}` : undefined
          }
          data-mode={isInsideMode ? "inside-module" : "modules-list"}
        >
          {modules.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Aucun module pour l’instant. Utilise les actions à droite pour en
              ajouter.
            </p>
          ) : (
            renderModuleTree(modules)
          )}
        </div>
      </div>
    </section>
  );
}

function summarizeChecklist(items: ChecklistItem[]) {
  let total = 0;
  let completed = 0;

  items.forEach((item) => {
    total += 1;
    if (!item.children?.length) {
      if (item.checked) {
        completed += 1;
      }
    } else {
      const allChildrenChecked = item.children.every((child) => child.checked);
      if (allChildrenChecked) {
        completed += 1;
      }
    }
  });

  return { total, completed };
}

function collectAncestorIds(items: ChecklistItem[], path: number[]) {
  const ids: string[] = [];
  let currentItems = items;
  for (let i = 0; i < path.length - 1; i += 1) {
    const current = currentItems[path[i]];
    if (!current) break;
    ids.push(current.id);
    currentItems = current.children ?? [];
  }
  return ids;
}

type ModuleCardProps = {
  moduleEntry: Module;
  depth: number;
  order: number;
  scopeId: string;
  isStructureMode: boolean;
  structureSelectionId: string | null;
  onRequestEmptyCleanup: (moduleId: string | null) => void;
  onKeepModuleAlive: (moduleId: string | null) => void;
  onModuleInteractionChange: (moduleId: string, isActive: boolean) => void;
  disabled: boolean;
  registerModuleRef: (moduleId: string, node: HTMLDivElement | null) => void;
  focusModuleContainer: (moduleId: string | null) => void;
  focusFirstInteractiveElement: (moduleId: string | null) => boolean;
  onModuleClick: (moduleId: string) => void;
  onModuleFocus: (moduleId: string) => void;
  onModuleDragStart: (moduleId: string) => void;
  onModuleDragOver: (
    event: DragEvent<HTMLDivElement>,
    moduleId: string
  ) => void;
  onModuleDrop: (moduleId: string) => void;
  onModuleDragEnd: () => void;
  onMoveModule: (moduleId: string, direction: -1 | 1) => void;
  onRemoveModule: (moduleId: string) => void;
  onTextareaChange: (moduleId: string, value: string) => void;
  checklistHandlers: ChecklistHandlers;
  fileContextHandlers: FileContextHandlers;
  onModuleSectionChange: (moduleId: string, section: string) => void;
  handleItemRemoval: (module: ChecklistModule, itemId: string) => void;
  renderChecklistItems: (
    moduleEntry: ChecklistModule,
    isInsideActiveModule: boolean
  ) => JSX.Element;
  renderChildren: (children: Module[]) => JSX.Element[];
  activeChecklistItem?: {
    moduleId: string;
    itemId: string;
  } | null;
  requestItemFocus: (itemId: string | null) => void;
  moveFocusByOffset: (
    module: ChecklistModule,
    currentId: string,
    offset: number
  ) => void;
  draftPaths: Record<string, string>;
  setDraftPaths: Dispatch<SetStateAction<Record<string, string>>>;
  newContextFileDrafts: Record<string, ContextFileDraft>;
  setNewContextFileDrafts: Dispatch<
    SetStateAction<Record<string, ContextFileDraft>>
  >;
  contextFileAnalysisState: Record<string, ContextFileAnalysisEntry>;
  onAnalyzeContextFile: (contextFileId: string, currentPath: string) => void;
  contextFileDocState: Record<string, ContextFileDocEntry>;
  onOpenDocReference: (contextFileId: string) => void;
};

function useChecklistInsideHandlers({
  moduleEntry,
  disabled,
  activeChecklistItem,
  checklistHandlers,
  moveFocusByOffset,
  handleItemRemoval,
  requestItemFocus,
}: {
  moduleEntry: Module;
  disabled: boolean;
  activeChecklistItem?: {
    moduleId: string;
    itemId: string;
  } | null;
  checklistHandlers: ChecklistHandlers;
  moveFocusByOffset: (
    module: ChecklistModule,
    currentId: string,
    offset: number
  ) => void;
  handleItemRemoval: (module: ChecklistModule, itemId: string) => void;
  requestItemFocus: (itemId: string | null) => void;
}): CommandFocusInsideHandlers | undefined {
  return useMemo(() => {
    if (moduleEntry.kind !== "checklist") {
      return undefined;
    }
    const checklistModule = moduleEntry as ChecklistModule;
    const isTargetModule = activeChecklistItem?.moduleId === moduleEntry.id;
    if (!isTargetModule) {
      return undefined;
    }
    const currentItemId = activeChecklistItem.itemId;
    return {
      "move-up": () => {
        moveFocusByOffset(checklistModule, currentItemId, -1);
        return true;
      },
      "move-down": () => {
        moveFocusByOffset(checklistModule, currentItemId, 1);
        return true;
      },
      toggle: () => {
        if (disabled) return false;
        checklistHandlers.onToggleItem(checklistModule.id, currentItemId);
        return true;
      },
      "insert-after": (event) => {
        if (disabled) return false;
        const target = event?.target;
        if (target instanceof HTMLInputElement && target.value.trim() === "") {
          return false;
        }
        const newId = checklistHandlers.onInsertAfter(
          checklistModule.id,
          currentItemId
        );
        if (newId) {
          requestItemFocus(newId);
        }
        return Boolean(newId);
      },
      indent: () => {
        if (disabled) return false;
        const moved = checklistHandlers.onIndentItem(
          checklistModule.id,
          currentItemId
        );
        if (moved) {
          requestItemFocus(currentItemId);
        }
        return moved;
      },
      outdent: () => {
        if (disabled) return false;
        const moved = checklistHandlers.onOutdentItem(
          checklistModule.id,
          currentItemId
        );
        if (moved) {
          requestItemFocus(currentItemId);
        }
        return moved;
      },
      remove: (event) => {
        const target = event?.target;
        if (!(target instanceof HTMLInputElement)) {
          return false;
        }
        if (target.value.trim() !== "") {
          return false;
        }
        handleItemRemoval(checklistModule, currentItemId);
        return true;
      },
    };
  }, [
    activeChecklistItem,
    checklistHandlers,
    disabled,
    handleItemRemoval,
    moduleEntry,
    moveFocusByOffset,
    requestItemFocus,
  ]);
}

function ModuleCard({
  moduleEntry,
  depth,
  order,
  scopeId,
  isStructureMode,
  structureSelectionId,
  onRequestEmptyCleanup,
  onKeepModuleAlive,
  onModuleInteractionChange,
  disabled,
  registerModuleRef,
  focusModuleContainer,
  focusFirstInteractiveElement,
  onModuleClick,
  onModuleFocus,
  onModuleDragStart,
  onModuleDragOver,
  onModuleDrop,
  onModuleDragEnd,
  onMoveModule,
  onRemoveModule,
  onTextareaChange,
  checklistHandlers,
  fileContextHandlers,
  onModuleSectionChange,
  handleItemRemoval,
  renderChecklistItems,
  renderChildren,
  activeChecklistItem,
  requestItemFocus,
  moveFocusByOffset,
  draftPaths,
  setDraftPaths,
  newContextFileDrafts,
  setNewContextFileDrafts,
  contextFileAnalysisState,
  onAnalyzeContextFile,
  contextFileDocState,
  onOpenDocReference,
}: ModuleCardProps) {
  const insideHandlers = useChecklistInsideHandlers({
    moduleEntry,
    disabled,
    activeChecklistItem,
    checklistHandlers,
    moveFocusByOffset,
    handleItemRemoval,
    requestItemFocus,
  });

  const getContextFileDraft = () =>
    newContextFileDrafts[moduleEntry.id] ?? { path: "", label: "", error: undefined };

  const updateContextFileDraft = (update: Partial<ContextFileDraft>) => {
    setNewContextFileDrafts((previous) => {
      const current = previous[moduleEntry.id] ?? { path: "", label: "", error: undefined };
      return {
        ...previous,
        [moduleEntry.id]: {
          ...current,
          ...update,
        },
      };
    });
  };

  const resetContextFileDraft = () => {
    setNewContextFileDrafts((previous) => {
      if (!previous[moduleEntry.id]) {
        return previous;
      }
      const next = { ...previous };
      delete next[moduleEntry.id];
      return next;
    });
  };

  return (
    <ModuleCardShell
      moduleEntry={moduleEntry}
      depth={depth}
      order={order}
      scopeId={scopeId}
      isStructureMode={isStructureMode}
      structureSelectionId={structureSelectionId}
      onRequestEmptyCleanup={onRequestEmptyCleanup}
      onKeepModuleAlive={onKeepModuleAlive}
      onModuleInteractionChange={onModuleInteractionChange}
      disabled={disabled}
      registerModuleRef={registerModuleRef}
      focusModuleContainer={focusModuleContainer}
      focusFirstInteractiveElement={focusFirstInteractiveElement}
      onModuleClick={onModuleClick}
      onModuleFocus={onModuleFocus}
      onModuleDragStart={onModuleDragStart}
      onModuleDragOver={onModuleDragOver}
      onModuleDrop={onModuleDrop}
      onModuleDragEnd={onModuleDragEnd}
      onMoveModule={onMoveModule}
      onRemoveModule={onRemoveModule}
      onModuleSectionChange={onModuleSectionChange}
      insideHandlers={insideHandlers}
    >
      {({ isInside }) => (
        <>
          {moduleEntry.kind === "checklist" &&
            renderChecklistItems(moduleEntry as ChecklistModule, isInside)}

          {moduleEntry.kind === "textarea" && (
            <div className="mt-3">
              <textarea
                className="min-h-[140px] w-full rounded border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                placeholder="Ajoute du contenu..."
                value={moduleEntry.config.content}
                onChange={(event) =>
                  onTextareaChange(moduleEntry.id, event.target.value)
                }
                disabled={disabled}
              />
            </div>
          )}

          {moduleEntry.kind === "fileContext" && (
            <div className="mt-3 space-y-4">
              <div className="space-y-3">
                {moduleEntry.config.files.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Aucun ContextFile ajouté pour le moment.
                  </p>
                ) : (
                  moduleEntry.config.files.map((file, index) => {
                    const pathInputId = `${moduleEntry.id}-${file.id}-path`;
                    const labelInputId = `${moduleEntry.id}-${file.id}-label`;
                    const hasDraftPath = Object.prototype.hasOwnProperty.call(
                      draftPaths,
                      file.id
                    );
                    const draftValue = hasDraftPath ? draftPaths[file.id]! : file.path;
                    const normalizedDraftPath = draftValue.trim();
                    const normalizedCurrentPath = file.path.trim();
                    const pathChanged =
                      normalizedDraftPath.length > 0 &&
                      normalizedDraftPath !== normalizedCurrentPath;
                    const duplicatePath =
                      pathChanged &&
                      moduleEntry.config.files.some(
                        (other) =>
                          other.id !== file.id &&
                          other.path.trim().toLowerCase() === normalizedDraftPath.toLowerCase()
                      );
                    const isApplyDisabled =
                      disabled ||
                      normalizedDraftPath.length === 0 ||
                      !pathChanged ||
                      duplicatePath;
                    return (
                      <div
                        key={file.id}
                        className="rounded border px-3 py-3 shadow-sm"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <p className="text-sm font-semibold">
                              {file.label.trim() || `Context File ${index + 1}`}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {file.path || "Chemin non défini"}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              Référence · {`![[${file.contextFileId}.md]]`}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              className="inline-flex items-center gap-1 rounded border px-2 py-1 text-xs font-medium text-primary hover:bg-primary/5 disabled:opacity-50"
                              onClick={() =>
                                onAnalyzeContextFile(file.contextFileId, file.path)
                              }
                              disabled={
                                disabled ||
                                !normalizedCurrentPath ||
                                contextFileAnalysisState[file.contextFileId]?.status ===
                                  "loading"
                              }
                            >
                              {contextFileAnalysisState[file.contextFileId]?.status ===
                              "loading"
                                ? "Analyse..."
                                : "Analyser"}
                            </button>
                            <button
                              type="button"
                              className="inline-flex items-center gap-1 rounded border px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-muted/60 disabled:opacity-50"
                              onClick={() => onOpenDocReference(file.contextFileId)}
                              disabled={disabled}
                              title="Copier la référence ![[...]]"
                            >
                              Ouvrir la doc
                            </button>
                            <button
                              type="button"
                              className="inline-flex items-center gap-1 rounded border px-2 py-1 text-xs font-medium text-muted-foreground hover:text-destructive disabled:opacity-50"
                              onClick={() =>
                                fileContextHandlers.onRemoveFile(
                                  moduleEntry.id,
                                  file.id
                                )
                              }
                              disabled={disabled}
                            >
                              <Trash2Icon className="h-3.5 w-3.5" />
                              Retirer
                            </button>
                          </div>
                        </div>
                        {(() => {
                          const analysisState =
                            contextFileAnalysisState[file.contextFileId];
                          const docState = contextFileDocState[file.contextFileId];
                          const messages: JSX.Element[] = [];
                          if (!analysisState) {
                            // continue check doc state
                          } else if (analysisState.status === "success") {
                            messages.push(
                              <p key="analysis-success" className="text-xs text-emerald-600">
                                {analysisState.message ?? "Prêt"}
                              </p>
                            );
                          } else if (analysisState.status === "error") {
                            messages.push(
                              <p key="analysis-error" className="text-xs text-destructive">
                                {analysisState.message ??
                                  "Impossible d'analyser le ContextFile."}
                              </p>
                            );
                          }
                          if (docState && docState.status !== "idle") {
                            messages.push(
                              <p
                                key="doc-state"
                                className={`text-xs ${
                                  docState.status === "copied"
                                    ? "text-emerald-600"
                                    : "text-destructive"
                                }`}
                              >
                                {docState.message}
                              </p>
                            );
                          }
                          if (messages.length === 0) {
                            return null;
                          }
                          return <div className="space-y-1">{messages}</div>;
                        })()}
                        <div className="mt-3 space-y-3">
                          <div className="space-y-1">
                            <label
                              className="text-xs font-medium text-muted-foreground"
                              htmlFor={pathInputId}
                            >
                              Chemin
                            </label>
                            <div className="flex items-center gap-2">
                              <div className="min-w-0 flex-1">
                                <ProjectFileCombobox
                                  value={draftValue ? draftValue : null}
                                  triggerId={pathInputId}
                                  onChange={(nextPath) => {
                                    const normalizedNext = nextPath.trim();
                                    const normalizedExisting = file.path.trim();
                                    setDraftPaths((previous) => {
                                      if (
                                        normalizedNext === normalizedExisting &&
                                        !Object.prototype.hasOwnProperty.call(
                                          previous,
                                          file.id
                                        )
                                      ) {
                                        return previous;
                                      }
                                      if (normalizedNext === normalizedExisting) {
                                        const next = { ...previous };
                                        delete next[file.id];
                                        return next;
                                      }
                                      return {
                                        ...previous,
                                        [file.id]: nextPath,
                                      };
                                    });
                                  }}
                                  disabled={disabled}
                                />
                              </div>
                              <button
                                type="button"
                                className="inline-flex shrink-0 items-center gap-1 rounded border px-3 py-1 text-sm font-medium text-primary hover:bg-primary/5 disabled:cursor-not-allowed disabled:opacity-50"
                                onClick={() => {
                                  const nextPath = normalizedDraftPath;
                                  fileContextHandlers.onFileChange(
                                    moduleEntry.id,
                                    file.id,
                                    { path: nextPath }
                                  );
                                  setDraftPaths((previous) => {
                                    if (
                                      !Object.prototype.hasOwnProperty.call(
                                        previous,
                                        file.id
                                      )
                                    ) {
                                      return previous;
                                    }
                                    const next = { ...previous };
                                    delete next[file.id];
                                    return next;
                                  });
                                }}
                                disabled={isApplyDisabled}
                              >
                                Mettre à jour
                              </button>
                            </div>
                            {duplicatePath && (
                              <p className="text-xs text-destructive">
                                Ce fichier est déjà référencé.
                              </p>
                            )}
                          </div>
                          <div className="space-y-1">
                            <label
                              className="text-xs font-medium text-muted-foreground"
                              htmlFor={labelInputId}
                            >
                              Label
                            </label>
                            <input
                              id={labelInputId}
                              type="text"
                              className="w-full rounded border px-3 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                              placeholder="Context File"
                              value={file.label}
                              onChange={(event) =>
                                fileContextHandlers.onFileChange(
                                  moduleEntry.id,
                                  file.id,
                                  { label: event.target.value }
                                )
                              }
                              disabled={disabled}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {(() => {
                const draft = getContextFileDraft();
                const normalizedDraftPath = draft.path.trim();
                const normalizedDraftLabel = draft.label.trim();
                const duplicatePath = moduleEntry.config.files.some(
                  (file) =>
                    file.path.trim().toLowerCase() === normalizedDraftPath.toLowerCase(),
                );
                const error =
                  draft.error ??
                  (duplicatePath ? "Ce fichier est déjà référencé." : undefined);
                const isAddDisabled =
                  disabled || !normalizedDraftPath || !normalizedDraftLabel || duplicatePath;
                const handleAdd = () => {
                  if (isAddDisabled) {
                    updateContextFileDraft({
                      error:
                        duplicatePath
                          ? "Ce fichier est déjà référencé."
                          : "Complète le fichier et le label.",
                    });
                    return;
                  }
                  fileContextHandlers.onAddFile(moduleEntry.id, {
                    path: normalizedDraftPath,
                    label: normalizedDraftLabel,
                  });
                  resetContextFileDraft();
                };

                return (
                  <div className="rounded border px-3 py-3">
                    <p className="text-sm font-semibold">Ajouter un ContextFile</p>
                    <div className="mt-3 space-y-3">
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-muted-foreground">
                          Fichier
                        </label>
                        <ProjectFileCombobox
                          value={draft.path || null}
                          onChange={(nextPath) =>
                            updateContextFileDraft({
                              path: nextPath,
                              error: undefined,
                            })
                          }
                          disabled={disabled}
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-muted-foreground">
                          Label
                        </label>
                        <input
                          type="text"
                          className="w-full rounded border px-3 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                          placeholder="Design system, API auth..."
                          value={draft.label}
                          onChange={(event) =>
                            updateContextFileDraft({
                              label: event.target.value,
                              error: undefined,
                            })
                          }
                          disabled={disabled}
                        />
                      </div>
                      {error && (
                        <p className="text-xs text-destructive">{error}</p>
                      )}
                      <button
                        type="button"
                        className="inline-flex items-center gap-2 rounded border px-3 py-1 text-sm font-medium text-primary hover:bg-primary/5 disabled:opacity-50"
                        onClick={handleAdd}
                        disabled={isAddDisabled}
                      >
                        <PlusIcon className="h-4 w-4" />
                        Ajouter
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {moduleEntry.kind === "notesGroup" &&
            moduleEntry.children?.length > 0 && (
              <div className="mt-3 space-y-3 border-l pl-3">
                {renderChildren(moduleEntry.children)}
              </div>
            )}
        </>
      )}
    </ModuleCardShell>
  );
}

type ModuleCardShellProps = {
  moduleEntry: Module;
  depth: number;
  order: number;
  scopeId: string;
  isStructureMode: boolean;
  structureSelectionId: string | null;
  onRequestEmptyCleanup: (moduleId: string | null) => void;
  onKeepModuleAlive: (moduleId: string | null) => void;
  onModuleInteractionChange: (moduleId: string, isActive: boolean) => void;
  disabled: boolean;
  registerModuleRef: (moduleId: string, node: HTMLDivElement | null) => void;
  focusModuleContainer: (moduleId: string | null) => void;
  focusFirstInteractiveElement: (moduleId: string | null) => boolean;
  onModuleClick: (moduleId: string) => void;
  onModuleFocus: (moduleId: string) => void;
  onModuleDragStart: (moduleId: string) => void;
  onModuleDragOver: (
    event: DragEvent<HTMLDivElement>,
    moduleId: string
  ) => void;
  onModuleDrop: (moduleId: string) => void;
  onModuleDragEnd: () => void;
  onMoveModule: (moduleId: string, direction: -1 | 1) => void;
  onRemoveModule: (moduleId: string) => void;
  onModuleSectionChange: (moduleId: string, section: string) => void;
  insideHandlers?: CommandFocusInsideHandlers;
  children: (context: { isInside: boolean }) => ReactNode;
};

function ModuleCardShell({
  moduleEntry,
  depth,
  order,
  scopeId,
  isStructureMode,
  structureSelectionId,
  onRequestEmptyCleanup,
  onKeepModuleAlive,
  onModuleInteractionChange,
  disabled,
  registerModuleRef,
  focusModuleContainer,
  focusFirstInteractiveElement,
  onModuleClick,
  onModuleFocus,
  onModuleDragStart,
  onModuleDragOver,
  onModuleDrop,
  onModuleDragEnd,
  onMoveModule,
  onRemoveModule,
  onModuleSectionChange,
  insideHandlers,
  children,
}: ModuleCardShellProps) {
  const participantHandlers = useMemo(
    () => ({
      onEnterInside: () => {
        onKeepModuleAlive(moduleEntry.id);
        return focusFirstInteractiveElement(moduleEntry.id);
      },
      onExitInside: () => {
        focusModuleContainer(moduleEntry.id);
        onRequestEmptyCleanup(moduleEntry.id);
      },
      onRemove: () => onRemoveModule(moduleEntry.id),
      insideHandlers,
    }),
    [
      focusFirstInteractiveElement,
      focusModuleContainer,
      insideHandlers,
      moduleEntry.id,
      onKeepModuleAlive,
      onRemoveModule,
      onRequestEmptyCleanup,
    ]
  );

  const { isActive, isInside } = useCommandFocusParticipant(scopeId, {
    id: moduleEntry.id,
    order,
    type: moduleEntry.kind,
    handlers: participantHandlers,
  });
  useEffect(() => {
    console.log("[CF-Module] participant", {
      scopeId,
      moduleId: moduleEntry.id,
      isActive,
      isInside,
    });
  }, [isActive, isInside, moduleEntry.id, scopeId]);
  const isStructureSelected =
    isStructureMode && structureSelectionId === moduleEntry.id;

  return (
    <div
      className={`rounded border bg-background/80 p-3 shadow-sm ${
        isStructureSelected ? "ring-2 ring-primary" : ""
      }`}
      style={{ marginLeft: depth * 12 }}
      id={`card-module-${moduleEntry.id}`}
      ref={(node) => registerModuleRef(moduleEntry.id, node)}
      tabIndex={isActive ? 0 : -1}
      role="option"
      aria-selected={isActive}
      onClick={() => onModuleClick(moduleEntry.id)}
      onFocus={() => onModuleFocus(moduleEntry.id)}
      onFocusCapture={() => onModuleInteractionChange(moduleEntry.id, true)}
      onBlurCapture={(event) => {
        const nextTarget = event.relatedTarget as Node | null;
        if (nextTarget && event.currentTarget.contains(nextTarget)) {
          return;
        }
        onModuleInteractionChange(moduleEntry.id, false);
      }}
      draggable={isActive}
      onDragStart={() => onModuleDragStart(moduleEntry.id)}
      onDragOver={(event) => onModuleDragOver(event, moduleEntry.id)}
      onDrop={(event) => {
        event.preventDefault();
        onModuleDrop(moduleEntry.id);
      }}
      onDragEnd={onModuleDragEnd}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          {moduleEntry.kind === "checklist" ? (
            <input
              type="text"
              className="text-sm font-semibold bg-transparent border-b border-transparent focus:border-primary focus:outline-none"
              defaultValue={moduleEntry.section || "Checklist"}
              onBlur={(event) =>
                onModuleSectionChange(
                  moduleEntry.id,
                  event.target.value.trim() || "Checklist"
                )
              }
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  const value = (event.target as HTMLInputElement).value;
                  onModuleSectionChange(
                    moduleEntry.id,
                    value.trim() || "Checklist"
                  );
                  (event.target as HTMLInputElement).blur();
                }
              }}
              disabled={disabled}
            />
          ) : (
            <p className="text-sm font-semibold">{moduleEntry.section}</p>
          )}
          <p className="text-xs uppercase text-muted-foreground">
            {MODULE_TYPE_LABELS[moduleEntry.kind] ?? moduleEntry.kind}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex overflow-hidden rounded border text-xs">
            <button
              type="button"
              className="px-1 text-muted-foreground hover:text-primary"
              onClick={() => onMoveModule(moduleEntry.id, -1)}
            >
              ↑
            </button>
            <div className="h-4 w-px bg-border" />
            <button
              type="button"
              className="px-1 text-muted-foreground hover:text-primary"
              onClick={() => onMoveModule(moduleEntry.id, 1)}
            >
              ↓
            </button>
          </div>
          <button
            type="button"
            className="text-xs text-muted-foreground hover:text-destructive"
            onClick={() => onRemoveModule(moduleEntry.id)}
          >
            Supprimer
          </button>
        </div>
      </div>

      {children({ isInside })}
    </div>
  );
}
