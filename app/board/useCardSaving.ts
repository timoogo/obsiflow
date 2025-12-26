import { useCallback, useMemo, useState } from "react";
import type { Card, Module } from "./card-modules.logic";
import {
  renderModulesToMarkdown,
  serializeModulesForYaml,
} from "./card-modules.logic";
import type { BoardDescriptor } from "@/lib/obsiflow/board.identity";

type UseCardSavingParams = {
  card: Card | null;
  descriptor: BoardDescriptor | null;
  title: string;
  modules: Module[];
  metadataOverride?: Record<string, unknown>;
  onSaved?: () => Promise<void> | void;
};

export function useCardSaving({
  card,
  descriptor,
  title,
  modules,
  metadataOverride,
  onSaved,
}: UseCardSavingParams) {
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const finalMarkdown = useMemo(() => {
    if (modules.length === 0) {
      return (card?.content ?? "").trim();
    }
    return renderModulesToMarkdown(modules);
  }, [card?.content, modules]);

  const metadataPreview = useMemo(() => {
    if (!card) return "{}";
    const base = {
      ...(metadataOverride ?? (card.yaml ?? {})),
    } as Record<string, unknown>;
    base.modules = serializeModulesForYaml(modules);
    try {
      return JSON.stringify(base, null, 2);
    } catch {
      return String(base);
    }
  }, [card, metadataOverride, modules]);

  const disabled = !card || !descriptor || isSaving;

  const handleSave = useCallback(async (overrides?: {
    modules?: Module[];
    metadata?: Record<string, unknown>;
  }) => {
    if (!card || !descriptor) return false;
    setIsSaving(true);
    setError(null);
    try {
      const modulesToSave = overrides?.modules ?? modules;
      const markdown =
        modulesToSave.length === 0
          ? (card?.content ?? "").trim()
          : renderModulesToMarkdown(modulesToSave);
      const metadataBase =
        overrides?.metadata ?? metadataOverride ?? (card.yaml ?? {});
      const metadata = {
        ...metadataBase,
        modules: serializeModulesForYaml(modulesToSave),
      };

      const response = await fetch("/api/cards/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: descriptor.projectId,
          branch: descriptor.branchName,
          mode: descriptor.mode,
          slug: descriptor.slug,
          path: card.path,
          title,
          content: markdown,
          metadata,
        }),
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok || payload?.success === false) {
        throw new Error(payload?.error ?? "Erreur lors de la sauvegarde");
      }

      await onSaved?.();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur lors de l’enregistrement");
      return false;
    } finally {
      setIsSaving(false);
    }
  }, [card, descriptor, metadataOverride, modules, onSaved, title]);

  const handleSaveTemplate = useCallback(
    async ({ label, description }: { label: string; description?: string }) => {
      if (!card || !descriptor) return false;
      setIsSaving(true);
      setError(null);
      try {
        const response = await fetch("/api/card-templates", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            label,
            description,
            projectId: descriptor.projectId,
            branch: descriptor.branchName,
            mode: descriptor.mode,
            slug: descriptor.slug,
            modules: serializeModulesForTemplate(modules),
            variables: [],
            layout: buildTemplateLayout(modules),
            type: card.yaml?.type,
          }),
        });

        if (!response.ok) {
          const payload = await response.json().catch(() => ({}));
          throw new Error(payload?.error ?? "Impossible d’enregistrer le template");
        }

        return true;
      } catch (templateError) {
        const message =
          templateError instanceof Error
            ? templateError.message
            : "Erreur lors de l’enregistrement du template";
        setError(message);
        return false;
      } finally {
        setIsSaving(false);
      }
    },
    [card, descriptor, modules]
  );

  return {
    disabled,
    finalMarkdown,
    metadataPreview,
    isSaving,
    error,
    handleSave,
    handleSaveTemplate,
    setError,
  };
}
function serializeModulesForTemplate(modules: Module[]) {
  const serialized = serializeModulesForYaml(modules);
  return serialized.map((module) => ({
    id: module.id,
    moduleType: module.kind,
    bindings: {},
  }));
}

function buildTemplateLayout(modules: Module[]) {
  if (modules.length === 0) {
    return "## default";
  }
  const placeholders = modules
    .map((module) => `@module(${module.id})`)
    .join("\n\n");
  return `## default\n\n${placeholders}`.trim();
}
