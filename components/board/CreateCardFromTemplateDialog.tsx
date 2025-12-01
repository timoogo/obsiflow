"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { BoardDescriptor } from "@/lib/obsiflow/board.identity";
import {
  descriptorToQuery,
} from "@/lib/obsiflow/board.identity";
import type {
  CardTemplateSummary,
  TemplateVariableDefinition,
} from "@/core/template-renderer";

export type TemplateCreationResult = {
  cardId: string;
  columnId: string;
  path: string;
};

type CreateCardFromTemplateDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  descriptor: BoardDescriptor | null;
  columnId: string | null;
  onCreate: (params: {
    columnId: string;
    templateId: string;
    variables: Record<string, unknown>;
  }) => Promise<TemplateCreationResult>;
  onCardCreated?: (result: TemplateCreationResult) => void;
};

type Step = "template" | "variables";

// Valeurs possibles pour une variable de template côté UI
type VariableValue = string | number | boolean | null;

function TemplateCard(props: {
  template: CardTemplateSummary;
  selected: boolean;
  onSelect: () => void;
}) {
  const { template, selected, onSelect } = props;
  const initial = template.label?.trim()?.charAt(0)?.toUpperCase() ?? "?";

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`flex h-32 w-full flex-col items-center justify-center rounded-2xl border bg-card px-6 py-4 text-center shadow-sm transition
        hover:border-primary/60 hover:bg-card/80
        focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background
        ${
          selected
            ? "border-primary bg-primary/10"
            : "border-border"
        }`}
    >
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-muted text-sm font-semibold">
        {initial}
      </div>
      <span className="text-sm font-medium underline decoration-primary/60">
        {template.label}
      </span>
      {template.description && (
        <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
          {template.description}
        </p>
      )}
    </button>
  );
}

