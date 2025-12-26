import { Checkbox } from "@/components/ui/checkbox";
import { Separator } from "@/components/ui/separator";

type ActionsPanelProps = {
  disabled: boolean;
  isInsideMode: boolean;
  showMetadata: boolean;
  metadataPreview: string;
  onToggleMode: (isInside: boolean) => void;
  onAddChecklist: () => void;
  onAddMeetingNotes: () => void;
  onAddTextarea: () => void;
  onAddFileContext: () => void;
  onRequestAddDate: () => void;
  onToggleMetadata: () => void;
  onSaveTemplate?: () => void;
};

export function ActionsPanel({
  disabled,
  isInsideMode,
  showMetadata,
  metadataPreview,
  onToggleMode,
  onAddChecklist,
  onAddMeetingNotes,
  onAddTextarea,
  onAddFileContext,
  onRequestAddDate,
  onToggleMetadata,
  onSaveTemplate,
}: ActionsPanelProps) {
  return (
    <>
      <aside className="lg:w-72 lg:shrink-0">
        <div className="rounded border bg-muted/30 p-4">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Actions (style Trello)
          </h3>
          <div
            className="mt-3 flex items-center gap-2 rounded border bg-background/70 px-3 py-2 text-xs"
            title={
              isInsideMode
                ? "Mode inside-module actif: Tab navigue dans le module, Échap pour revenir"
                : "Mode navigation: flèches pour changer de module, Entrée pour entrer"
            }
          >
            <Checkbox
              id="mode-indicator"
              checked={isInsideMode}
              onCheckedChange={(checked) => onToggleMode(Boolean(checked))}
            />
            <label htmlFor="mode-indicator" className="text-muted-foreground">
              Mode inside-module
            </label>
          </div>
          <div className="mt-3 flex flex-col gap-2">
            <button
              type="button"
              className="rounded border bg-background px-3 py-2 text-sm font-medium transition hover:bg-muted"
              disabled={disabled}
              onClick={onAddChecklist}
            >
              Ajouter une checklist
            </button>
            <button
              type="button"
              className="rounded border bg-background px-3 py-2 text-sm font-medium transition hover:bg-muted"
              disabled={disabled}
              onClick={onAddMeetingNotes}
            >
              Ajouter des meeting notes
            </button>
            <button
              type="button"
              className="rounded border bg-background px-3 py-2 text-sm font-medium transition hover:bg-muted"
              disabled={disabled}
              onClick={onAddTextarea}
            >
              Ajouter un textarea
            </button>
            <button
              type="button"
              className="rounded border bg-background px-3 py-2 text-sm font-medium transition hover:bg-muted"
              disabled={disabled}
              onClick={onAddFileContext}
            >
              Ajouter un contexte fichier
            </button>
            <button
              type="button"
              className="rounded border bg-background px-3 py-2 text-sm font-medium transition hover:bg-muted"
              onClick={onToggleMetadata}
            >
              {showMetadata ? "Masquer YAML / _sys" : "Afficher YAML / _sys"}
            </button>

            {onSaveTemplate && (
              <button
                type="button"
                className="rounded border bg-background px-3 py-2 text-sm font-medium transition hover:bg-muted"
                disabled={disabled}
                onClick={onSaveTemplate}
              >
                Enregistrer comme template
              </button>
            )}
            <Separator className="my-2" />
            <button
              type="button"
              className="rounded border bg-background px-3 py-2 text-sm font-medium transition hover:bg-muted"
              onClick={onRequestAddDate}
              disabled={disabled}
            >
              Ajouter une date
            </button>
            <button
              type="button"
              className="rounded border bg-background px-3 py-2 text-sm font-medium transition hover:bg-muted"
            >
              Ajouter une séparation
            </button>
          </div>
        </div>

        {showMetadata && (
          <div className="mt-4 rounded border bg-muted/20 p-3">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Prévisualisation YAML
            </h4>
            <pre className="mt-2 max-h-[240px] overflow-y-auto rounded border bg-background/70 px-3 py-2 text-xs">
              {metadataPreview}
            </pre>
          </div>
        )}
      </aside>
    </>
  );
}
