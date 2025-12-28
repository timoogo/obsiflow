import { Button } from "@/components/ui/button";
import type {
  ListedResource,
  ResourceRegistryEntry,
} from "@/lib/resources/resources.registry";
import OpenInObsidianButton from "./OpenInObsidianButton";

type ResourceListProps = {
  resources: ListedResource[];
  entry: ResourceRegistryEntry;
  projectId: string;
};

export default function ResourceList({
  resources,
  entry,
  projectId,
}: ResourceListProps) {
  if (resources.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-muted-foreground/30 bg-muted/10 px-6 py-10 text-center text-sm text-muted-foreground">
        Aucune resource trouvée dans <code>{entry.vaultFolder}</code>.
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-border/70 bg-background">
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-4 border-b border-border/70 bg-muted/30 px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        <div>Resource</div>
        <div>Résumé</div>
        <div className="text-right">Actions</div>
      </div>
      <div className="divide-y divide-border/60">
        {resources.map((resource) => {
          const summary = entry.buildSummary(resource);
          return (
            <div
              key={resource.id}
              className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-4 px-4 py-3"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-foreground">
                  {resource.title}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {resource.id}
                </p>
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm text-muted-foreground">
                  {summary || "—"}
                </p>
              </div>
              <div className="flex items-center justify-end gap-2">
                <Button variant="outline" size="sm" disabled>
                  Ouvrir
                </Button>
                <OpenInObsidianButton
                  projectId={projectId}
                  relativePath={resource.relativePath}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
