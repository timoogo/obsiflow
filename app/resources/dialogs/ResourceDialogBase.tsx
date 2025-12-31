"use client";

import type { ReactNode } from "react";
import { useEffect, useMemo, useRef, useState } from "react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

type ResourceDialogBaseProps<T> = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: "create" | "edit";
  title: string;
  description?: string;
  initialValues: T;
  values?: T;
  onValuesChange?: (next: T) => void;
  onSubmit: (values: T) => Promise<void> | void;
  renderBody: (values: T, setValues: (next: T) => void) => ReactNode;
  submitLabel: string;
  isLoading?: boolean;
  isSaving?: boolean;
  error?: string | null;
  isSubmitDisabled?: boolean;
  footerStart?: ReactNode;
};

function resolveErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  return "Une erreur est survenue.";
}

export function ResourceDialogBase<T>({
  open,
  onOpenChange,
  mode,
  title,
  description,
  initialValues,
  values: controlledValues,
  onValuesChange,
  onSubmit,
  renderBody,
  submitLabel,
  isLoading,
  isSaving: isSavingProp,
  error: errorProp,
  isSubmitDisabled,
  footerStart,
}: ResourceDialogBaseProps<T>) {
  const [internalValues, setInternalValues] = useState(initialValues);
  const [localError, setLocalError] = useState<string | null>(errorProp ?? null);
  const [internalSaving, setInternalSaving] = useState(false);
  const contentRef = useRef<HTMLDivElement | null>(null);

  const values = (controlledValues ?? internalValues) as T;

  useEffect(() => {
    if (!open) return;
    setInternalValues(initialValues);
  }, [initialValues, open]);

  useEffect(() => {
    if (!open) return;
    setLocalError(errorProp ?? null);
  }, [errorProp, open]);

  useEffect(() => {
    if (!open) return;
    const node = contentRef.current;
    if (!node) return;
    const target = node.querySelector<HTMLElement>(
      "input, textarea, select, button"
    );
    target?.focus();
  }, [open]);

  const isSaving = isSavingProp ?? internalSaving;

  const setValues = (next: T) => {
    if (onValuesChange) {
      onValuesChange(next);
      return;
    }
    setInternalValues(next);
  };

  const disabled = Boolean(isLoading || isSaving);

  const handleClose = () => {
    if (isSaving) return;
    onOpenChange(false);
  };

  const handleSubmit = async () => {
    if (disabled || isSubmitDisabled) return;
    setLocalError(null);
    if (isSavingProp === undefined) {
      setInternalSaving(true);
    }
    try {
      await onSubmit(values);
      onOpenChange(false);
    } catch (error) {
      setLocalError(resolveErrorMessage(error));
    } finally {
      if (isSavingProp === undefined) {
        setInternalSaving(false);
      }
    }
  };

  const submitText = useMemo(() => submitLabel, [submitLabel]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-obsiflow-editing="true"
        data-dialog-mode={mode}
        ref={contentRef}
      >
        <DialogHeader className="space-y-1">
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>

        <div className="grid gap-5">
          {renderBody(values, setValues)}
          {localError && <p className="text-sm text-destructive">{localError}</p>}
        </div>

        <DialogFooter className="mt-2">
          {footerStart}
          <Button type="button" variant="outline" onClick={handleClose}>
            Annuler
          </Button>
          <Button
            type="button"
            disabled={disabled || Boolean(isSubmitDisabled)}
            onClick={handleSubmit}
          >
            {isSaving ? "Sauvegarde..." : submitText}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
