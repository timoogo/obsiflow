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

  const handleItemRemoval = (module: ChecklistModule, itemId: string) => {
    const { previous, next } = findNeighborIds(module.config.items, itemId);
    checklistHandlers.onRemoveItem(module.id, itemId);
    requestItemFocus(previous ?? next ?? null);
  };

  const handleItemKeyDown = (
    event: KeyboardEvent<HTMLInputElement>,
    module: ChecklistModule,
    item: ChecklistItem,
  ) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      const newId = checklistHandlers.onInsertAfter(module.id, item.id);
      if (newId) {
        requestItemFocus(newId);
      }
      return;
    }
    if (event.key === "Tab" && !event.shiftKey) {
      event.preventDefault();
      const moved = checklistHandlers.onIndentItem(module.id, item.id);
      if (moved) {
        requestItemFocus(item.id);
      }
      return;
    }
    if (event.key === "Tab" && event.shiftKey) {
      event.preventDefault();
      const moved = checklistHandlers.onOutdentItem(module.id, item.id);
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
      handleItemRemoval(module, item.id);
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
    }
  };

  const renderChecklistItems = (module: ChecklistModule) => {
    const { completed, total } = summarizeChecklist(module.config.items);
    const hasItems = module.config.items.length > 0;

    return (
      <div className="mt-3 space-y-3">
        <p className="text-xs text-muted-foreground">
          {total === 0
            ? "Aucune tâche pour le moment"
            : `${completed} / ${total} tâches complétées`}
        </p>

        {hasItems ? (
          <div className="space-y-1">
            {renderChecklistTree(module, module.config.items)}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">Checklist vide.</p>
        )}

        <button
          type="button"
          className="flex w-full items-center gap-2 rounded px-2 py-1 text-sm text-muted-foreground transition hover:text-foreground disabled:opacity-50"
          onClick={() => handleAddRootItem(module.id)}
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
    module: ChecklistModule,
    items: ChecklistItem[],
    depth = 0,
  ): JSX.Element[] => {
    const elements: JSX.Element[] = [];

    items.forEach((item) => {
      const hasChildren = Boolean(item.children?.length);
      const isCollapsed = hasChildren ? Boolean(collapsedItems[item.id]) : false;

      elements.push(
        <div
          key={item.id}
          className="group flex items-center gap-2 py-1 text-sm"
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
            onCheckedChange={() => checklistHandlers.onToggleItem(module.id, item.id)}
            disabled={disabled}
          />
          <input
            ref={(node) => registerItemInput(item.id, node)}
            type="text"
            className="flex-1 bg-transparent px-1 py-0.5 text-sm focus:outline-none focus:ring-0 disabled:cursor-not-allowed"
            value={item.label}
            placeholder="Tâche..."
            onChange={(event) =>
              checklistHandlers.onLabelChange(module.id, item.id, event.target.value)
            }
            onKeyDown={(event) => handleItemKeyDown(event, module, item)}
            disabled={disabled}
          />
          <div className="flex items-center gap-1 opacity-0 transition group-hover:opacity-100">
            <button
              type="button"
              className="inline-flex h-6 w-6 items-center justify-center rounded-md border text-muted-foreground hover:text-foreground disabled:opacity-50"
              onClick={() => handleAddChildItem(module.id, item.id)}
              disabled={disabled}
              aria-label="Ajouter une sous-tâche"
            >
              <PlusIcon className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              className="inline-flex h-6 w-6 items-center justify-center rounded-md border text-muted-foreground hover:text-destructive disabled:opacity-50"
              onClick={() => handleItemRemoval(module, item.id)}
              disabled={disabled}
              aria-label="Supprimer la tâche"
            >
              <Trash2Icon className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>,
      );

      if (hasChildren && !isCollapsed) {
        elements.push(...renderChecklistTree(module, item.children ?? [], depth + 1));
      }
    });

    return elements;
  };

  const renderFileContextLinks = (module: FileContextModule) => (
    <div className="mt-3 space-y-2">
      {module.config.files.length === 0 ? (
        <p className="text-xs text-muted-foreground">Aucun fichier lié.</p>
      ) : (
        <ul className="space-y-1 text-sm">
          {module.config.files.map((file) => (
            <li
              key={file}
              className="flex items-center justify-between gap-2 rounded border px-2 py-1"
            >
              <span className="font-mono text-xs">{file}</span>
              <button
                type="button"
                className="text-xs text-muted-foreground hover:text-destructive"
                onClick={() =>
                  fileContextHandlers.onRemoveLink(module.id, file)
                }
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
          value={module.draft ?? ""}
          onChange={(event) =>
            fileContextHandlers.onDraftChange(module.id, event.target.value)
          }
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              fileContextHandlers.onAddLink(module.id);
            }
          }}
          disabled={disabled}
        />
        <button
          type="button"
          className="rounded bg-primary px-3 py-1 text-sm font-medium text-primary-foreground disabled:opacity-50"
          onClick={() => fileContextHandlers.onAddLink(module.id)}
          disabled={disabled}
        >
          Ajouter
        </button>
      </div>
    </div>
  );

  const renderModuleTree = (items: Module[], depth = 0): JSX.Element[] => {
    return items.map((module) => (
      <div
        key={module.id}
        className="rounded border bg-background/80 p-3 shadow-sm"
        style={{ marginLeft: depth * 12 }}
        id={`card-module-${module.id}`}
        ref={(node) => registerModuleRef(module.id, node)}
        tabIndex={selectedModuleId === module.id ? 0 : -1}
        role="option"
        aria-selected={selectedModuleId === module.id}
        onClick={() => onModuleClick(module.id)}
        onFocus={() => onModuleFocus(module.id)}
        onKeyDown={(event) => onModuleKeyDown(event, module.id)}
        onKeyDownCapture={(event) => onModuleKeyDownCapture(event, module.id)}
        draggable={selectedModuleId === module.id}
        onDragStart={() => onModuleDragStart(module.id)}
        onDragOver={(event) => onModuleDragOver(event, module.id)}
        onDrop={(event) => {
          event.preventDefault();
          onModuleDrop(module.id);
        }}
        onDragEnd={onModuleDragEnd}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            {module.kind === "checklist" ? (
              <input
                type="text"
                className="text-sm font-semibold bg-transparent border-b border-transparent focus:border-primary focus:outline-none"
                defaultValue={module.section || "Checklist"}
                onBlur={(event) =>
                  onModuleSectionChange(
                    module.id,
                    event.target.value.trim() || "Checklist",
                  )
                }
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    const value = (event.target as HTMLInputElement).value;
                    onModuleSectionChange(
                      module.id,
                      value.trim() || "Checklist",
                    );
                    (event.target as HTMLInputElement).blur();
                  }
                }}
              />
            ) : (
              <p className="text-sm font-semibold">{module.section}</p>
            )}
            <p className="text-xs uppercase text-muted-foreground">
              {MODULE_TYPE_LABELS[module.kind] ?? module.kind}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex overflow-hidden rounded border text-xs">
              <button
                type="button"
                className="px-1 text-muted-foreground hover:text-primary"
                onClick={() => onMoveModule(module.id, -1)}
              >
                ↑
              </button>
              <div className="h-4 w-px bg-border" />
              <button
                type="button"
                className="px-1 text-muted-foreground hover:text-primary"
                onClick={() => onMoveModule(module.id, 1)}
              >
                ↓
              </button>
            </div>
            <button
              type="button"
              className="text-xs text-muted-foreground hover:text-destructive"
              onClick={() => onRemoveModule(module.id)}
            >
              Supprimer
            </button>
          </div>
        </div>

        {module.kind === "checklist" && renderChecklistItems(module)}

        {module.kind === "textarea" && (
          <div className="mt-3">
            <textarea
              className="min-h-[140px] w-full rounded border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
              placeholder="Ajoute du contenu..."
              value={module.config.content}
              onChange={(event) =>
                onTextareaChange(module.id, event.target.value)
              }
              disabled={disabled}
            />
          </div>
        )}

        {module.kind === "fileContext" && renderFileContextLinks(module)}

        {module.kind === "notesGroup" && module.children?.length > 0 && (
          <div className="mt-3 space-y-3 border-l pl-3">
            {renderModuleTree(module.children, depth + 1)}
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

  const visit = (list: ChecklistItem[]) => {
    list.forEach((item) => {
      total += 1;
      if (item.checked) {
        completed += 1;
      }
      if (item.children?.length) {
        visit(item.children);
      }
    });
  };

  visit(items);

  return { total, completed };
}

function flattenChecklistIds(items: ChecklistItem[]): string[] {
  const ids: string[] = [];
  const visit = (list: ChecklistItem[]) => {
    list.forEach((item) => {
      ids.push(item.id);
      if (item.children?.length) {
        visit(item.children);
      }
    });
  };
  visit(items);
  return ids;
}

function findNeighborIds(items: ChecklistItem[], targetId: string) {
  const flat = flattenChecklistIds(items);
  const index = flat.indexOf(targetId);
  if (index === -1) {
    return { previous: null, next: null };
  }
  return {
    previous: index > 0 ? flat[index - 1] : null,
    next: index < flat.length - 1 ? flat[index + 1] : null,
  };
}
