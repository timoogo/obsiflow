import { Checkbox } from "@/components/ui/checkbox";
import type { DragEvent, KeyboardEvent, JSX } from "react";
import type {
  ChecklistModule,
  FileContextModule,
  Module,
} from "./card-modules.logic";
import { MODULE_TYPE_LABELS } from "./card-modules.logic";
import type { InteractionMode } from "./useCardKeyboardNavigation";

type ChecklistHandlers = {
  onDraftChange: (moduleId: string, value: string) => void;
  onAddItem: (moduleId: string) => void;
  onToggleItem: (moduleId: string, itemId: string) => void;
  onRemoveItem: (moduleId: string, itemId: string) => void;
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
  onModuleKeyDown: (event: KeyboardEvent<HTMLDivElement>, moduleId: string) => void;
  onModuleKeyDownCapture: (event: KeyboardEvent<HTMLDivElement>, moduleId: string) => void;
  onModuleDragStart: (moduleId: string) => void;
  onModuleDragOver: (event: DragEvent<HTMLDivElement>, moduleId: string) => void;
  onModuleDrop: (moduleId: string) => void;
  onModuleDragEnd: () => void;
  onMoveModule: (moduleId: string, direction: -1 | 1) => void;
  onRemoveModule: (moduleId: string) => void;
  onTextareaChange: (moduleId: string, value: string) => void;
  checklistHandlers: ChecklistHandlers;
  fileContextHandlers: FileContextHandlers;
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
}: ModulesPanelProps) {
  const renderChecklistItems = (module: ChecklistModule) => (
    <div className="mt-3 space-y-2">
      {module.config.items.length === 0 ? (
        <p className="text-xs text-muted-foreground">Checklist vide.</p>
      ) : (
        module.config.items.map((item) => (
          <div key={item.id} className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={item.checked}
              onCheckedChange={() => checklistHandlers.onToggleItem(module.id, item.id)}
            />
            <span className="flex-1">{item.label}</span>
            <button
              type="button"
              className="text-xs text-muted-foreground hover:text-destructive"
              onClick={() => checklistHandlers.onRemoveItem(module.id, item.id)}
            >
              Supprimer
            </button>
          </div>
        ))
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          type="text"
          className="flex-1 rounded border px-3 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
          placeholder="Nouvel item"
          value={module.draft ?? ""}
          onChange={(event) => checklistHandlers.onDraftChange(module.id, event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              checklistHandlers.onAddItem(module.id);
            }
          }}
          disabled={disabled}
        />
        <button
          type="button"
          className="rounded bg-primary px-3 py-1 text-sm font-medium text-primary-foreground disabled:opacity-50"
          onClick={() => checklistHandlers.onAddItem(module.id)}
          disabled={disabled}
        >
          Ajouter
        </button>
      </div>
    </div>
  );

  const renderFileContextLinks = (module: FileContextModule) => (
    <div className="mt-3 space-y-2">
      {module.config.files.length === 0 ? (
        <p className="text-xs text-muted-foreground">Aucun fichier lié.</p>
      ) : (
        <ul className="space-y-1 text-sm">
          {module.config.files.map((file) => (
            <li key={file} className="flex items-center justify-between gap-2 rounded border px-2 py-1">
              <span className="font-mono text-xs">{file}</span>
              <button
                type="button"
                className="text-xs text-muted-foreground hover:text-destructive"
                onClick={() => fileContextHandlers.onRemoveLink(module.id, file)}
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
          onChange={(event) => fileContextHandlers.onDraftChange(module.id, event.target.value)}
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
            <p className="text-sm font-semibold">{module.section}</p>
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
              onChange={(event) => onTextareaChange(module.id, event.target.value)}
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
              Aucun module pour l’instant. Utilise les actions à droite pour en ajouter.
            </p>
          ) : (
            renderModuleTree(modules)
          )}
        </div>
      </div>
    </section>
  );
}
