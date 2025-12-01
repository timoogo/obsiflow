"use client";

import type { ReactNode } from "react";
import type {
  ModuleTemplateInstance,
  ModuleTemplateDefinition,
} from "@/core/template-renderer";

export type ModuleRendererProps = {
  definition: ModuleTemplateDefinition;
  instance: ModuleTemplateInstance;
  onChange?: (next: ModuleTemplateInstance) => void;
};

export type ModuleRenderer = (props: ModuleRendererProps) => ReactNode;

const registry = new Map<string, ModuleRenderer>();

function placeholderRenderer(props: ModuleRendererProps) {
  return (
    <div className="rounded border border-dashed p-3 text-xs text-muted-foreground">
      Module <strong>{props.definition.label}</strong> (#{props.definition.id})
    </div>
  );
}

export function registerModuleRenderer(id: string, renderer: ModuleRenderer) {
  registry.set(id, renderer);
}

export function resolveModuleRenderer(moduleId: string): ModuleRenderer {
  return registry.get(moduleId) ?? placeholderRenderer;
}

// base modules
registerModuleRenderer("core.textarea", placeholderRenderer);
registerModuleRenderer("core.checklist", placeholderRenderer);
registerModuleRenderer("core.note", placeholderRenderer);
