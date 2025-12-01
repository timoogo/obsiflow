import { useCallback, useMemo, useState } from "react";
import type { Card, Module } from "./card-modules.logic";
import {
  renderModulesToMarkdown,
  serializeModulesForYaml,
} from "./card-modules.logic";
import type { BoardDescriptor } from "@/lib/obsiflow/board.identity";
import { descriptorToIdentifier } from "@/lib/obsiflow/board.identity";

type UseCardSavingParams = {
  card: Card | null;
  descriptor: BoardDescriptor | null;
  title: string;
  modules: Module[];
  onSaved?: () => Promise<void> | void;
};

export function useCardSaving({
  card,
  descriptor,
  title,
  modules,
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
    const base = { ...(card.yaml ?? {}) } as Record<string, unknown>;
    base.modules = serializeModulesForYaml(modules);
    try {
      return JSON.stringify(base, null, 2);
    } catch {
      return String(base);
    }
  }, [card, modules]);

  const disabled = !card || !descriptor || isSaving;

  const handleSave = useCallback(async () => {
    if (!card || !descriptor) return false;
    setIsSaving(true);
    setError(null);
    try {
      const metadata = {
        ...(card.yaml ?? {}),
        modules: serializeModulesForYaml(modules),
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
          content: finalMarkdown,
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
  }, [card, descriptor, finalMarkdown, modules, onSaved, title]);

  const handleSaveTemplate = useCallback(async () => {
    if (!card || !descriptor) return;
    try {
      const boardIdentifier = descriptorToIdentifier(descriptor);
      const response = await fetch("/api/card-templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          templateName: title?.trim() || card.id,
          projectId: descriptor.projectId,
          boardId: boardIdentifier,
          cardId: card.id,
          modules: serializeModulesForYaml(modules),
          content: finalMarkdown,
        }),
      });

      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload?.error ?? "Impossible d’enregistrer le template");
      }

      console.log("[CardDialog] Template enregistré", { cardId: card.id });
    } catch (templateError) {
      const message =
        templateError instanceof Error
          ? templateError.message
          : "Erreur lors de l’enregistrement du template";
      setError(message);
      throw templateError;
    }
  }, [card, descriptor, finalMarkdown, modules, title]);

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
