"use client";

import { useEffect, useMemo, useState } from "react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";  
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import   type { ResourceType,  } from "@/lib/resources/resources.registry";
import { ResourceListItem } from "@/lib/server/resources/resource-mentions";
type ResourceDialogMode = "create" | "edit";

type ResourceDialogProps = {
  open: boolean;
  mode: ResourceDialogMode;
  type: ResourceType;
  projectId?: string;
  resourceId?: string;
  initialTitle?: string;
  onOpenChange: (open: boolean) => void;
  onSuccess?: (resource: ResourceListItem) => void;
};

export function ResourceDialog({
  open,
  mode,
  type,
  projectId,
  resourceId,
  initialTitle,
  onOpenChange,
  onSuccess,
}: ResourceDialogProps) {
  const [title, setTitle] = useState(initialTitle ?? "");
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isEdit = mode === "edit";

  useEffect(() => {
    if (!open) return;
    setError(null);
    setIsSaving(false);
    if (initialTitle) {
      setTitle(initialTitle);
      return;
    }
    if (!isEdit || !resourceId) {
      setTitle("");
      return;
    }
    setIsLoading(true);
    const params = new URLSearchParams();
    params.set("type", type);
    params.set("id", resourceId);
    if (projectId) {
      params.set("projectId", projectId);
    }
    fetch(`/api/obsiflow/resources/get?${params.toString()}`)
      .then((response) => response.json())
      .then((payload) => {
        if (!payload?.ok || !payload.resource) {
          setError("Resource introuvable.");
          return;
        }
        setTitle(payload.resource.title ?? "");
      })
      .catch(() => setError("Impossible de charger la resource."))
      .finally(() => setIsLoading(false));
  }, [initialTitle, isEdit, open, projectId, resourceId, type]);

  const titleLabel = useMemo(() => {
    if (mode === "create") {
      return `Creer une ${type}`;
    }
    return `Modifier ${type}`;
  }, [mode, type]);

  const handleClose = () => {
    if (isSaving) return;
    onOpenChange(false);
  };

  const handleSubmit = async () => {
    if (!title.trim()) {
      setError("Le titre est obligatoire.");
      return;
    }
    setIsSaving(true);
    setError(null);
    try {
      const endpoint =
        mode === "create"
          ? "/api/obsiflow/resources/create"
          : "/api/obsiflow/resources/update";
      const body =
        mode === "create"
          ? { type, title: title.trim(), projectId }
          : { type, id: resourceId, title: title.trim(), projectId };
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.resource) {
        setError(payload?.error ?? "Impossible de sauvegarder.");
        return;
      }
      onSuccess?.(payload.resource);
      onOpenChange(false);
    } catch {
      setError("Impossible de sauvegarder.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-obsiflow-editing="true">
        <DialogHeader>
          <DialogTitle>{titleLabel}</DialogTitle>
          <DialogDescription>
            Renseigne les informations principales de la resource.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <label className="text-sm font-medium">Titre</label>
            <Input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Titre..."
              disabled={isSaving || isLoading}
              autoFocus
            />
          </div>
          <div className="rounded border border-dashed px-3 py-2 text-xs text-muted-foreground">
            Champs specifiques au type : a venir.
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="ghost"
            onClick={handleClose}
            disabled={isSaving}
          >
            Annuler
          </Button>
          <Button
            type="button"
            onClick={handleSubmit}
            disabled={isSaving || isLoading}
          >
            {isSaving
              ? "Sauvegarde..."
              : mode === "create"
                ? "Creer"
                : "Sauvegarder"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
