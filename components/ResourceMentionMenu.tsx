"use client";

import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import type {
  ResourceRegistryEntry,
  ResourceType,
} from "@/lib/resources/resources.registry";
import type { ResourceListItem } from "@/lib/server/resources/resource-mentions";

type ResourceMentionMenuProps = {
  mode: "type" | "resource";
  filteredTypes: ResourceRegistryEntry[];
  activeEntry: ResourceRegistryEntry | null;
  resources: ResourceListItem[];
  isLoading: boolean;
  commandValue: string;
  onCommandValueChange: (value: string) => void;
  onSelectType: (type: ResourceType) => void;
  onSelectResource: (id: string) => void;
  onCreateResource: () => void;
  resourceSearch: string;
  onResourceSearchChange: (value: string) => void;
};

export function ResourceMentionMenu({
  mode,
  filteredTypes,
  activeEntry,
  resources,
  isLoading,
  commandValue,
  onCommandValueChange,
  onSelectType,
  onSelectResource,
  onCreateResource,
  resourceSearch,
  onResourceSearchChange,
}: ResourceMentionMenuProps) {
  const hasResources = resources.length > 0;
  return (
    <Command
      value={commandValue}
      onValueChange={onCommandValueChange}
      shouldFilter={false}
    >
      {mode === "resource" && (
        <CommandInput
          placeholder="Rechercher une resource..."
          value={resourceSearch}
          onValueChange={onResourceSearchChange}
          data-obsiflow-editing="true"
        />
      )}
      <CommandList>
        {mode === "type" && filteredTypes.length === 0 && (
          <CommandEmpty>Aucun type disponible.</CommandEmpty>
        )}

        {mode === "type" && filteredTypes.length > 0 && (
          <CommandGroup heading="Types">
            {filteredTypes.map((entry) => (
              <CommandItem
                key={entry.typeSingular}
                value={`type:${entry.typeSingular}`}
                onSelect={() => onSelectType(entry.typeSingular)}
              >
                <div className="flex flex-col">
                  <span className="text-sm">{entry.label}</span>
                  <span className="text-[11px] text-muted-foreground">
                    @{entry.typeSingular}
                  </span>
                </div>
              </CommandItem>
            ))}
          </CommandGroup>
        )}

        {mode === "resource" && activeEntry && (
          <CommandGroup heading={activeEntry.label}>
            <CommandItem
              value={`create:${activeEntry.typeSingular}`}
              onSelect={onCreateResource}
            >
              <span className="text-sm">{activeEntry.createLabel}</span>
            </CommandItem>

            {isLoading && (
              <div className="flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground">
                Chargement…
              </div>
            )}

            {!isLoading &&
              hasResources &&
              resources.map((resource) => (
                <CommandItem
                  key={resource.id}
                  value={`resource:${resource.id}`}
                  onSelect={() => onSelectResource(resource.id)}
                >
                  <div className="flex flex-col">
                    <span className="text-sm">{resource.title}</span>
                    {resource.summary ? (
                      <span className="text-[11px] text-muted-foreground">
                        {resource.summary}
                      </span>
                    ) : (
                      <span className="text-[11px] text-muted-foreground">
                        {resource.id}
                      </span>
                    )}
                  </div>
                </CommandItem>
              ))}
          </CommandGroup>
        )}

        {mode === "resource" && !isLoading && !hasResources && (
          <CommandEmpty>Aucune resource trouvée.</CommandEmpty>
        )}
      </CommandList>
    </Command>
  );
}
