import { Checkbox } from "@/components/ui/checkbox";
import {
  ChevronDownIcon,
  ChevronRightIcon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { DragEvent, JSX, KeyboardEvent } from "react";
import type {
  ChecklistItem,
  ChecklistModule,
  FileContextModule,
  Module,
} from "./card-modules.logic";
import { MODULE_TYPE_LABELS } from "./card-modules.logic";
import type { InteractionMode } from "./useCardKeyboardNavigation";
import {
  findChecklistNeighborIds,
  findChecklistPath,
} from "./checklist.tree";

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
  onDraftChange: (moduleId: string, value: string) => void;
  onAddLink: (moduleId: string) => void;
  onRemoveLink: (moduleId: string, alias: string) => void;
};

type ModulesPanelProps = {
  modules: Module[];
  selectedModuleId: string | null;
  interactionMode: InteractionMode;
  disabled: boolean;
  registerModuleRef: (moduleId: string, node: HTMLDivElement | null) => void;
  onModuleClick: (moduleId: string) => void;
  onModuleFocus: (moduleId: string) => void;
  onModuleKeyDown: (
    event: KeyboardEvent<HTMLDivElement>,
    moduleId: string
  ) => void;
  onModuleKeyDownCapture: (
    event: KeyboardEvent<HTMLDivElement>,
    moduleId: string
  ) => void;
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
  selectedModuleId,
  interactionMode,
  disabled,
  registerModuleRef,
  onModuleClick,
  onModuleFocus,
  onModuleKeyDown,
  onModuleKeyDownCapture,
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
  const [collapsedItems, setCollapsedItems] = useState<Record<string, boolean>>({});
  const itemInputRefs = useRef<Map<string, HTMLInputElement>>(new Map());
  const pendingFocusRef = useRef<string | null>(null);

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
        candidate.id === checklistFocusRequest.moduleId && candidate.kind === "checklist",
    );
    if (targetModule) {
      const path = findChecklistPath(targetModule.config.items, checklistFocusRequest.itemId);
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
    offset: number,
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
    const { previous, next } = findChecklistNeighborIds(moduleEntry.config.items, itemId);
    checklistHandlers.onRemoveItem(moduleEntry.id, itemId);
    requestItemFocus(previous ?? next ?? null);
  };

  const handleRowKeyDown = (
    event: KeyboardEvent<HTMLDivElement>,
    currentModule: ChecklistModule,
    item: ChecklistItem,
  ) => {
    if (interactionMode !== "inside-module") {
      return;
    }
    const target = event.target as HTMLElement;
    if (target?.tagName === "BUTTON") {
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      moveFocusByOffset(currentModule, item.id, 1);
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      moveFocusByOffset(currentModule, item.id, -1);
      return;
    }
    if (event.key === " " || event.code === "Space") {
      event.preventDefault();
      if (disabled) return;
      checklistHandlers.onToggleItem(currentModule.id, item.id);
      return;
    }
    if (disabled) {
      return;
    }
    if (event.key === "Enter" && !event.shiftKey) {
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
      target instanceof HTMLInputElement &&
      target.value.trim() === ""
    ) {
      event.preventDefault();
      handleItemRemoval(currentModule, item.id);
    }
  };

  const handleInputKeyDown = (
    event: KeyboardEvent<HTMLInputElement>,
    currentModule: ChecklistModule,
    item: ChecklistItem,
  ) => {
    if (interactionMode === "inside-module" || disabled) {
      return;
    }
    if (event.key === "Enter" && !event.shiftKey) {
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

  const renderChecklistItems = (moduleEntry: ChecklistModule) => {
    const { completed, total } = summarizeChecklist(moduleEntry.config.items);
    const hasItems = moduleEntry.config.items.length > 0;

    const summaryHasHierarchy = moduleEntry.config.items.some((item) => item.children?.length);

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
            {renderChecklistTree(moduleEntry, moduleEntry.config.items)}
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
  ): JSX.Element[] => {
    const elements: JSX.Element[] = [];

    items.forEach((item) => {
      const hasChildren = Boolean(item.children?.length);
      const isCollapsed = hasChildren ? Boolean(collapsedItems[item.id]) : false;

      const isActiveRow =
        interactionMode === "inside-module" &&
        activeChecklistItem?.moduleId === moduleEntry.id &&
        activeChecklistItem?.itemId === item.id;

      elements.push(
        <div
          key={item.id}
          className={`group flex items-center gap-2 rounded px-2 py-1 text-sm ${
            isActiveRow ? "bg-muted/60" : ""
          }`}
          onKeyDownCapture={(event) => handleRowKeyDown(event, moduleEntry, item)}
          style={{ paddingLeft: depth * 16 }}
        >
          {hasChildren ? (
            <button
              type="button"
              className="inline-flex h-5 w-5 items-center justify-center rounded text-muted-foreground hover:text-foreground"
              onClick={() => toggleCollapseState(item.id)}
              aria-label={
                isCollapsed ? "Déplier les sous-tâches" : "Replier les sous-tâches"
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
            onCheckedChange={() => checklistHandlers.onToggleItem(moduleEntry.id, item.id)}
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
              checklistHandlers.onLabelChange(moduleEntry.id, item.id, event.target.value)
            }
            onKeyDown={(event) => handleInputKeyDown(event, moduleEntry, item)}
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
        </div>,
      );

      if (hasChildren && !isCollapsed) {
        elements.push(...renderChecklistTree(moduleEntry, item.children ?? [], depth + 1));
      }
    });

    return elements;
  };

  const renderFileContextLinks = (fileModule: FileContextModule) => (
    <div className="mt-3 space-y-2">
      {fileModule.config.files.length === 0 ? (
        <p className="text-xs text-muted-foreground">Aucun fichier lié.</p>
      ) : (
        <ul className="space-y-1 text-sm">
          {fileModule.config.files.map((file) => (
            <li
              key={file}
              className="flex items-center justify-between gap-2 rounded border px-2 py-1"
            >
              <span className="font-mono text-xs">{file}</span>
              <button
                type="button"
                className="text-xs text-muted-foreground hover:text-destructive"
                onClick={() => fileContextHandlers.onRemoveLink(fileModule.id, file)}
              >
                Retirer
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          type="text"
          className="flex-1 rounded border px-3 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
          placeholder="@app/board/page.tsx"
          value={fileModule.draft ?? ""}
          onChange={(event) =>
            fileContextHandlers.onDraftChange(fileModule.id, event.target.value)
          }
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              fileContextHandlers.onAddLink(fileModule.id);
            }
          }}
          disabled={disabled}
        />
        <button
          type="button"
          className="rounded bg-primary px-3 py-1 text-sm font-medium text-primary-foreground disabled:opacity-50"
          onClick={() => fileContextHandlers.onAddLink(fileModule.id)}
          disabled={disabled}
        >
          Ajouter
        </button>
      </div>
    </div>
  );

  const renderModuleTree = (items: Module[], depth = 0): JSX.Element[] => {
    return items.map((moduleEntry) => (
      <div
        key={moduleEntry.id}
        className="rounded border bg-background/80 p-3 shadow-sm"
        style={{ marginLeft: depth * 12 }}
        id={`card-module-${moduleEntry.id}`}
        ref={(node) => registerModuleRef(moduleEntry.id, node)}
        tabIndex={selectedModuleId === moduleEntry.id ? 0 : -1}
        role="option"
        aria-selected={selectedModuleId === moduleEntry.id}
        onClick={() => onModuleClick(moduleEntry.id)}
        onFocus={() => onModuleFocus(moduleEntry.id)}
        onKeyDown={(event) => onModuleKeyDown(event, moduleEntry.id)}
        onKeyDownCapture={(event) => onModuleKeyDownCapture(event, moduleEntry.id)}
        draggable={selectedModuleId === moduleEntry.id}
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
                    event.target.value.trim() || "Checklist",
                  )
                }
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    const value = (event.target as HTMLInputElement).value;
                    onModuleSectionChange(
                      moduleEntry.id,
                      value.trim() || "Checklist",
                    );
                    (event.target as HTMLInputElement).blur();
                  }
                }}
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

        {moduleEntry.kind === "checklist" && renderChecklistItems(moduleEntry)}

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

        {moduleEntry.kind === "fileContext" && renderFileContextLinks(moduleEntry)}

        {moduleEntry.kind === "notesGroup" && moduleEntry.children?.length > 0 && (
          <div className="mt-3 space-y-3 border-l pl-3">
            {renderModuleTree(moduleEntry.children, depth + 1)}
          </div>
        )}
      </div>
    ));
  };

  return (
    <section className="flex-1 space-y-4">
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
          data-mode={interactionMode}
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
