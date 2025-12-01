"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useEffect, useState } from "react";

type SaveTemplateDialogProps = {
  open: boolean;
  defaultLabel: string;
  onOpenChange: (open: boolean) => void;
  onConfirm: (payload: { label: string; description?: string }) => Promise<void> | void;
  isSubmitting?: boolean;
};

export function SaveTemplateDialog({
  open,
  defaultLabel,
  onOpenChange,
  onConfirm,
  isSubmitting,
}: SaveTemplateDialogProps) {
  const [label, setLabel] = useState(defaultLabel);
  const [description, setDescription] = useState("");

  useEffect(() => {
    if (open) {
      setLabel(defaultLabel);
      setDescription("");
    }
  }, [defaultLabel, open]);

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 bg-black/40" />
        <DialogPrimitive.Content className="fixed left-1/2 top-1/2 z-50 w-full max-w-md -translate-x-1/2 -translate-y-1/2 rounded-md border bg-background p-6 shadow-lg">
          <DialogPrimitive.Title className="text-lg font-semibold">
            Enregistrer comme template
          </DialogPrimitive.Title>
          <div className="mt-4 space-y-4">
            <div className="space-y-1">
              <label className="text-sm font-medium">Nom du template</label>
              <input
                type="text"
                className="w-full rounded border px-3 py-2 text-sm"
                value={label}
                onChange={(event) => setLabel(event.target.value)}
              />
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium">Description (optionnel)</label>
              <textarea
                className="h-24 w-full rounded border px-3 py-2 text-sm"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
              />
            </div>
          </div>
          <div className="mt-6 flex justify-end gap-2">
            <DialogPrimitive.Close asChild>
              <button
                type="button"
                className="rounded border px-4 py-2 text-sm"
              >
                Annuler
              </button>
            </DialogPrimitive.Close>
            <button
              type="button"
              className="rounded bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
              disabled={!label.trim() || isSubmitting}
              onClick={() =>
                onConfirm({
                  label: label.trim(),
                  description: description.trim() || undefined,
                })
              }
            >
              {isSubmitting ? "Enregistrement…" : "Enregistrer"}
            </button>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
