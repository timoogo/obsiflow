"use client";

import type { ModuleTemplateInstance } from "@/core/template-renderer";
import { resolveModuleRenderer } from "@/app/board/modules";

type CardModuleRendererProps = {
  instance: ModuleTemplateInstance;
};

export function CardModuleRenderer({ instance }: CardModuleRendererProps) {
  const Component = resolveModuleRenderer(instance.moduleType);
  // TODO: fetch and supply module definition from template engine
  return (
    <div className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
      Module renderer placeholder for <strong>{instance.moduleType}</strong>
      <Component
        definition={{
          id: instance.moduleType,
          label: instance.moduleType,
          fields: [],
        }}
        instance={instance}
      />
    </div>
  );
}