export function CreateCardFromTemplateDialog({
  open,
  onOpenChange,
  descriptor,
  columnId,
  onCreate,
  onCardCreated,
}: CreateCardFromTemplateDialogProps) {
  const [step, setStep] = useState<Step>("template");
  const [templates, setTemplates] = useState<CardTemplateSummary[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(
    null,
  );
  const [variables, setVariables] = useState<Record<string, VariableValue>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const selectedTemplate = useMemo(
    () => templates.find((template) => template.id === selectedTemplateId) ?? null,
    [selectedTemplateId, templates],
  );

  useEffect(() => {
    if (!selectedTemplate) return;

    setVariables(previous => {
      const next: Record<string, VariableValue> = {};

      selectedTemplate.variables.forEach(variable => {
        const previousValue = previous[variable.key];

        if (previousValue !== undefined) {
          next[variable.key] = previousValue;
        } else if (
          variable.defaultValue !== undefined &&
          variable.defaultValue !== null
        ) {
          next[variable.key] = variable.defaultValue as VariableValue;
        } else if (variable.type === "boolean") {
          next[variable.key] = false;
        } else {
          next[variable.key] = "";
        }
      });

      return next;
    });
  }, [selectedTemplate]);

  useEffect(() => {
    if (!open) {
      setTemplates([]);
      setSelectedTemplateId(null);
      setVariables({});
      setStep("template");
      setError(null);
      return;
    }

    if (!descriptor) return;

    setIsLoading(true);
    setError(null);

    const params = descriptorToQuery(descriptor);

    fetch(`/api/card-templates?${params.toString()}`, {
      cache: "no-store",
    })
      .then(async response => {
        const payload = await response.json().catch(() => null);
        if (!response.ok || !payload) {
          throw new Error(
            (payload && (payload as any).error) ||
              "Impossible de charger les templates.",
          );
        }

        setTemplates(payload.templates ?? []);

        if (payload.templates?.length === 1) {
          setSelectedTemplateId(payload.templates[0].id);
        }
      })
      .catch((fetchError: unknown) => {
        const message =
          fetchError instanceof Error
            ? fetchError.message
            : "Impossible de charger les templates.";
        setError(message);
      })
      .finally(() => setIsLoading(false));
  }, [descriptor, open]);

  const handleVariableChange = useCallback(
    (variable: TemplateVariableDefinition, value: VariableValue) => {
      setVariables(prev => ({
        ...prev,
        [variable.key]: value,
      }));
    },
    [],
  );

  const canProceedToVariables =
    Boolean(selectedTemplateId) || (templates.length === 1 && !selectedTemplateId);

  const handleNextStep = useCallback(() => {
    if (!canProceedToVariables) return;
    setStep("variables");
    if (templates.length === 1 && !selectedTemplateId) {
      setSelectedTemplateId(templates[0].id);
    }
  }, [canProceedToVariables, selectedTemplateId, templates]);

  const handleCreate = useCallback(async () => {
    if (!selectedTemplate || !columnId) return;

    setIsSubmitting(true);

    try {
      const result = await onCreate({
        columnId,
        templateId: selectedTemplate.id,
        variables,
      });
      onOpenChange(false);
      onCardCreated?.(result);
    } catch (submitError) {
      const message =
        submitError instanceof Error
          ? submitError.message
          : "Impossible de créer la card.";
      setError(message);
    } finally {
      setIsSubmitting(false);
    }
  }, [columnId, onCardCreated, onCreate, onOpenChange, selectedTemplate, variables]);

  const renderVariableInput = (variable: TemplateVariableDefinition) => {
    const rawValue: VariableValue =
      variables[variable.key] ??
      (variable.defaultValue as VariableValue) ??
      (variable.type === "boolean" ? false : "");

    switch (variable.type) {
      case "number": {
        const numberValue =
          typeof rawValue === "number"
            ? rawValue
            : typeof rawValue === "string" && rawValue !== ""
            ? Number(rawValue)
            : "";

        return (
          <input
            type="number"
            className="w-full rounded border px-3 py-2 text-sm"
            value={numberValue}
            onChange={event =>
              handleVariableChange(
                variable,
                event.target.value === "" ? null : Number(event.target.value),
              )
            }
          />
        );
      }

      case "boolean":
        return (
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={Boolean(rawValue)}
              onChange={event =>
                handleVariableChange(variable, event.target.checked)
              }
            />
            {variable.label}
          </label>
        );

      case "select": {
        const stringValue =
          typeof rawValue === "string"
            ? rawValue
            : rawValue == null
            ? ""
            : String(rawValue);

        return (
          <select
            className="w-full rounded border px-3 py-2 text-sm"
            value={stringValue}
            onChange={event =>
              handleVariableChange(variable, event.target.value)
            }
          >
            <option value="">Sélectionner…</option>
            {variable.options?.map(option => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        );
      }

      default: {
        const stringValue =
          typeof rawValue === "string"
            ? rawValue
            : rawValue == null
            ? ""
            : String(rawValue);

        return (
          <input
            type="text"
            className="w-full rounded border px-3 py-2 text-sm"
            value={stringValue}
            onChange={event =>
              handleVariableChange(variable, event.target.value)
            }
          />
        );
      }
    }
  };

  const isCreateDisabled =
    !selectedTemplate ||
    !columnId ||
    selectedTemplate.variables.some(variable => {
      if (!variable.required) return false;
      const value = variables[variable.key];
      return value === undefined || value === null || value === "";
    });

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 bg-black/40" />
        <DialogPrimitive.Content className="fixed left-1/2 top-1/2 z-50 w-full max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-md border bg-background shadow-lg focus:outline-none">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <DialogPrimitive.Title className="text-base font-medium">
              Créer une card via template
            </DialogPrimitive.Title>
            <DialogPrimitive.Close className="text-sm text-muted-foreground">
              ×
            </DialogPrimitive.Close>
          </div>

          <div className="px-4 py-4">
            {error && (
              <p className="mb-3 rounded border border-destructive bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {error}
              </p>
            )}

            {!descriptor && (
              <p className="text-sm text-muted-foreground">
                Sélectionnez un board pour créer une card.
              </p>
            )}

            {descriptor && step === "template" && (
              <div className="space-y-3">
                {isLoading ? (
                  <p className="text-sm text-muted-foreground">
                    Chargement des templates…
                  </p>
                ) : templates.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    Aucun template disponible. Enregistrez une card comme
                    template pour commencer.
                  </p>
                ) : (
                  <ul className="grid gap-3 sm:grid-cols-2">
                    {templates.map(template => (
                      <li key={template.id}>
                        <TemplateCard
                          template={template}
                          selected={selectedTemplateId === template.id}
                          onSelect={() => setSelectedTemplateId(template.id)}
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {descriptor && step === "variables" && selectedTemplate && (
              <div className="space-y-4">
                {selectedTemplate.variables.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    Ce template n&apos;a pas de variables configurables.
                  </p>
                ) : (
                  selectedTemplate.variables.map(variable => (
                    <div key={variable.key} className="space-y-1">
                      <label className="text-sm font-medium">
                        {variable.label}
                        {variable.required && (
                          <span className="text-destructive"> *</span>
                        )}
                      </label>
                      {variable.description && (
                        <p className="text-xs text-muted-foreground">
                          {variable.description}
                        </p>
                      )}
                      {renderVariableInput(variable)}
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 border-t px-4 py-3">
            <button
              type="button"
              className="rounded border px-4 py-2 text-sm"
              onClick={() => onOpenChange(false)}
            >
              Annuler
            </button>

            {step === "template" ? (
              <button
                type="button"
                className="rounded bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
                disabled={isLoading || !canProceedToVariables}
                onClick={handleNextStep}
              >
                Continuer
              </button>
            ) : (
              <button
                type="button"
                className="rounded bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
                disabled={isCreateDisabled || isSubmitting}
                onClick={handleCreate}
              >
                {isSubmitting ? "Création…" : "Créer la card"}
              </button>
            )}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
