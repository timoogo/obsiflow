"use client";

import { ResourceDialogBase } from "@/app/resources/dialogs/ResourceDialogBase";
import {
  useCommandFocusParticipant,
  type CommandFocusInsideHandlers,
} from "@/app/shared/command-focus.controller";
import { ProjectFileCombobox } from "@/components/ProjectFileCombobox";
import { ResourceMentionMenu } from "@/components/ResourceMentionMenu";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
} from "@/components/ui/popover";
import { useResourceMention } from "@/hooks/useResourceMention";
import { useResourceTokenMetadata } from "@/hooks/useResourceTokenMetadata";
import {
  parseResourceTokens,
  removeResourceTokenAtCaret,
  splitResourceTokens,
  type ResourceToken,
} from "@/lib/resources/resource-tokens";
import { getResourceRegistryEntryByKey, type ResourceType } from "@/lib/resources/resources.registry";
import type { ResourceListItem } from "@/lib/server/resources/resource-mentions";
import {
  AlertTriangleIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ExternalLinkIcon,
  Loader2Icon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react";
import type {
  Dispatch,
  DragEvent,
  JSX,
  KeyboardEvent,
  ReactNode,
  SetStateAction,
} from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  ChecklistItem,
  ChecklistModule,
  Module,
} from "./card-modules.logic";
import { MODULE_TYPE_LABELS } from "./card-modules.logic";
import { flattenModules } from "./card-modules.tree";
import { findChecklistNeighborIds, findChecklistPath } from "./checklist.tree";
import type { DateAnnotation } from "./date-model";
import { formatIsoDate } from "./date-model";
import { splitDateTokens } from "./date-tokens";
import { DateDialog, DateType, type DateDialogValue } from "./DateDialog";
import type { ModulesStructureControllerState } from "./useModulesStructureController";

type ContextFileDraft = {
  path: string;
  label: string;
  error?: string;
};

type ContextFileAnalysisStats = {
  functionsFound: number;
  constantsFound: number;
  functionsAdded: number;
  constantsAdded: number;
};

type ContextFileSymbolEntry = {
  name: string;
  documented?: boolean;
};

type ContextFileAnalysisEntry = {
  status: "idle" | "loading" | "success" | "error";
  message?: string;
  created?: boolean;
  updated?: boolean;
  stats?: ContextFileAnalysisStats;
  symbols?: {
    functions: ContextFileSymbolEntry[];
    constants: ContextFileSymbolEntry[];
  };
};

type DateTokenClickPayload = {
  moduleId: string;
  itemId?: string;
  field: "checklist" | "textarea";
  tokenIndex: number;
  tokenId?: string;
};

type InlineDateContext = Omit<DateTokenClickPayload, "tokenId" | "tokenIndex">;

type InlineDateRendererProps = {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  context: InlineDateContext;
  dateAnnotations: Record<string, DateAnnotation>;
  onDateTokenClick: (payload: DateTokenClickPayload) => void;
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void;
  onFocus?: () => void;
  registerInputRef?: (node: HTMLInputElement | null) => void;
  projectId: string;
};

function buildDateTokenLabel(
  annotation?: DateAnnotation,
  hasId?: boolean
): string {
  if (!annotation) {
    return hasId ? "Date non résolue" : "Créer une date";
  }
  if (annotation.type === "range") {
    const rangeLabel = `${formatIsoDate(annotation.from)} → ${formatIsoDate(
      annotation.to
    )}`;
    return annotation.label
      ? `${annotation.label} · ${rangeLabel}`
      : rangeLabel;
  }
  const dateLabel = `${formatIsoDate(annotation.date)}${
    annotation.time ? ` · ${annotation.time}` : ""
  }`;
  return annotation.label ? `${annotation.label} · ${dateLabel}` : dateLabel;
}

function formatTimeLabel(time?: string): string | null {
  if (!time) return null;
  const match = time.match(/^(\d{2}):(\d{2})$/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = match[2];
  const hoursLabel = `${Number.isNaN(hours) ? match[1] : hours}h`;
  if (minutes === "00") return hoursLabel;
  return `${hoursLabel}${minutes}`;
}

function buildDateResourceLabel(
  frontmatter: Record<string, unknown> | undefined,
  fallback: string
): string {
  if (!frontmatter) return fallback;
  const dateType =
    typeof frontmatter.dateType === "string" ? frontmatter.dateType : undefined;
  const date =
    typeof frontmatter.date === "string" ? frontmatter.date : undefined;
  const from =
    typeof frontmatter.from === "string" ? frontmatter.from : undefined;
  const to = typeof frontmatter.to === "string" ? frontmatter.to : undefined;
  const time =
    typeof frontmatter.time === "string" ? frontmatter.time : undefined;
  const label =
    typeof frontmatter.label === "string" ? frontmatter.label : undefined;

  let base: string | null = null;
  if (dateType === "range" || (from && to)) {
    if (from && to) {
      base = `${formatIsoDate(from)} → ${formatIsoDate(to)}`;
    }
  } else if (date) {
    base = formatIsoDate(date);
  }

  const timeLabel = formatTimeLabel(time);
  const parts = [base, timeLabel, label].filter(Boolean) as string[];
  return parts.length ? parts.join(" - ") : fallback;
}

function buildDateDialogValueFromFrontmatter(
  frontmatter?: Record<string, unknown>
): DateDialogValue | undefined {
  if (!frontmatter) return undefined;
  const dateType =
    typeof frontmatter.dateType === "string"
      ? (frontmatter.dateType as DateType)
      : undefined;
  if (!dateType) return undefined;
  const label =
    typeof frontmatter.label === "string" ? frontmatter.label : undefined;
  if (dateType === "range") {
    return {
      dateType,
      from: typeof frontmatter.from === "string" ? frontmatter.from : undefined,
      to: typeof frontmatter.to === "string" ? frontmatter.to : undefined,
      label,
    };
  }
  return {
    dateType,
    date: typeof frontmatter.date === "string" ? frontmatter.date : undefined,
    time: typeof frontmatter.time === "string" ? frontmatter.time : undefined,
    label,
  };
}

function buildDateResourceMetadata(value: DateDialogValue) {
  return {
    dateType: value.dateType,
    ...(value.date ? { date: value.date } : {}),
    ...(value.time ? { time: value.time } : {}),
    ...(value.from ? { from: value.from } : {}),
    ...(value.to ? { to: value.to } : {}),
    ...(value.label ? { label: value.label } : {}),
  };
}

function buildDateResourceTitle(value: DateDialogValue): string {
  if (value.label) return value.label;
  if (value.dateType === "range" && value.from && value.to) {
    return `${formatIsoDate(value.from)} → ${formatIsoDate(value.to)}`;
  }
  if (value.date) {
    const timeLabel = formatTimeLabel(value.time);
    return timeLabel
      ? `${formatIsoDate(value.date)} - ${timeLabel}`
      : formatIsoDate(value.date);
  }
  return "Nouvelle date";
}

type ResourceRenderConfig = {
  resourceItems: Record<string, ResourceListItem>;
  onResourceClick: (token: ResourceToken) => void;
  onResourceDoubleClick: (token: ResourceToken) => void;
};

function renderResourceSegments(
  value: string,
  config: ResourceRenderConfig,
  keyPrefix: string
) {
  return splitResourceTokens(value).map((segment, index) => {
    if (segment.kind === "text") {
      return (
        <span
          key={`${keyPrefix}-text-${index}`}
          className="whitespace-pre-wrap"
        >
          {segment.value}
        </span>
      );
    }

    const token = segment.token;
    const resource = config.resourceItems[token.id];
    const entry = getResourceRegistryEntryByKey(token.type);
    
    const label =
      entry && resource
        ? entry.buildSummary({
            id: resource.id,
            title: resource.title,
            frontmatter: resource.frontmatter ?? {},
            relativePath: resource.relativePath,
          })
        : (resource?.title ?? token.id);
    
    return (
      <button
        key={`${keyPrefix}-resource-${token.id}-${index}`}
        type="button"
        className="pointer-events-auto inline-flex items-center gap-1 rounded-full border border-slate-300/60 bg-slate-100/70 px-2 py-0.5 text-xs text-slate-700 hover:bg-slate-100"
        title={token.id}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          config.onResourceClick(token);
        }}
        onDoubleClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          config.onResourceDoubleClick(token);
        }}
      >
        <span className="max-w-[200px] truncate">{label}</span>
        {token.tags.map((tag) => (
          <span
            key={`${token.id}-tag-${tag}`}
            className="text-[10px] text-slate-500"
          >
            #{tag}
          </span>
        ))}
      </button>
    );
  });
}

function renderDateTokens(
  value: string,
  context: InlineDateContext,
  dateAnnotations: Record<string, DateAnnotation>,
  onDateTokenClick: (payload: DateTokenClickPayload) => void,
  resourceConfig: ResourceRenderConfig
) {
  const parts = splitDateTokens(value);
  return parts.flatMap((part, index) => {
    if (part.type === "text") {
      return renderResourceSegments(
        part.value,
        resourceConfig,
        `text-${index}`
      );
    }
    const tokenId = part.token.id;
    const annotation = tokenId ? dateAnnotations[tokenId] : undefined;
    const isWarning = Boolean(tokenId && !annotation);
    const label = buildDateTokenLabel(annotation, Boolean(tokenId));
    return (
      <button
        key={`token-${index}`}
        type="button"
        className={`pointer-events-auto inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs ${
          isWarning
            ? "border-amber-400/60 bg-amber-50 text-amber-700"
            : "border-primary/30 bg-primary/10 text-primary"
        }`}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          onDateTokenClick({
            ...context,
            tokenId,
            tokenIndex: part.index,
          });
        }}
        title={label}
      >
        {isWarning && <AlertTriangleIcon className="h-3 w-3" />}
        <span className="max-w-[180px] truncate">{label}</span>
      </button>
    );
  });
}

function InlineDateTextInput({
  value,
  onChange,
  disabled: inputDisabled,
  placeholder,
  context,
  dateAnnotations,
  onDateTokenClick,
  onKeyDown,
  onFocus,
  registerInputRef,
  projectId,
}: InlineDateRendererProps) {
  const [isEditing, setIsEditing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const [resourceDialog, setResourceDialog] = useState<{
    mode: "edit";
    type: ResourceType;
    id: string;
  } | null>(null);
  const setInputRef = (node: HTMLInputElement | null) => {
    inputRef.current = node;
    registerInputRef?.(node);
  };
  const mention = useResourceMention({
    value,
    onChange,
    inputRef: inputRef as React.RefObject<
      HTMLInputElement | HTMLTextAreaElement
    >,
    disabled: inputDisabled,
    projectId,
  });
  const resourceTokens = useMemo(() => parseResourceTokens(value), [value]);
  const { itemsById: resourceItems, refresh: refreshResourceItems } =
    useResourceTokenMetadata(resourceTokens, projectId);

  return (
    <Popover {...mention.popoverProps}>
      <PopoverAnchor asChild>
        <div className="relative w-full">
          {!isEditing && (
            <div
              className="pointer-events-auto absolute inset-0 flex items-center gap-1 whitespace-pre-wrap text-sm"
              onClick={(event) => {
                const targetNode = event.target as HTMLElement | null;
                if (targetNode?.closest("button")) {
                  return;
                }
                setIsEditing(true);
                inputRef.current?.focus();
              }}
            >
              {renderDateTokens(
                value,
                context,
                dateAnnotations,
                onDateTokenClick,
                {
                  resourceItems,
                  onResourceClick: (token) => {
                    setResourceDialog({
                      mode: "edit",
                      type: token.type,
                      id: token.id,
                    });
                  },
                  onResourceDoubleClick: (token) => {
                    setIsEditing(true);
                    requestAnimationFrame(() => {
                      if (!inputRef.current) return;
                      inputRef.current.focus();
                      inputRef.current.setSelectionRange(
                        token.start,
                        token.end
                      );
                    });
                  },
                }
              )}
            </div>
          )}
          <input
            ref={setInputRef}
            type="text"
            className={`flex-1 w-full bg-transparent px-1 py-0.5 text-sm focus:outline-none focus:ring-0 disabled:cursor-not-allowed ${
              !isEditing ? "text-transparent caret-foreground" : ""
            }`}
            value={value}
            placeholder={placeholder}
            onChange={mention.onChange}
            onFocus={() => {
              setIsEditing(true);
              onFocus?.();
            }}
            onBlur={() => setIsEditing(false)}
            onClick={mention.onClick}
            onKeyDown={(event) => {
              if (
                (event.key === "Backspace" || event.key === "Delete") &&
                event.currentTarget.selectionStart ===
                  event.currentTarget.selectionEnd
              ) {
                const caret = event.currentTarget.selectionStart ?? 0;
                const removal = removeResourceTokenAtCaret(
                  value,
                  caret,
                  event.key === "Backspace" ? "backspace" : "delete"
                );
                if (removal.removed) {
                  event.preventDefault();
                  onChange(removal.nextText);
                  requestAnimationFrame(() => {
                    if (!inputRef.current) return;
                    inputRef.current.setSelectionRange(
                      removal.nextCaret,
                      removal.nextCaret
                    );
                  });
                  return;
                }
              }
              mention.onKeyDown(event);
              if (!event.defaultPrevented) {
                onKeyDown?.(event);
              }
            }}
            disabled={inputDisabled}
          />
        </div>
      </PopoverAnchor>
      <PopoverContent
        className="p-0 w-[280px]"
        align="start"
        sideOffset={8}
        data-obsiflow-editing="true"
      >
        <ResourceMentionMenu
          mode={mention.mode}
          filteredTypes={mention.filteredTypes}
          activeEntry={mention.activeEntry}
          resources={mention.resources}
          isLoading={mention.isLoading}
          commandValue={mention.commandValue}
          onCommandValueChange={mention.setCommandValue}
          onSelectType={mention.onSelectType}
          onSelectResource={mention.onSelectResource}
          onCreateResource={mention.onCreateResource}
          resourceSearch={mention.resourceSearch}
          onResourceSearchChange={mention.setResourceSearch}
        />
      </PopoverContent>
      {mention.createDialog.type === "date" && (
        <DateDialog
          open={mention.createDialog.open}
          mode="create"
          title="Creer une date"
          description="Renseigne les informations principales de la date."
          initialValue={
            mention.createDialog.initialTitle
              ? { dateType: "due", label: mention.createDialog.initialTitle }
              : { dateType: "due" }
          }
          onOpenChange={(open) => {
            if (!open) {
              mention.createDialog.onCancel();
            }
          }}
          onSubmit={async (value) => {
            const response = await fetch("/api/obsiflow/resources/create", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                type: "date",
                title: buildDateResourceTitle(value),
                projectId,
                metadata: buildDateResourceMetadata(value),
              }),
            });
            const payload = await response.json().catch(() => null);
            if (!response.ok || !payload?.resource?.id) {
              throw new Error(payload?.error ?? "Impossible de creer la date.");
            }
            mention.createDialog.onSuccess(payload.resource.id);
            refreshResourceItems();
          }}
        />
      )}
      {mention.createDialog.type && mention.createDialog.type !== "date" && (
        <ResourceDialogBase
          open={mention.createDialog.open}
          mode="create"
          title={`Creer une ${mention.createDialog.type}`}
          description="Renseigne les informations principales de la resource."
          initialValues={{ title: mention.createDialog.initialTitle }}
          submitLabel="Creer"
          onOpenChange={(open) => {
            if (!open) {
              mention.createDialog.onCancel();
            }
          }}
          onSubmit={async (values) => {
            if (!values.title.trim()) {
              throw new Error("Le titre est obligatoire.");
            }
            const response = await fetch("/api/obsiflow/resources/create", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                type: mention.createDialog.type,
                title: values.title.trim(),
                projectId,
              }),
            });
            const payload = await response.json().catch(() => null);
            if (!response.ok || !payload?.resource?.id) {
              throw new Error(
                payload?.error ?? "Impossible de creer la resource."
              );
            }
            mention.createDialog.onSuccess(payload.resource.id);
            refreshResourceItems();
          }}
          renderBody={(values, setValues) => (
            <div className="grid gap-2">
              <Label>Titre</Label>
              <Input
                value={values.title}
                onChange={(event) =>
                  setValues({ ...values, title: event.target.value })
                }
                placeholder="Titre..."
              />
            </div>
          )}
        />
      )}
      {resourceDialog && resourceDialog.type === "date" && (
        <DateDialog
          open={Boolean(resourceDialog)}
          mode="edit"
          title="Modifier une date"
          description="Mets a jour les informations de la date."
          initialValue={buildDateDialogValueFromFrontmatter(
            resourceItems[resourceDialog.id]?.frontmatter
          )}
          error={
            resourceItems[resourceDialog.id] ? null : "Resource introuvable."
          }
          disabled={!resourceItems[resourceDialog.id]}
          onOpenChange={(open) => {
            if (!open) {
              setResourceDialog(null);
            }
          }}
          onSubmit={async (value) => {
            const response = await fetch("/api/obsiflow/resources/update", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                type: "date",
                id: resourceDialog.id,
                title: buildDateResourceTitle(value),
                projectId,
                metadata: buildDateResourceMetadata(value),
              }),
            });
            const payload = await response.json().catch(() => null);
            if (!response.ok || !payload?.resource?.id) {
              throw new Error(
                payload?.error ?? "Impossible de mettre a jour la date."
              );
            }
            refreshResourceItems();
          }}
        />
      )}
      {resourceDialog && resourceDialog.type !== "date" && (
        <ResourceDialogBase
          open={Boolean(resourceDialog)}
          mode="edit"
          title={`Modifier ${resourceDialog.type}`}
          description="Mets a jour les informations de la resource."
          initialValues={{
            title: resourceItems[resourceDialog.id]?.title ?? "",
          }}
          isSubmitDisabled={!resourceItems[resourceDialog.id]}
          error={
            resourceItems[resourceDialog.id] ? null : "Resource introuvable."
          }
          submitLabel="Sauvegarder"
          onOpenChange={(open) => {
            if (!open) {
              setResourceDialog(null);
            }
          }}
          onSubmit={async (values) => {
            if (!values.title.trim()) {
              throw new Error("Le titre est obligatoire.");
            }
            const response = await fetch("/api/obsiflow/resources/update", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                type: resourceDialog.type,
                id: resourceDialog.id,
                title: values.title.trim(),
                projectId,
              }),
            });
            const payload = await response.json().catch(() => null);
            if (!response.ok || !payload?.resource?.id) {
              throw new Error(
                payload?.error ?? "Impossible de mettre a jour la resource."
              );
            }
            refreshResourceItems();
            setResourceDialog(null);
          }}
          renderBody={(values, setValues) => (
            <div className="grid gap-2">
              <Label>Titre</Label>
              <Input
                value={values.title}
                onChange={(event) =>
                  setValues({ ...values, title: event.target.value })
                }
                placeholder="Titre..."
              />
            </div>
          )}
        />
      )}
    </Popover>
  );
}

function InlineDateTextarea({
  value,
  onChange,
  disabled: inputDisabled,
  placeholder,
  context,
  dateAnnotations,
  onDateTokenClick,
  projectId,
}: Omit<
  InlineDateRendererProps,
  "onKeyDown" | "onFocus" | "registerInputRef"
>) {
  const [isEditing, setIsEditing] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [resourceDialog, setResourceDialog] = useState<{
    mode: "edit";
    type: ResourceType;
    id: string;
  } | null>(null);
  const mention = useResourceMention({
    value,
    onChange,
    inputRef: textareaRef as React.RefObject<
      HTMLInputElement | HTMLTextAreaElement
    >,
    disabled: inputDisabled,
    projectId,
  });
  const resourceTokens = useMemo(() => parseResourceTokens(value), [value]);
  const { itemsById: resourceItems, refresh: refreshResourceItems } =
    useResourceTokenMetadata(resourceTokens, projectId);
  return (
    <Popover {...mention.popoverProps}>
      <PopoverAnchor asChild>
        <div className="relative">
          {!isEditing && (
            <div
              className="pointer-events-auto absolute inset-0 whitespace-pre-wrap wrap-break-word px-3 py-2 text-sm"
              onClick={(event) => {
                const targetNode = event.target as HTMLElement | null;
                if (targetNode?.closest("button")) {
                  return;
                }
                setIsEditing(true);
                textareaRef.current?.focus();
              }}
            >
              {renderDateTokens(
                value,
                context,
                dateAnnotations,
                onDateTokenClick,
                {
                  resourceItems,
                  onResourceClick: (token) => {
                    setResourceDialog({
                      mode: "edit",
                      type: token.type,
                      id: token.id,
                    });
                  },
                  onResourceDoubleClick: (token) => {
                    setIsEditing(true);
                    requestAnimationFrame(() => {
                      if (!textareaRef.current) return;
                      textareaRef.current.focus();
                      textareaRef.current.setSelectionRange(
                        token.start,
                        token.end
                      );
                    });
                  },
                }
              )}
            </div>
          )}
          <textarea
            ref={textareaRef}
            className={`min-h-[140px] w-full rounded border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary ${
              !isEditing ? "text-transparent caret-foreground" : ""
            }`}
            placeholder={placeholder}
            value={value}
            onChange={mention.onChange}
            onFocus={() => setIsEditing(true)}
            onBlur={() => setIsEditing(false)}
            onClick={mention.onClick}
            onKeyDown={(event) => {
              if (
                (event.key === "Backspace" || event.key === "Delete") &&
                event.currentTarget.selectionStart ===
                  event.currentTarget.selectionEnd
              ) {
                const caret = event.currentTarget.selectionStart ?? 0;
                const removal = removeResourceTokenAtCaret(
                  value,
                  caret,
                  event.key === "Backspace" ? "backspace" : "delete"
                );
                if (removal.removed) {
                  event.preventDefault();
                  onChange(removal.nextText);
                  requestAnimationFrame(() => {
                    if (!textareaRef.current) return;
                    textareaRef.current.setSelectionRange(
                      removal.nextCaret,
                      removal.nextCaret
                    );
                  });
                  return;
                }
              }
              mention.onKeyDown(event);
            }}
            disabled={inputDisabled}
          />
        </div>
      </PopoverAnchor>
      <PopoverContent
        className="p-0 w-[280px]"
        align="start"
        sideOffset={8}
        data-obsiflow-editing="true"
      >
        <ResourceMentionMenu
          mode={mention.mode}
          filteredTypes={mention.filteredTypes}
          activeEntry={mention.activeEntry}
          resources={mention.resources}
          isLoading={mention.isLoading}
          commandValue={mention.commandValue}
          onCommandValueChange={mention.setCommandValue}
          onSelectType={mention.onSelectType}
          onSelectResource={mention.onSelectResource}
          onCreateResource={mention.onCreateResource}
          resourceSearch={mention.resourceSearch}
          onResourceSearchChange={mention.setResourceSearch}
        />
      </PopoverContent>
      {mention.createDialog.type === "date" && (
        <DateDialog
          open={mention.createDialog.open}
          mode="create"
          title="Creer une date"
          description="Renseigne les informations principales de la date."
          initialValue={
            mention.createDialog.initialTitle
              ? { dateType: "due", label: mention.createDialog.initialTitle }
              : { dateType: "due" }
          }
          onOpenChange={(open) => {
            if (!open) {
              mention.createDialog.onCancel();
            }
          }}
          onSubmit={async (value) => {
            const response = await fetch("/api/obsiflow/resources/create", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                type: "date",
                title: buildDateResourceTitle(value),
                projectId,
                metadata: buildDateResourceMetadata(value),
              }),
            });
            const payload = await response.json().catch(() => null);
            if (!response.ok || !payload?.resource?.id) {
              throw new Error(payload?.error ?? "Impossible de creer la date.");
            }
            mention.createDialog.onSuccess(payload.resource.id);
            refreshResourceItems();
          }}
        />
      )}
      {mention.createDialog.type && mention.createDialog.type !== "date" && (
        <ResourceDialogBase
          open={mention.createDialog.open}
          mode="create"
          title={`Creer une ${mention.createDialog.type}`}
          description="Renseigne les informations principales de la resource."
          initialValues={{ title: mention.createDialog.initialTitle }}
          submitLabel="Creer"
          onOpenChange={(open) => {
            if (!open) {
              mention.createDialog.onCancel();
            }
          }}
          onSubmit={async (values) => {
            if (!values.title.trim()) {
              throw new Error("Le titre est obligatoire.");
            }
            const response = await fetch("/api/obsiflow/resources/create", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                type: mention.createDialog.type,
                title: values.title.trim(),
                projectId,
              }),
            });
            const payload = await response.json().catch(() => null);
            if (!response.ok || !payload?.resource?.id) {
              throw new Error(
                payload?.error ?? "Impossible de creer la resource."
              );
            }
            mention.createDialog.onSuccess(payload.resource.id);
            refreshResourceItems();
          }}
          renderBody={(values, setValues) => (
            <div className="grid gap-2">
              <Label>Titre</Label>
              <Input
                value={values.title}
                onChange={(event) =>
                  setValues({ ...values, title: event.target.value })
                }
                placeholder="Titre..."
              />
            </div>
          )}
        />
      )}
      {resourceDialog && resourceDialog.type === "date" && (
        <DateDialog
          open={Boolean(resourceDialog)}
          mode="edit"
          title="Modifier une date"
          description="Mets a jour les informations de la date."
          initialValue={buildDateDialogValueFromFrontmatter(
            resourceItems[resourceDialog.id]?.frontmatter
          )}
          error={
            resourceItems[resourceDialog.id] ? null : "Resource introuvable."
          }
          disabled={!resourceItems[resourceDialog.id]}
          onOpenChange={(open) => {
            if (!open) {
              setResourceDialog(null);
            }
          }}
          onSubmit={async (value) => {
            const response = await fetch("/api/obsiflow/resources/update", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                type: "date",
                id: resourceDialog.id,
                title: buildDateResourceTitle(value),
                projectId,
                metadata: buildDateResourceMetadata(value),
              }),
            });
            const payload = await response.json().catch(() => null);
            if (!response.ok || !payload?.resource?.id) {
              throw new Error(
                payload?.error ?? "Impossible de mettre a jour la date."
              );
            }
            refreshResourceItems();
          }}
        />
      )}
      {resourceDialog && resourceDialog.type !== "date" && (
        <ResourceDialogBase
          open={Boolean(resourceDialog)}
          mode="edit"
          title={`Modifier ${resourceDialog.type}`}
          description="Mets a jour les informations de la resource."
          initialValues={{
            title: resourceItems[resourceDialog.id]?.title ?? "",
          }}
          isSubmitDisabled={!resourceItems[resourceDialog.id]}
          error={
            resourceItems[resourceDialog.id] ? null : "Resource introuvable."
          }
          submitLabel="Sauvegarder"
          onOpenChange={(open) => {
            if (!open) {
              setResourceDialog(null);
            }
          }}
          onSubmit={async (values) => {
            if (!values.title.trim()) {
              throw new Error("Le titre est obligatoire.");
            }
            const response = await fetch("/api/obsiflow/resources/update", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                type: resourceDialog.type,
                id: resourceDialog.id,
                title: values.title.trim(),
                projectId,
              }),
            });
            const payload = await response.json().catch(() => null);
            if (!response.ok || !payload?.resource?.id) {
              throw new Error(
                payload?.error ?? "Impossible de mettre a jour la resource."
              );
            }
            refreshResourceItems();
            setResourceDialog(null);
          }}
          renderBody={(values, setValues) => (
            <div className="grid gap-2">
              <Label>Titre</Label>
              <Input
                value={values.title}
                onChange={(event) =>
                  setValues({ ...values, title: event.target.value })
                }
                placeholder="Titre..."
              />
            </div>
          )}
        />
      )}
    </Popover>
  );
}

type ContextFileAnalyzeResponse = {
  ok?: boolean;
  created?: boolean;
  updated?: boolean;
  stats?: ContextFileAnalysisStats;
  symbols?: {
    functions: ContextFileSymbolEntry[];
    constants: ContextFileSymbolEntry[];
  };
  error?: string;
};

type ContextFileDocEntry = {
  status: "idle" | "copied" | "error";
  message?: string;
};

type SelectedSymbolEntry = {
  contextFileId: string;
  kind: "function" | "constant";
  name: string;
  path: string;
  documented?: boolean;
};

type CommentBlockLocation = "comments" | "functions" | "constants" | "none";

type SymbolChecklistItem = {
  id: string;
  label: string;
  checked: boolean;
};

type SymbolSaveOptions = {
  autoSave: boolean;
  debounceMs: number;
};

const DEFAULT_SYMBOL_SAVE_OPTIONS: SymbolSaveOptions = {
  autoSave: false,
  debounceMs: 700,
};

type ContextFileSymbolsResponse = {
  ok?: boolean;
  symbols?: {
    functions: { name: string }[];
    constants: { name: string }[];
  };
  error?: string;
};

type ContextFileCommentResponse = {
  ok?: boolean;
  exists?: boolean;
  content?: string;
  location?: CommentBlockLocation;
  error?: string;
};

type ContextFileMetaEntry = {
  order: string[];
  loaded: boolean;
};

type ContextFileMetaResponse = {
  ok?: boolean;
  meta?: {
    order: string[];
  };
  error?: string;
};

const CHECKLIST_LINE_PATTERN = /^[-*]\s+\[[ xX]\]\s+/;

function generateChecklistId() {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function normalizeCommentContent(value: string) {
  return value.replace(/\r\n/g, "\n");
}

function parseChecklistContent(value: string): SymbolChecklistItem[] {
  return normalizeCommentContent(value)
    .split("\n")
    .map((line) => {
      const match = line.trim().match(/^[-*]\s+\[([ xX])\]\s+(.*)$/);
      if (!match) {
        return null;
      }
      return {
        id: generateChecklistId(),
        checked: match[1].toLowerCase() === "x",
        label: match[2]?.trim() ?? "",
      };
    })
    .filter(Boolean) as SymbolChecklistItem[];
}

function serializeChecklistItems(items: SymbolChecklistItem[]) {
  if (!items.length) {
    return "";
  }
  return items
    .map((item) =>
      `- [${item.checked ? "x" : " "}] ${item.label ?? ""}`.trimEnd()
    )
    .join("\n");
}

type ParsedCommentContent = {
  checklistItems: SymbolChecklistItem[];
  notes: string;
  hasChecklist: boolean;
  hasNotes: boolean;
};

type SerializeCommentContentInput = {
  checklistItems: SymbolChecklistItem[];
  notes: string;
  checklistEnabled: boolean;
  notesEnabled: boolean;
};

function parseCommentContent(content: string): ParsedCommentContent {
  const normalized = normalizeCommentContent(content);
  if (!normalized) {
    return {
      checklistItems: [],
      notes: "",
      hasChecklist: false,
      hasNotes: false,
    };
  }
  const checklistLines: string[] = [];
  const noteLines: string[] = [];
  normalized.split("\n").forEach((line) => {
    if (CHECKLIST_LINE_PATTERN.test(line.trim())) {
      checklistLines.push(line);
    } else {
      noteLines.push(line);
    }
  });
  const checklistText = checklistLines.join("\n");
  const notesRaw = noteLines.join("\n");
  const checklistItems = checklistText
    ? parseChecklistContent(checklistText)
    : [];
  const notes = notesRaw.trimEnd();
  const hasChecklist = checklistItems.length > 0;
  const hasNotes = notes.trim().length > 0;
  return {
    checklistItems,
    notes,
    hasChecklist,
    hasNotes,
  };
}

function serializeCommentContent({
  checklistItems,
  notes,
  checklistEnabled,
  notesEnabled,
}: SerializeCommentContentInput) {
  const sections: string[] = [];
  if (checklistEnabled) {
    const serializedChecklist =
      serializeChecklistItems(checklistItems).trimEnd();
    if (serializedChecklist) {
      sections.push(serializedChecklist);
    }
  }
  if (notesEnabled) {
    const normalizedNotes = normalizeCommentContent(notes).trimEnd();
    if (normalizedNotes) {
      sections.push(normalizedNotes);
    }
  }
  return sections.join("\n\n").trimEnd();
}

function sortByYamlOrder<T extends { name: string }>(
  items: T[],
  order: string[]
) {
  if (!order.length) {
    return items.slice();
  }
  const seen = new Set<string>();
  const pinned = order
    .map((name) => items.find((item) => item.name === name))
    .filter((item): item is T => Boolean(item))
    .map((item) => {
      seen.add(item.name);
      return item;
    });
  const rest = items.filter((item) => !seen.has(item.name));
  return [...pinned, ...rest];
}

function getSymbolKey(contextFileId: string, symbolName: string) {
  return `${contextFileId}::${symbolName}`;
}

type ChecklistHandlers = {
  onAddRootItem: (moduleId: string) => string | null;
  onInsertAfter: (moduleId: string, targetItemId: string) => string | null;
  onInsertChild: (moduleId: string, targetItemId: string) => string | null;
  onToggleItem: (moduleId: string, itemId: string) => void;
  onRemoveItem: (moduleId: string, itemId: string) => void;
  onLabelChange: (moduleId: string, itemId: string, label: string) => void;
  onIndentItem: (moduleId: string, itemId: string) => boolean;
  onOutdentItem: (moduleId: string, itemId: string) => boolean;
};

type FileContextHandlers = {
  onFileChange: (
    moduleId: string,
    fileId: string,
    update: {
      path?: string;
      label?: string;
    }
  ) => void;
  onAddFile: (
    moduleId: string,
    entry: {
      path: string;
      label: string;
    }
  ) => void;
  onRemoveFile: (moduleId: string, fileId: string) => void;
};

type ModulesPanelProps = {
  modules: Module[];
  projectId: string;
  cardId: string;
  selectedModuleId: string | null;
  isInsideMode: boolean;
  structureState: ModulesStructureControllerState;
  structureSelectionId: string | null;
  onRequestEmptyCleanup: (moduleId: string | null) => void;
  onKeepModuleAlive: (moduleId: string | null) => void;
  onModuleInteractionChange: (moduleId: string, isActive: boolean) => void;
  commandScopeId: string;
  disabled: boolean;
  registerModuleRef: (moduleId: string, node: HTMLDivElement | null) => void;
  focusModuleContainer: (moduleId: string | null) => void;
  focusFirstInteractiveElement: (moduleId: string | null) => boolean;
  onModuleClick: (moduleId: string) => void;
  onModuleFocus: (moduleId: string) => void;
  onModuleDragStart: (moduleId: string) => void;
  onModuleDragOver: (
    event: DragEvent<HTMLDivElement>,
    moduleId: string
  ) => void;
  onModuleDrop: (moduleId: string) => void;
  onModuleDragEnd: () => void;
  onMoveModule: (moduleId: string, direction: -1 | 1) => void;
  onRemoveModule: (moduleId: string) => void;
  onTextareaChange: (moduleId: string, value: string) => void;
  checklistHandlers: ChecklistHandlers;
  fileContextHandlers: FileContextHandlers;
  onModuleSectionChange: (moduleId: string, section: string) => void;
  dateAnnotations: Record<string, DateAnnotation>;
  onDateTokenClick: (payload: DateTokenClickPayload) => void;
  onChecklistItemFocus?: (moduleId: string, itemId: string) => void;
  checklistFocusRequest?: {
    moduleId: string;
    itemId: string;
    nonce: number;
  } | null;
  onChecklistFocusRequestHandled?: () => void;
  activeChecklistItem?: {
    moduleId: string;
    itemId: string;
  } | null;
};

export function ModulesPanel({
  modules,
  projectId,
  cardId,
  selectedModuleId,
  isInsideMode,
  structureState,
  structureSelectionId,
  onRequestEmptyCleanup,
  onKeepModuleAlive,
  onModuleInteractionChange,
  commandScopeId,
  disabled,
  registerModuleRef,
  focusModuleContainer,
  focusFirstInteractiveElement,
  onModuleClick,
  onModuleFocus,
  onModuleDragStart,
  onModuleDragOver,
  onModuleDrop,
  onModuleDragEnd,
  onMoveModule,
  onRemoveModule,
  onTextareaChange,
  checklistHandlers,
  fileContextHandlers,
  onModuleSectionChange,
  dateAnnotations,
  onDateTokenClick,
  onChecklistItemFocus,
  checklistFocusRequest,
  onChecklistFocusRequestHandled,
  activeChecklistItem,
}: ModulesPanelProps) {
  const [collapsedItems, setCollapsedItems] = useState<Record<string, boolean>>(
    {}
  );
  const [draftPaths, setDraftPaths] = useState<Record<string, string>>({});
  const [newContextFileDrafts, setNewContextFileDrafts] = useState<
    Record<string, ContextFileDraft>
  >({});
  const [contextFileAnalysisState, setContextFileAnalysisState] = useState<
    Record<string, ContextFileAnalysisEntry>
  >({});
  const [contextFileDocState, setContextFileDocState] = useState<
    Record<string, ContextFileDocEntry>
  >({});
  const [contextFileMetaState, setContextFileMetaState] = useState<
    Record<string, ContextFileMetaEntry>
  >({});
  const [selectedSymbol, setSelectedSymbol] =
    useState<SelectedSymbolEntry | null>(null);
  const [symbolDialogOpen, setSymbolDialogOpen] = useState(false);
  const [symbolDialogLoading, setSymbolDialogLoading] = useState(false);
  const [symbolDialogError, setSymbolDialogError] = useState<string | null>(
    null
  );
  const [symbolDialogOriginalContent, setSymbolDialogOriginalContent] =
    useState("");
  const [symbolDialogChecklistItems, setSymbolDialogChecklistItems] = useState<
    SymbolChecklistItem[]
  >([]);
  const [symbolDialogNewItemLabel, setSymbolDialogNewItemLabel] = useState("");
  const [symbolDialogDocumented, setSymbolDialogDocumented] = useState(false);
  const [symbolDialogContentLocation, setSymbolDialogContentLocation] =
    useState<CommentBlockLocation>("none");
  const [symbolDialogSaving, setSymbolDialogSaving] = useState(false);
  const [symbolDialogDeleting, setSymbolDialogDeleting] = useState(false);
  const [symbolDialogOpening, setSymbolDialogOpening] = useState(false);
  const [symbolDialogNotes, setSymbolDialogNotes] = useState("");
  const [symbolChecklistEnabled, setSymbolChecklistEnabled] = useState(false);
  const [symbolNotesEnabled, setSymbolNotesEnabled] = useState(false);
  const [symbolSaveOptions, setSymbolSaveOptions] = useState<
    Record<string, SymbolSaveOptions>
  >({});
  const [isDirty, setIsDirty] = useState(false);
  const itemInputRefs = useRef<Map<string, HTMLInputElement>>(new Map());
  const pendingFocusRef = useRef<string | null>(null);
  const autoSaveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const moduleOrderMap = useMemo(() => {
    const map = new Map<string, number>();
    flattenModules(modules).forEach((entry, index) => {
      map.set(entry.id, index);
    });
    return map;
  }, [modules]);
  const symbolDialogCurrentContent = serializeCommentContent({
    checklistItems: symbolDialogChecklistItems,
    notes: symbolDialogNotes,
    checklistEnabled: symbolChecklistEnabled,
    notesEnabled: symbolNotesEnabled,
  });
  const symbolDialogDirty =
    symbolDialogCurrentContent !==
    normalizeCommentContent(symbolDialogOriginalContent);
  const currentSymbolSaveOptions = selectedSymbol
    ? symbolSaveOptions[
        getSymbolKey(selectedSymbol.contextFileId, selectedSymbol.name)
      ] ?? DEFAULT_SYMBOL_SAVE_OPTIONS
    : DEFAULT_SYMBOL_SAVE_OPTIONS;
  const clearAutoSaveTimeout = useCallback(() => {
    if (autoSaveTimeoutRef.current) {
      clearTimeout(autoSaveTimeoutRef.current);
      autoSaveTimeoutRef.current = null;
    }
  }, []);
  useEffect(() => {
    return () => {
      clearAutoSaveTimeout();
    };
  }, [clearAutoSaveTimeout]);
  useEffect(() => {
    if (!symbolDialogDirty) {
      setIsDirty(false);
      clearAutoSaveTimeout();
    }
  }, [clearAutoSaveTimeout, symbolDialogDirty]);
  useEffect(() => {
    if (!selectedSymbol) {
      setIsDirty(false);
      clearAutoSaveTimeout();
      return;
    }
    const key = getSymbolKey(selectedSymbol.contextFileId, selectedSymbol.name);
    setSymbolSaveOptions((previous) => {
      if (previous[key]) {
        return previous;
      }
      return {
        ...previous,
        [key]: { ...DEFAULT_SYMBOL_SAVE_OPTIONS },
      };
    });
  }, [clearAutoSaveTimeout, selectedSymbol]);

  const registerItemInput = (itemId: string, node: HTMLInputElement | null) => {
    if (node) {
      itemInputRefs.current.set(itemId, node);
    } else {
      itemInputRefs.current.delete(itemId);
    }
  };

  useEffect(() => {
    if (!pendingFocusRef.current) return;
    const target = itemInputRefs.current.get(pendingFocusRef.current);
    if (target) {
      target.focus();
      target.select();
      pendingFocusRef.current = null;
    }
  }, [modules]);

  useEffect(() => {
    if (!checklistFocusRequest) return;
    let raf: number | null = null;
    const targetModule = modules.find(
      (candidate): candidate is ChecklistModule =>
        candidate.id === checklistFocusRequest.moduleId &&
        candidate.kind === "checklist"
    );
    if (targetModule) {
      const path = findChecklistPath(
        targetModule.config.items,
        checklistFocusRequest.itemId
      );
      if (path) {
        const ancestorIds = collectAncestorIds(targetModule.config.items, path);
        if (ancestorIds.length > 0) {
          raf = requestAnimationFrame(() => {
            setCollapsedItems((prev) => {
              let next = prev;
              ancestorIds.forEach((ancestorId) => {
                if (prev[ancestorId]) {
                  if (next === prev) {
                    next = { ...prev };
                  }
                  next[ancestorId] = false;
                }
              });
              return next;
            });
          });
        }
        pendingFocusRef.current = checklistFocusRequest.itemId;
      }
    }
    onChecklistFocusRequestHandled?.();
    return () => {
      if (raf !== null) {
        cancelAnimationFrame(raf);
      }
    };
  }, [checklistFocusRequest, modules, onChecklistFocusRequestHandled]);

  useEffect(() => {
    const validFileIds = new Set<string>();
    modules.forEach((moduleEntry) => {
      if (moduleEntry.kind !== "fileContext") {
        return;
      }
      moduleEntry.config.files.forEach((file) => {
        validFileIds.add(file.id);
      });
    });
    setDraftPaths((previous) => {
      let mutated = false;
      const next: Record<string, string> = {};
      Object.entries(previous).forEach(([fileId, value]) => {
        if (validFileIds.has(fileId)) {
          next[fileId] = value;
        } else {
          mutated = true;
        }
      });
      return mutated ? next : previous;
    });
  }, [modules]);

  useEffect(() => {
    const validModuleIds = new Set(
      modules
        .filter((moduleEntry) => moduleEntry.kind === "fileContext")
        .map((module) => module.id)
    );
    setNewContextFileDrafts((previous) => {
      let mutated = false;
      const next: typeof previous = {};
      Object.entries(previous).forEach(([moduleId, draft]) => {
        if (validModuleIds.has(moduleId)) {
          next[moduleId] = draft;
        } else {
          mutated = true;
        }
      });
      return mutated ? next : previous;
    });
  }, [modules]);

  useEffect(() => {
    const validContextIds = new Set<string>();
    modules.forEach((moduleEntry) => {
      if (moduleEntry.kind !== "fileContext") {
        return;
      }
      moduleEntry.config.files.forEach((file) => {
        validContextIds.add(file.contextFileId);
      });
    });
    setContextFileAnalysisState((previous) => {
      let mutated = false;
      const next: typeof previous = {};
      Object.entries(previous).forEach(([contextId, state]) => {
        if (validContextIds.has(contextId)) {
          next[contextId] = state;
        } else {
          mutated = true;
        }
      });
      return mutated ? next : previous;
    });
  }, [modules]);
  useEffect(() => {
    const validContextIds = new Set<string>();
    modules.forEach((moduleEntry) => {
      if (moduleEntry.kind !== "fileContext") {
        return;
      }
      moduleEntry.config.files.forEach((file) => {
        validContextIds.add(file.contextFileId);
      });
    });
    setContextFileDocState((previous) => {
      let mutated = false;
      const next: typeof previous = {};
      Object.entries(previous).forEach(([contextId, state]) => {
        if (validContextIds.has(contextId)) {
          next[contextId] = state;
        } else {
          mutated = true;
        }
      });
      return mutated ? next : previous;
    });
  }, [modules]);
  useEffect(() => {
    if (!projectId || !cardId) {
      return;
    }
    const pending = new Map<
      string,
      { needsSymbols: boolean; needsMeta: boolean }
    >();
    modules.forEach((moduleEntry) => {
      if (moduleEntry.kind !== "fileContext") {
        return;
      }
      moduleEntry.config.files.forEach((file) => {
        const normalizedPath = file.path.trim();
        if (!normalizedPath) {
          return;
        }
        const hasAnalysis = Boolean(
          contextFileAnalysisState[file.contextFileId]
        );
        const metaEntry = contextFileMetaState[file.contextFileId];
        const needsSymbols = !hasAnalysis;
        const needsMeta = !metaEntry?.loaded;
        if (!needsSymbols && !needsMeta) {
          return;
        }
        const existing = pending.get(file.contextFileId);
        if (existing) {
          pending.set(file.contextFileId, {
            needsSymbols: existing.needsSymbols || needsSymbols,
            needsMeta: existing.needsMeta || needsMeta,
          });
        } else {
          pending.set(file.contextFileId, { needsSymbols, needsMeta });
        }
      });
    });
    if (pending.size === 0) {
      return;
    }
    const abortController = new AbortController();
    pending.forEach(({ needsSymbols, needsMeta }, contextFileId) => {
      if (needsSymbols) {
        (async () => {
          try {
            const params = new URLSearchParams({
              projectId,
              cardId,
              contextFileId,
            });
            const [symbolsResponse, metaResponse] = await Promise.all([
              fetch(
                `/api/obsiflow/context-files/symbols?${params.toString()}`,
                {
                  signal: abortController.signal,
                }
              ),
              fetch(`/api/obsiflow/context-files/meta?${params.toString()}`, {
                signal: abortController.signal,
              }),
            ]);
            const payload: ContextFileSymbolsResponse = await symbolsResponse
              .json()
              .catch(() => ({}));
            if (!symbolsResponse.ok || !payload?.ok) {
              const message =
                payload?.error ?? "Impossible de charger les symboles.";
              throw new Error(message);
            }
            const normalizedSymbols = {
              functions: (payload.symbols?.functions ?? []).map((entry) => ({
                name: entry.name,
                documented: true,
              })),
              constants: (payload.symbols?.constants ?? []).map((entry) => ({
                name: entry.name,
                documented: true,
              })),
            };
            const metaPayload: ContextFileMetaResponse = await metaResponse
              .json()
              .catch(() => ({}));
            setContextFileAnalysisState((previous) => {
              if (previous[contextFileId]) {
                return previous;
              }
              return {
                ...previous,
                [contextFileId]: {
                  status: "success",
                  message: "Prêt",
                  symbols: normalizedSymbols,
                },
              };
            });
            if (metaPayload?.ok) {
              setContextFileMetaState((previous) => ({
                ...previous,
                [contextFileId]: {
                  order: metaPayload.meta?.order ?? [],
                  loaded: true,
                },
              }));
            } else {
              setContextFileMetaState((previous) => {
                if (previous[contextFileId]?.loaded) {
                  return previous;
                }
                return {
                  ...previous,
                  [contextFileId]: { order: [], loaded: true },
                };
              });
            }
          } catch (error) {
            if (abortController.signal.aborted) {
              return;
            }
            const message =
              error instanceof Error
                ? error.message
                : "Impossible de charger les symboles.";
            setContextFileAnalysisState((previous) => {
              if (previous[contextFileId]) {
                return previous;
              }
              return {
                ...previous,
                [contextFileId]: {
                  status: "error",
                  message,
                },
              };
            });
            setContextFileMetaState((previous) => {
              if (previous[contextFileId]?.loaded) {
                return previous;
              }
              return {
                ...previous,
                [contextFileId]: { order: [], loaded: true },
              };
            });
          }
        })();
        return;
      }
      if (needsMeta) {
        (async () => {
          try {
            const params = new URLSearchParams({
              projectId,
              cardId,
              contextFileId,
            });
            const metaResponse = await fetch(
              `/api/obsiflow/context-files/meta?${params.toString()}`,
              {
                signal: abortController.signal,
              }
            );
            const metaPayload: ContextFileMetaResponse = await metaResponse
              .json()
              .catch(() => ({}));
            if (!metaResponse.ok || !metaPayload?.ok) {
              const message =
                metaPayload?.error ?? "Impossible de charger les métadonnées.";
              throw new Error(message);
            }
            setContextFileMetaState((previous) => ({
              ...previous,
              [contextFileId]: {
                order: metaPayload.meta?.order ?? [],
                loaded: true,
              },
            }));
          } catch (error) {
            if (abortController.signal.aborted) {
              return;
            }
            setContextFileMetaState((previous) => {
              if (previous[contextFileId]?.loaded) {
                return previous;
              }
              return {
                ...previous,
                [contextFileId]: { order: [], loaded: true },
              };
            });
          }
        })();
      }
    });
    return () => abortController.abort();
  }, [
    cardId,
    contextFileAnalysisState,
    contextFileMetaState,
    modules,
    projectId,
  ]);
  const analyzeContextFile = useCallback(
    async (contextFileId: string, currentPath: string) => {
      setContextFileAnalysisState((previous) => {
        const existing = previous[contextFileId];
        return {
          ...previous,
          [contextFileId]: {
            status: "loading",
            symbols: existing?.symbols ?? { functions: [], constants: [] },
          },
        };
      });
      const normalizedPath = currentPath.trim();
      if (!normalizedPath) {
        setContextFileAnalysisState((previous) => ({
          ...previous,
          [contextFileId]: {
            status: "error",
            message: "Chemin du fichier manquant.",
          },
        }));
        return;
      }
      try {
        const response = await fetch("/api/obsiflow/context-files/analyze", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            projectId,
            cardId,
            contextFileId,
            path: normalizedPath,
          }),
        });
        const payload: ContextFileAnalyzeResponse = await response
          .json()
          .catch(() => ({}));
        if (!response.ok || !payload?.ok) {
          const message =
            payload?.error ?? "Impossible d'analyser le ContextFile.";
          throw new Error(message);
        }
        const stats = payload.stats;
        const messageParts: string[] = [];
        if (payload.created) {
          messageParts.push("Fichier créé");
        }
        if (stats) {
          if ((stats.functionsAdded ?? 0) > 0) {
            const count = stats.functionsAdded;
            messageParts.push(`+${count} fonction${count > 1 ? "s" : ""}`);
          }
          if ((stats.constantsAdded ?? 0) > 0) {
            const count = stats.constantsAdded;

            messageParts.push(`+${count} constante${count > 1 ? "s" : ""}`);
          }
        }
        if (
          !stats ||
          ((stats.functionsAdded ?? 0) === 0 &&
            (stats.constantsAdded ?? 0) === 0)
        ) {
          messageParts.push(payload.updated ? "Mise à jour" : "Déjà à jour");
        }
        const message =
          messageParts.filter(Boolean).join(" · ") || "Déjà à jour";
        setContextFileAnalysisState((previous) => ({
          ...previous,
          [contextFileId]: {
            status: "success",
            created: Boolean(payload.created),
            updated: Boolean(payload.updated),
            message,
            stats,
            symbols: payload.symbols ?? { functions: [], constants: [] },
          },
        }));
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "Impossible d'analyser le ContextFile.";
        setContextFileAnalysisState((previous) => ({
          ...previous,
          [contextFileId]: {
            status: "error",
            message,
          },
        }));
      }
    },
    [cardId, projectId]
  );
  const markSymbolDocumentation = useCallback(
    (contextFileId: string, symbolName: string, documented: boolean) => {
      setContextFileAnalysisState((previous) => {
        const current = previous[contextFileId];
        if (!current || !current.symbols) {
          return previous;
        }
        const updateEntries = (entries: ContextFileSymbolEntry[]) =>
          entries.map((entry) =>
            entry.name === symbolName ? { ...entry, documented } : entry
          );
        return {
          ...previous,
          [contextFileId]: {
            ...current,
            symbols: {
              functions: updateEntries(current.symbols.functions ?? []),
              constants: updateEntries(current.symbols.constants ?? []),
            },
          },
        };
      });
    },
    []
  );

  const requestItemFocus = (itemId: string | null) => {
    if (!itemId) return;
    pendingFocusRef.current = itemId;
  };

  const toggleCollapseState = (itemId: string) => {
    setCollapsedItems((prev) => ({
      ...prev,
      [itemId]: !prev[itemId],
    }));
  };

  const handleOpenDocReference = useCallback(async (contextFileId: string) => {
    const reference = `![[${contextFileId}.md]]`;
    setContextFileDocState((previous) => ({
      ...previous,
      [contextFileId]: { status: "copied", message: "Référence copiée" },
    }));
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(reference);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = reference;
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand("copy");
        document.body.removeChild(textarea);
      }
      setContextFileDocState((previous) => ({
        ...previous,
        [contextFileId]: { status: "copied", message: "Référence copiée" },
      }));
    } catch (error) {
      console.error("Unable to copy reference", error);
      setContextFileDocState((previous) => ({
        ...previous,
        [contextFileId]: {
          status: "error",
          message: "Impossible de copier la référence.",
        },
      }));
    }
  }, []);
  const deleteContextFileComment = useCallback(
    async (contextFileId: string, symbolName: string) => {
      const trimmedSymbol = symbolName.trim();
      if (!projectId || !cardId || !contextFileId || !trimmedSymbol) {
        return false;
      }
      try {
        const response = await fetch(
          "/api/obsiflow/context-files/comment/delete",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              projectId,
              cardId,
              contextFileId,
              symbolName: trimmedSymbol,
            }),
          }
        );
        const payload: { ok?: boolean; removed?: boolean; error?: string } =
          await response.json().catch(() => ({}));
        if (!response.ok || !payload?.ok) {
          const message =
            payload?.error ?? "Impossible de supprimer le commentaire.";
          throw new Error(message);
        }
        if (!payload.removed) {
          return false;
        }
        markSymbolDocumentation(contextFileId, trimmedSymbol, false);
        return true;
      } catch (error) {
        console.error(
          "[ContextFiles] unable to delete comment for symbol",
          error
        );
        return false;
      }
    },
    [cardId, markSymbolDocumentation, projectId]
  );
  const persistSymbolDialogContent = useCallback(async () => {
    if (!selectedSymbol || !projectId || !cardId) {
      return false;
    }
    const { contextFileId, name: symbolName } = selectedSymbol;
    const contentToPersist = symbolDialogCurrentContent;
    const trimmedContent = contentToPersist.trim();
    setSymbolDialogSaving(true);
    setSymbolDialogError(null);
    try {
      if (!trimmedContent) {
        const response = await fetch(
          "/api/obsiflow/context-files/comment/delete",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              projectId,
              cardId,
              contextFileId,
              symbolName,
            }),
          }
        );
        const payload: { ok?: boolean; removed?: boolean; error?: string } =
          await response.json().catch(() => ({}));
        if (!response.ok || !payload?.ok) {
          const message =
            payload?.error ?? "Impossible de supprimer le commentaire.";
          throw new Error(message);
        }
        setSymbolDialogOriginalContent("");
        setSymbolDialogDocumented(false);
        setSymbolDialogContentLocation("none");
        markSymbolDocumentation(contextFileId, symbolName, false);
        setSelectedSymbol((previous) => {
          if (
            !previous ||
            previous.contextFileId !== contextFileId ||
            previous.name !== symbolName
          ) {
            return previous;
          }
          return { ...previous, documented: false };
        });
      } else {
        const response = await fetch(
          "/api/obsiflow/context-files/comment/upsert",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              projectId,
              cardId,
              contextFileId,
              symbolName,
              content: contentToPersist,
            }),
          }
        );
        const payload: { ok?: boolean; error?: string } = await response
          .json()
          .catch(() => ({}));
        if (!response.ok || !payload?.ok) {
          const message =
            payload?.error ?? "Impossible d'enregistrer le commentaire.";
          throw new Error(message);
        }
        setSymbolDialogOriginalContent(contentToPersist);
        setSymbolDialogDocumented(true);
        setSymbolDialogContentLocation("comments");
        markSymbolDocumentation(contextFileId, symbolName, true);
        setSelectedSymbol((previous) => {
          if (
            !previous ||
            previous.contextFileId !== contextFileId ||
            previous.name !== symbolName
          ) {
            return previous;
          }
          return { ...previous, documented: true };
        });
      }
      setIsDirty(false);
      return true;
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Impossible d'enregistrer le commentaire.";
      setSymbolDialogError(message);
      return false;
    } finally {
      setSymbolDialogSaving(false);
    }
  }, [
    cardId,
    markSymbolDocumentation,
    projectId,
    selectedSymbol,
    symbolDialogCurrentContent,
  ]);
  const scheduleAutoSave = useCallback(
    (optionsOverride?: SymbolSaveOptions) => {
      if (!selectedSymbol) {
        return;
      }
      const options = optionsOverride ?? currentSymbolSaveOptions;
      if (!options.autoSave) {
        clearAutoSaveTimeout();
        return;
      }
      const delay = Math.max(0, options.debounceMs ?? 0);
      clearAutoSaveTimeout();
      if (delay <= 0) {
        void persistSymbolDialogContent();
        return;
      }
      autoSaveTimeoutRef.current = setTimeout(() => {
        autoSaveTimeoutRef.current = null;
        void persistSymbolDialogContent();
      }, delay);
    },
    [
      clearAutoSaveTimeout,
      currentSymbolSaveOptions,
      persistSymbolDialogContent,
      selectedSymbol,
    ]
  );
  const handleSymbolContentDirty = useCallback(() => {
    if (!selectedSymbol) {
      return;
    }
    setIsDirty(true);
    if (currentSymbolSaveOptions.autoSave) {
      scheduleAutoSave(currentSymbolSaveOptions);
    } else {
      clearAutoSaveTimeout();
    }
  }, [
    clearAutoSaveTimeout,
    currentSymbolSaveOptions,
    scheduleAutoSave,
    selectedSymbol,
  ]);
  const flushAutoSave = useCallback(async () => {
    clearAutoSaveTimeout();
    if (!selectedSymbol || !currentSymbolSaveOptions.autoSave || !isDirty) {
      return true;
    }
    const success = await persistSymbolDialogContent();
    return success;
  }, [
    clearAutoSaveTimeout,
    currentSymbolSaveOptions,
    isDirty,
    persistSymbolDialogContent,
    selectedSymbol,
  ]);
  const handleSymbolSaveOptionChange = useCallback(
    (update: Partial<SymbolSaveOptions>) => {
      if (!selectedSymbol) {
        return;
      }
      const key = getSymbolKey(
        selectedSymbol.contextFileId,
        selectedSymbol.name
      );
      const currentOptions =
        symbolSaveOptions[key] ?? DEFAULT_SYMBOL_SAVE_OPTIONS;
      const nextOptions: SymbolSaveOptions = {
        ...currentOptions,
        ...update,
      };
      setSymbolSaveOptions((previous) => ({
        ...previous,
        [key]: nextOptions,
      }));
      if (nextOptions.autoSave && isDirty) {
        scheduleAutoSave(nextOptions);
      }
      if (!nextOptions.autoSave) {
        clearAutoSaveTimeout();
      }
    },
    [
      clearAutoSaveTimeout,
      isDirty,
      scheduleAutoSave,
      selectedSymbol,
      symbolSaveOptions,
    ]
  );
  const handleSymbolSelect = useCallback(
    (selection: SelectedSymbolEntry) => {
      if (!projectId || !cardId) {
        return;
      }
      (async () => {
        const canProceed = await flushAutoSave();
        if (!canProceed) {
          return;
        }
        setSelectedSymbol(selection);
        setSymbolDialogOpen(true);
        setSymbolDialogLoading(true);
        setSymbolDialogError(null);
        setSymbolDialogOriginalContent("");
        setSymbolDialogChecklistItems([]);
        setSymbolDialogNotes("");
        setSymbolDialogNewItemLabel("");
        setSymbolChecklistEnabled(false);
        setSymbolNotesEnabled(false);
        setSymbolDialogDocumented(Boolean(selection.documented));
        setSymbolDialogContentLocation("none");
        try {
          const params = new URLSearchParams({
            projectId,
            cardId,
            contextFileId: selection.contextFileId,
            symbolName: selection.name,
          });
          const response = await fetch(
            `/api/obsiflow/context-files/comment?${params.toString()}`
          );
          const payload: ContextFileCommentResponse = await response
            .json()
            .catch(() => ({}));
          if (!response.ok || !payload?.ok) {
            const message =
              payload?.error ??
              "Impossible de charger le contenu du commentaire.";
            throw new Error(message);
          }
          const normalized = normalizeCommentContent(payload.content ?? "");
          const parsed = parseCommentContent(normalized);
          setSymbolDialogChecklistItems(parsed.checklistItems);
          setSymbolDialogNotes(parsed.notes);
          setSymbolChecklistEnabled(parsed.hasChecklist);
          setSymbolNotesEnabled(parsed.hasNotes);
          const canonical = serializeCommentContent({
            checklistItems: parsed.checklistItems,
            notes: parsed.notes,
            checklistEnabled: parsed.hasChecklist,
            notesEnabled: parsed.hasNotes,
          });
          setSymbolDialogOriginalContent(canonical);
          setSymbolDialogDocumented(Boolean(payload.exists));
          setSymbolDialogContentLocation(payload.location ?? "none");
          if (payload.exists) {
            markSymbolDocumentation(
              selection.contextFileId,
              selection.name,
              true
            );
          }
          setSelectedSymbol((previous) => {
            if (
              !previous ||
              previous.contextFileId !== selection.contextFileId ||
              previous.name !== selection.name
            ) {
              return previous;
            }
            return {
              ...previous,
              documented: Boolean(payload.exists),
            };
          });
          setIsDirty(false);
        } catch (error) {
          const message =
            error instanceof Error
              ? error.message
              : "Impossible de charger le commentaire.";
          setSymbolDialogError(message);
        } finally {
          setSymbolDialogLoading(false);
        }
      })();
    },
    [cardId, flushAutoSave, markSymbolDocumentation, projectId]
  );
  const closeSymbolDialog = useCallback(() => {
    setSymbolDialogOpen(false);
    setSelectedSymbol(null);
    setSymbolDialogLoading(false);
    setSymbolDialogError(null);
    setSymbolDialogNotes("");
    setSymbolDialogOriginalContent("");
    setSymbolDialogChecklistItems([]);
    setSymbolDialogNewItemLabel("");
    setSymbolDialogDocumented(false);
    setSymbolChecklistEnabled(false);
    setSymbolNotesEnabled(false);
    setSymbolDialogSaving(false);
    setSymbolDialogDeleting(false);
    setSymbolDialogOpening(false);
    setSymbolDialogContentLocation("none");
    clearAutoSaveTimeout();
    setIsDirty(false);
  }, [clearAutoSaveTimeout]);
  const handleSymbolDialogOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen) {
        (async () => {
          const canClose = await flushAutoSave();
          if (canClose) {
            closeSymbolDialog();
          } else {
            setSymbolDialogOpen(true);
          }
        })();
        return;
      }
      setSymbolDialogOpen(true);
    },
    [closeSymbolDialog, flushAutoSave]
  );
  const handleSymbolDialogDelete = useCallback(async () => {
    if (!selectedSymbol) {
      return;
    }
    setSymbolDialogDeleting(true);
    setSymbolDialogError(null);
    const success = await deleteContextFileComment(
      selectedSymbol.contextFileId,
      selectedSymbol.name
    );
    setSymbolDialogDeleting(false);
    if (success) {
      setSymbolDialogDocumented(false);
      setSymbolDialogOriginalContent("");
      setSymbolDialogChecklistItems([]);
      setSymbolDialogNotes("");
      setSymbolDialogNewItemLabel("");
      setSymbolChecklistEnabled(false);
      setSymbolNotesEnabled(false);
      setSymbolDialogContentLocation("none");
      clearAutoSaveTimeout();
      setIsDirty(false);
      setSelectedSymbol((previous) => {
        if (
          !previous ||
          !selectedSymbol ||
          previous.contextFileId !== selectedSymbol.contextFileId ||
          previous.name !== selectedSymbol.name
        ) {
          return previous;
        }
        return { ...previous, documented: false };
      });
    }
  }, [clearAutoSaveTimeout, deleteContextFileComment, selectedSymbol]);
  const handleSymbolDialogSave = useCallback(async () => {
    clearAutoSaveTimeout();
    await persistSymbolDialogContent();
  }, [clearAutoSaveTimeout, persistSymbolDialogContent]);
  const handleSymbolDialogOpenInObsidian = useCallback(async () => {
    if (!selectedSymbol || !projectId || !cardId) {
      return;
    }
    setSymbolDialogOpening(true);
    setSymbolDialogError(null);
    try {
      const response = await fetch(
        "/api/obsiflow/context-files/open-in-obsidian",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            projectId,
            cardId,
            contextFileId: selectedSymbol.contextFileId,
          }),
        }
      );
      const payload: { ok?: boolean; error?: string } = await response
        .json()
        .catch(() => ({}));
      if (!response.ok || !payload?.ok) {
        const message = payload?.error ?? "Impossible d'ouvrir le ContextFile.";
        throw new Error(message);
      }
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Impossible d'ouvrir le ContextFile.";
      setSymbolDialogError(message);
    } finally {
      setSymbolDialogOpening(false);
    }
  }, [cardId, projectId, selectedSymbol]);
  const handleSymbolChecklistToggle = useCallback(
    (itemId: string) => {
      setSymbolDialogChecklistItems((items) =>
        items.map((item) =>
          item.id === itemId ? { ...item, checked: !item.checked } : item
        )
      );
      handleSymbolContentDirty();
    },
    [handleSymbolContentDirty]
  );
  const handleSymbolChecklistLabelChange = useCallback(
    (itemId: string, label: string) => {
      setSymbolDialogChecklistItems((items) =>
        items.map((item) => (item.id === itemId ? { ...item, label } : item))
      );
      handleSymbolContentDirty();
    },
    [handleSymbolContentDirty]
  );
  const handleSymbolChecklistRemove = useCallback(
    (itemId: string) => {
      setSymbolDialogChecklistItems((items) =>
        items.filter((item) => item.id !== itemId)
      );
      handleSymbolContentDirty();
    },
    [handleSymbolContentDirty]
  );
  const handleSymbolChecklistAdd = useCallback(() => {
    const label = symbolDialogNewItemLabel.trim();
    if (!label) {
      return;
    }
    setSymbolDialogChecklistItems((items) => [
      ...items,
      { id: generateChecklistId(), label, checked: false },
    ]);
    setSymbolDialogNewItemLabel("");
    handleSymbolContentDirty();
  }, [handleSymbolContentDirty, symbolDialogNewItemLabel]);
  const handleSymbolNotesChange = useCallback(
    (value: string) => {
      setSymbolDialogNotes(value);
      handleSymbolContentDirty();
    },
    [handleSymbolContentDirty]
  );
  const handleModuleToggle = useCallback(
    (module: "checklist" | "notes", enabled: boolean) => {
      if (!selectedSymbol) {
        return;
      }
      if (module === "checklist") {
        setSymbolChecklistEnabled(enabled);
      } else {
        setSymbolNotesEnabled(enabled);
      }
      handleSymbolContentDirty();
    },
    [handleSymbolContentDirty, selectedSymbol]
  );
  const getVisibleChecklistIds = (checklistModule: ChecklistModule) => {
    const ids: string[] = [];
    const visit = (items: ChecklistItem[]) => {
      items.forEach((item) => {
        ids.push(item.id);
        if (item.children?.length && !collapsedItems[item.id]) {
          visit(item.children);
        }
      });
    };
    visit(checklistModule.config.items);
    return ids;
  };

  const moveFocusByOffset = (
    checklistModule: ChecklistModule,
    currentId: string,
    offset: number
  ) => {
    const visibleIds = getVisibleChecklistIds(checklistModule);
    const index = visibleIds.indexOf(currentId);
    if (index === -1) return;
    const targetId = visibleIds[index + offset];
    if (targetId) {
      requestItemFocus(targetId);
    }
  };

  const handleItemRemoval = (moduleEntry: ChecklistModule, itemId: string) => {
    const { previous, next } = findChecklistNeighborIds(
      moduleEntry.config.items,
      itemId
    );
    checklistHandlers.onRemoveItem(moduleEntry.id, itemId);
    requestItemFocus(previous ?? next ?? null);
  };

  const handleInputKeyDown = (
    event: KeyboardEvent<HTMLInputElement>,
    currentModule: ChecklistModule,
    item: ChecklistItem,
    isInsideActiveModule: boolean
  ) => {
    if (isInsideActiveModule || disabled) {
      return;
    }
    if (event.key === "Enter" && !event.shiftKey) {
      if (event.currentTarget.value.trim() === "") {
        return;
      }
      event.preventDefault();
      const newId = checklistHandlers.onInsertAfter(currentModule.id, item.id);
      if (newId) {
        requestItemFocus(newId);
      }
      return;
    }
    if (event.key === "Tab" && !event.shiftKey) {
      event.preventDefault();
      const moved = checklistHandlers.onIndentItem(currentModule.id, item.id);
      if (moved) {
        requestItemFocus(item.id);
      }
      return;
    }
    if (event.key === "Tab" && event.shiftKey) {
      event.preventDefault();
      const moved = checklistHandlers.onOutdentItem(currentModule.id, item.id);
      if (moved) {
        requestItemFocus(item.id);
      }
      return;
    }
    if (
      (event.key === "Backspace" || event.key === "Delete") &&
      event.currentTarget.value.trim() === ""
    ) {
      event.preventDefault();
      handleItemRemoval(currentModule, item.id);
    }
  };

  const handleAddRootItem = (moduleId: string) => {
    const newId = checklistHandlers.onAddRootItem(moduleId);
    if (newId) {
      requestItemFocus(newId);
    }
  };

  const handleAddChildItem = (moduleId: string, itemId: string) => {
    const newId = checklistHandlers.onInsertChild(moduleId, itemId);
    if (newId) {
      requestItemFocus(newId);
      setCollapsedItems((prev) => {
        if (!prev[itemId]) {
          return prev;
        }
        return {
          ...prev,
          [itemId]: false,
        };
      });
    }
  };

  const renderChecklistItems = (
    moduleEntry: ChecklistModule,
    isInsideActiveModule: boolean
  ) => {
    const { completed, total } = summarizeChecklist(moduleEntry.config.items);
    const hasItems = moduleEntry.config.items.length > 0;

    const summaryHasHierarchy = moduleEntry.config.items.some(
      (item) => item.children?.length
    );

    return (
      <div className="mt-3 space-y-3">
        <p className="text-xs text-muted-foreground">
          {total === 0
            ? "Aucune tâche pour le moment"
            : `${completed} / ${total} tâches complétées`}
          {summaryHasHierarchy && (
            <span
              className="ml-1 cursor-help text-[10px]"
              title="Les tâches avec sous-tâches sont complètes uniquement quand toutes leurs sous-tâches directes sont cochées. Cocher une tâche parent coche/décoche ses sous-tâches directes."
            >
              *
            </span>
          )}
        </p>

        {hasItems ? (
          <div className="space-y-1">
            {renderChecklistTree(
              moduleEntry,
              moduleEntry.config.items,
              0,
              isInsideActiveModule
            )}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">Checklist vide.</p>
        )}

        <button
          type="button"
          className="flex w-full items-center gap-2 rounded px-2 py-1 text-sm text-muted-foreground transition hover:text-foreground disabled:opacity-50"
          onClick={() => handleAddRootItem(moduleEntry.id)}
          disabled={disabled}
        >
          <span className="inline-flex h-5 w-5 items-center justify-center rounded border border-dashed border-muted-foreground/50 text-muted-foreground">
            <PlusIcon className="h-3 w-3" />
          </span>
          <span className="text-left italic">Nouvelle tâche…</span>
        </button>
      </div>
    );
  };

  const renderChecklistTree = (
    moduleEntry: ChecklistModule,
    items: ChecklistItem[],
    depth = 0,
    isInsideActiveModule = false
  ): JSX.Element[] => {
    const elements: JSX.Element[] = [];

    items.forEach((item) => {
      const hasChildren = Boolean(item.children?.length);
      const isCollapsed = hasChildren
        ? Boolean(collapsedItems[item.id])
        : false;

      const isActiveRow =
        isInsideActiveModule &&
        activeChecklistItem?.moduleId === moduleEntry.id &&
        activeChecklistItem?.itemId === item.id;

      elements.push(
        <div
          key={item.id}
          className={`group flex items-center gap-2 rounded px-2 py-1 text-sm ${
            isActiveRow ? "bg-muted/60" : ""
          }`}
          style={{ paddingLeft: depth * 16 }}
        >
          {hasChildren ? (
            <button
              type="button"
              className="inline-flex h-5 w-5 items-center justify-center rounded text-muted-foreground hover:text-foreground"
              onClick={() => toggleCollapseState(item.id)}
              aria-label={
                isCollapsed
                  ? "Déplier les sous-tâches"
                  : "Replier les sous-tâches"
              }
            >
              {isCollapsed ? (
                <ChevronRightIcon className="h-4 w-4" />
              ) : (
                <ChevronDownIcon className="h-4 w-4" />
              )}
            </button>
          ) : (
            <span className="inline-flex h-5 w-5 shrink-0" />
          )}
          <Checkbox
            checked={item.checked}
            onCheckedChange={() =>
              checklistHandlers.onToggleItem(moduleEntry.id, item.id)
            }
            onFocus={() => onChecklistItemFocus?.(moduleEntry.id, item.id)}
            disabled={disabled}
          />
          <InlineDateTextInput
            registerInputRef={(node) => registerItemInput(item.id, node)}
            value={item.label}
            placeholder="Tâche..."
            onChange={(nextValue) =>
              checklistHandlers.onLabelChange(
                moduleEntry.id,
                item.id,
                nextValue
              )
            }
            onKeyDown={(event) =>
              handleInputKeyDown(event, moduleEntry, item, isInsideActiveModule)
            }
            onFocus={() => onChecklistItemFocus?.(moduleEntry.id, item.id)}
            disabled={disabled}
            context={{
              field: "checklist",
              moduleId: moduleEntry.id,
              itemId: item.id,
            }}
            dateAnnotations={dateAnnotations}
            onDateTokenClick={onDateTokenClick}
            projectId={projectId}
          />
          <div className="flex items-center gap-1 opacity-0 transition group-hover:opacity-100">
            <button
              type="button"
              className="inline-flex h-6 w-6 items-center justify-center rounded-md border text-muted-foreground hover:text-foreground disabled:opacity-50"
              onClick={() => handleAddChildItem(moduleEntry.id, item.id)}
              disabled={disabled}
              aria-label="Ajouter une sous-tâche"
            >
              <PlusIcon className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              className="inline-flex h-6 w-6 items-center justify-center rounded-md border text-muted-foreground hover:text-destructive disabled:opacity-50"
              onClick={() => handleItemRemoval(moduleEntry, item.id)}
              disabled={disabled}
              aria-label="Supprimer la tâche"
            >
              <Trash2Icon className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      );

      if (hasChildren && !isCollapsed) {
        elements.push(
          ...renderChecklistTree(
            moduleEntry,
            item.children ?? [],
            depth + 1,
            isInsideActiveModule
          )
        );
      }
    });

    return elements;
  };

  const renderModuleTree = (items: Module[], depth = 0): JSX.Element[] => {
    return items.map((moduleEntry) => (
      <ModuleCard
        key={moduleEntry.id}
        moduleEntry={moduleEntry}
        projectId={projectId}
        depth={depth}
        order={moduleOrderMap.get(moduleEntry.id) ?? 0}
        scopeId={commandScopeId}
        disabled={disabled}
        registerModuleRef={registerModuleRef}
        focusModuleContainer={focusModuleContainer}
        focusFirstInteractiveElement={focusFirstInteractiveElement}
        onModuleClick={onModuleClick}
        onModuleFocus={onModuleFocus}
        onModuleDragStart={onModuleDragStart}
        onModuleDragOver={onModuleDragOver}
        onModuleDrop={onModuleDrop}
        onModuleDragEnd={onModuleDragEnd}
        onMoveModule={onMoveModule}
        onRemoveModule={onRemoveModule}
        onTextareaChange={onTextareaChange}
        checklistHandlers={checklistHandlers}
        fileContextHandlers={fileContextHandlers}
        onModuleSectionChange={onModuleSectionChange}
        handleItemRemoval={handleItemRemoval}
        renderChecklistItems={renderChecklistItems}
        renderChildren={(children) => renderModuleTree(children, depth + 1)}
        activeChecklistItem={activeChecklistItem}
        requestItemFocus={requestItemFocus}
        moveFocusByOffset={moveFocusByOffset}
        draftPaths={draftPaths}
        setDraftPaths={setDraftPaths}
        newContextFileDrafts={newContextFileDrafts}
        setNewContextFileDrafts={setNewContextFileDrafts}
        contextFileAnalysisState={contextFileAnalysisState}
        contextFileMetaState={contextFileMetaState}
        onAnalyzeContextFile={analyzeContextFile}
        contextFileDocState={contextFileDocState}
        onOpenDocReference={handleOpenDocReference}
        onSymbolSelect={handleSymbolSelect}
        isStructureMode={structureState.isStructureMode}
        structureSelectionId={structureSelectionId}
        dateAnnotations={dateAnnotations}
        onDateTokenClick={onDateTokenClick}
        onRequestEmptyCleanup={onRequestEmptyCleanup}
        onKeepModuleAlive={onKeepModuleAlive}
        onModuleInteractionChange={onModuleInteractionChange}
      />
    ));
  };

  const canDeleteSymbol = Boolean(selectedSymbol && symbolDialogDocumented);
  const canAddChecklistItem =
    symbolChecklistEnabled && Boolean(symbolDialogNewItemLabel.trim());
  const canSaveSymbol =
    Boolean(selectedSymbol) &&
    !symbolDialogLoading &&
    symbolDialogDirty &&
    !symbolDialogSaving;
  const symbolDialogStatusText = symbolDialogDocumented
    ? "Commentaire trouvé"
    : "Sans commentaire";
  const symbolDialogLocationText =
    symbolDialogDocumented && symbolDialogContentLocation !== "none"
      ? symbolDialogContentLocation === "comments"
        ? "Section Comments"
        : symbolDialogContentLocation === "functions"
        ? "Legacy (functions)"
        : "Legacy (constants)"
      : "";
  const symbolAutoSaveCheckboxId = selectedSymbol
    ? `${selectedSymbol.contextFileId}-${selectedSymbol.name}-autosave`
    : "symbol-autosave";
  const symbolAutoSaveDebounceId = selectedSymbol
    ? `${selectedSymbol.contextFileId}-${selectedSymbol.name}-autosave-debounce`
    : "symbol-autosave-debounce";
  const symbolChecklistToggleId = selectedSymbol
    ? `${selectedSymbol.contextFileId}-${selectedSymbol.name}-module-checklist`
    : "symbol-module-checklist";
  const symbolNotesToggleId = selectedSymbol
    ? `${selectedSymbol.contextFileId}-${selectedSymbol.name}-module-notes`
    : "symbol-module-notes";

  return (
    <>
      <section className="flex-1 space-y-4" data-command-scope={commandScopeId}>
        <div>
          <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Modules
          </h3>
          <div
            className="mt-2 space-y-3 outline-none"
            role="listbox"
            aria-activedescendant={
              selectedModuleId ? `card-module-${selectedModuleId}` : undefined
            }
            data-mode={isInsideMode ? "inside-module" : "modules-list"}
          >
            {modules.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Aucun module pour l’instant. Utilise les actions à droite pour
                en ajouter.
              </p>
            ) : (
              renderModuleTree(modules)
            )}
          </div>
        </div>
      </section>

      <Dialog
        open={symbolDialogOpen && Boolean(selectedSymbol)}
        onOpenChange={handleSymbolDialogOpenChange}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-mono text-base">
              {selectedSymbol?.name ?? "Symbole"}
            </DialogTitle>
            <DialogDescription>
              {selectedSymbol
                ? "Consulte ou gère les informations de ce symbole."
                : "Sélectionne un symbole pour afficher les détails."}
            </DialogDescription>
          </DialogHeader>
          {selectedSymbol ? (
            <div className="space-y-4 text-sm">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Type</span>
                  <span className="font-medium">
                    {selectedSymbol.kind === "function"
                      ? "Fonction"
                      : "Constante"}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">ContextFile</span>
                  <span className="font-mono text-xs">
                    {selectedSymbol.contextFileId}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Statut</span>
                  <div className="flex flex-col items-end text-right">
                    <span className="font-medium">
                      {symbolDialogStatusText}
                    </span>
                    {symbolDialogLocationText && (
                      <span className="text-xs text-muted-foreground">
                        {symbolDialogLocationText}
                      </span>
                    )}
                  </div>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Chemin</p>
                  <p className="font-mono text-xs wrap-break-word">
                    {selectedSymbol.path || "Chemin non défini"}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleSymbolDialogOpenInObsidian}
                    disabled={symbolDialogOpening || symbolDialogLoading}
                  >
                    {symbolDialogOpening ? (
                      <Loader2Icon className="h-4 w-4 animate-spin" />
                    ) : (
                      <ExternalLinkIcon className="h-4 w-4" />
                    )}
                    Ouvrir dans Obsidian
                  </Button>
                </div>
              </div>
              {symbolDialogError && (
                <p className="text-sm text-destructive">{symbolDialogError}</p>
              )}
              {symbolDialogLoading ? (
                <p className="text-sm text-muted-foreground">
                  Chargement du contenu…
                </p>
              ) : (
                <>
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-muted-foreground uppercase">
                      Modules
                    </p>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between rounded border px-3 py-2">
                        <label
                          htmlFor={symbolChecklistToggleId}
                          className="text-sm font-medium"
                        >
                          Checklist
                        </label>
                        <Checkbox
                          id={symbolChecklistToggleId}
                          checked={symbolChecklistEnabled}
                          onCheckedChange={(checked) =>
                            handleModuleToggle("checklist", checked === true)
                          }
                        />
                      </div>
                      <div className="flex items-center justify-between rounded border px-3 py-2">
                        <label
                          htmlFor={symbolNotesToggleId}
                          className="text-sm font-medium"
                        >
                          Notes
                        </label>
                        <Checkbox
                          id={symbolNotesToggleId}
                          checked={symbolNotesEnabled}
                          onCheckedChange={(checked) =>
                            handleModuleToggle("notes", checked === true)
                          }
                        />
                      </div>
                    </div>
                  </div>
                  {symbolNotesEnabled && (
                    <div className="space-y-1.5">
                      <label
                        htmlFor={`${symbolNotesToggleId}-textarea`}
                        className="text-xs font-medium text-muted-foreground"
                      >
                        Notes
                      </label>
                      <p className="text-xs text-muted-foreground">
                        Rôle, décisions, pièges, contexte…
                      </p>
                      <textarea
                        id={`${symbolNotesToggleId}-textarea`}
                        className="min-h-[140px] w-full resize-none rounded border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                        value={symbolDialogNotes}
                        onChange={(event) =>
                          handleSymbolNotesChange(event.target.value)
                        }
                        placeholder="Ajoute des notes..."
                      />
                    </div>
                  )}
                  {symbolChecklistEnabled && (
                    <div className="space-y-3">
                      <p className="text-xs font-medium text-muted-foreground">
                        Points d’attention
                      </p>
                      <div className="space-y-1.5">
                        {symbolDialogChecklistItems.length === 0 && (
                          <p className="text-xs text-muted-foreground">
                            Aucune tâche. Ajoute une entrée pour commencer.
                          </p>
                        )}
                        {symbolDialogChecklistItems.map((item) => (
                          <div
                            key={item.id}
                            className="flex items-center gap-2 rounded border px-2 py-1"
                          >
                            <Checkbox
                              checked={item.checked}
                              onCheckedChange={() =>
                                handleSymbolChecklistToggle(item.id)
                              }
                            />
                            <input
                              type="text"
                              className="flex-1 rounded border px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-primary"
                              value={item.label}
                              onChange={(event) =>
                                handleSymbolChecklistLabelChange(
                                  item.id,
                                  event.target.value
                                )
                              }
                              placeholder="Libellé..."
                            />
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() =>
                                handleSymbolChecklistRemove(item.id)
                              }
                            >
                              <Trash2Icon className="h-4 w-4" />
                            </Button>
                          </div>
                        ))}
                      </div>
                      <div className="flex items-center gap-2">
                        <Input
                          value={symbolDialogNewItemLabel}
                          onChange={(event) =>
                            setSymbolDialogNewItemLabel(event.target.value)
                          }
                          onKeyDown={(event) => {
                            if (event.key === "Enter") {
                              event.preventDefault();
                              handleSymbolChecklistAdd();
                            }
                          }}
                          placeholder="Nouvelle tâche…"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          onClick={handleSymbolChecklistAdd}
                          disabled={!canAddChecklistItem}
                        >
                          Ajouter
                        </Button>
                      </div>
                    </div>
                  )}
                  {!symbolChecklistEnabled && !symbolNotesEnabled && (
                    <p className="text-xs italic text-muted-foreground">
                      Active un module pour commencer.
                    </p>
                  )}
                </>
              )}
              <Accordion type="single" collapsible className="text-sm">
                <AccordionItem value="symbol-options">
                  <AccordionTrigger className="py-2 text-sm font-medium hover:no-underline">
                    Options
                  </AccordionTrigger>
                  <AccordionContent className="rounded-md border bg-muted/30 p-3">
                    <p className="text-xs text-muted-foreground">
                      Options de sauvegarde du contexte uniquement.
                    </p>
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <label
                          htmlFor={symbolAutoSaveCheckboxId}
                          className="text-sm font-medium"
                        >
                          Auto-save
                        </label>
                        <Checkbox
                          id={symbolAutoSaveCheckboxId}
                          checked={currentSymbolSaveOptions.autoSave}
                          onCheckedChange={(checked) =>
                            handleSymbolSaveOptionChange({
                              autoSave: checked === true,
                            })
                          }
                        />
                      </div>
                      <div className="space-y-1">
                        <label
                          htmlFor={symbolAutoSaveDebounceId}
                          className="text-xs font-medium text-muted-foreground"
                        >
                          Debounce (ms)
                        </label>
                        <Input
                          id={symbolAutoSaveDebounceId}
                          type="number"
                          min={0}
                          max={5000}
                          step={50}
                          className="w-28"
                          value={currentSymbolSaveOptions.debounceMs}
                          onChange={(event) => {
                            const parsed = Number(event.target.value);
                            const safeValue = Number.isFinite(parsed)
                              ? Math.min(5000, Math.max(0, parsed))
                              : 0;
                            handleSymbolSaveOptionChange({
                              debounceMs: safeValue,
                            });
                          }}
                          disabled={!currentSymbolSaveOptions.autoSave}
                        />
                      </div>
                    </div>
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
              {!symbolDialogLoading && (
                <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:justify-between">
                  {currentSymbolSaveOptions.autoSave && (
                    <p className="text-xs text-muted-foreground">
                      {isDirty ? "Modification…" : "Enregistré"}
                    </p>
                  )}
                  <Button
                    type="button"
                    onClick={handleSymbolDialogSave}
                    disabled={!canSaveSymbol}
                  >
                    {symbolDialogSaving && (
                      <Loader2Icon className="mr-2 h-4 w-4 animate-spin" />
                    )}
                    EnregistrerEnregistrer
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Sélectionne un symbole pour afficher son contenu.
            </p>
          )}
          <DialogFooter className="flex flex-col gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="destructive"
              disabled={
                !selectedSymbol ||
                !canDeleteSymbol ||
                symbolDialogDeleting ||
                symbolDialogLoading
              }
              onClick={handleSymbolDialogDelete}
            >
              {symbolDialogDeleting && (
                <Loader2Icon className="mr-2 h-4 w-4 animate-spin" />
              )}
              Supprimer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function summarizeChecklist(items: ChecklistItem[]) {
  let total = 0;
  let completed = 0;

  items.forEach((item) => {
    total += 1;
    if (!item.children?.length) {
      if (item.checked) {
        completed += 1;
      }
    } else {
      const allChildrenChecked = item.children.every((child) => child.checked);
      if (allChildrenChecked) {
        completed += 1;
      }
    }
  });

  return { total, completed };
}

function collectAncestorIds(items: ChecklistItem[], path: number[]) {
  const ids: string[] = [];
  let currentItems = items;
  for (let i = 0; i < path.length - 1; i += 1) {
    const current = currentItems[path[i]];
    if (!current) break;
    ids.push(current.id);
    currentItems = current.children ?? [];
  }
  return ids;
}

type ModuleCardProps = {
  moduleEntry: Module;
  depth: number;
  order: number;
  scopeId: string;
  projectId: string;
  isStructureMode: boolean;
  structureSelectionId: string | null;
  dateAnnotations: Record<string, DateAnnotation>;
  onDateTokenClick: (payload: DateTokenClickPayload) => void;
  onRequestEmptyCleanup: (moduleId: string | null) => void;
  onKeepModuleAlive: (moduleId: string | null) => void;
  onModuleInteractionChange: (moduleId: string, isActive: boolean) => void;
  disabled: boolean;
  registerModuleRef: (moduleId: string, node: HTMLDivElement | null) => void;
  focusModuleContainer: (moduleId: string | null) => void;
  focusFirstInteractiveElement: (moduleId: string | null) => boolean;
  onModuleClick: (moduleId: string) => void;
  onModuleFocus: (moduleId: string) => void;
  onModuleDragStart: (moduleId: string) => void;
  onModuleDragOver: (
    event: DragEvent<HTMLDivElement>,
    moduleId: string
  ) => void;
  onModuleDrop: (moduleId: string) => void;
  onModuleDragEnd: () => void;
  onMoveModule: (moduleId: string, direction: -1 | 1) => void;
  onRemoveModule: (moduleId: string) => void;
  onTextareaChange: (moduleId: string, value: string) => void;
  checklistHandlers: ChecklistHandlers;
  fileContextHandlers: FileContextHandlers;
  onModuleSectionChange: (moduleId: string, section: string) => void;
  handleItemRemoval: (module: ChecklistModule, itemId: string) => void;
  renderChecklistItems: (
    moduleEntry: ChecklistModule,
    isInsideActiveModule: boolean
  ) => JSX.Element;
  renderChildren: (children: Module[]) => JSX.Element[];
  activeChecklistItem?: {
    moduleId: string;
    itemId: string;
  } | null;
  requestItemFocus: (itemId: string | null) => void;
  moveFocusByOffset: (
    module: ChecklistModule,
    currentId: string,
    offset: number
  ) => void;
  draftPaths: Record<string, string>;
  setDraftPaths: Dispatch<SetStateAction<Record<string, string>>>;
  newContextFileDrafts: Record<string, ContextFileDraft>;
  setNewContextFileDrafts: Dispatch<
    SetStateAction<Record<string, ContextFileDraft>>
  >;
  contextFileAnalysisState: Record<string, ContextFileAnalysisEntry>;
  contextFileMetaState: Record<string, ContextFileMetaEntry>;
  onAnalyzeContextFile: (contextFileId: string, currentPath: string) => void;
  contextFileDocState: Record<string, ContextFileDocEntry>;
  onOpenDocReference: (contextFileId: string) => void;
  onSymbolSelect?: (selection: SelectedSymbolEntry) => void;
};

function useChecklistInsideHandlers({
  moduleEntry,
  disabled,
  activeChecklistItem,
  checklistHandlers,
  moveFocusByOffset,
  handleItemRemoval,
  requestItemFocus,
}: {
  moduleEntry: Module;
  disabled: boolean;
  activeChecklistItem?: {
    moduleId: string;
    itemId: string;
  } | null;
  checklistHandlers: ChecklistHandlers;
  moveFocusByOffset: (
    module: ChecklistModule,
    currentId: string,
    offset: number
  ) => void;
  handleItemRemoval: (module: ChecklistModule, itemId: string) => void;
  requestItemFocus: (itemId: string | null) => void;
}): CommandFocusInsideHandlers | undefined {
  return useMemo(() => {
    if (moduleEntry.kind !== "checklist") {
      return undefined;
    }
    const checklistModule = moduleEntry as ChecklistModule;
    const isTargetModule = activeChecklistItem?.moduleId === moduleEntry.id;
    if (!isTargetModule) {
      return undefined;
    }
    const currentItemId = activeChecklistItem.itemId;
    return {
      "move-up": () => {
        moveFocusByOffset(checklistModule, currentItemId, -1);
        return true;
      },
      "move-down": () => {
        moveFocusByOffset(checklistModule, currentItemId, 1);
        return true;
      },
      toggle: () => {
        if (disabled) return false;
        checklistHandlers.onToggleItem(checklistModule.id, currentItemId);
        return true;
      },
      "insert-after": (event) => {
        if (disabled) return false;
        const target = event?.target;
        if (target instanceof HTMLInputElement && target.value.trim() === "") {
          return false;
        }
        const newId = checklistHandlers.onInsertAfter(
          checklistModule.id,
          currentItemId
        );
        if (newId) {
          requestItemFocus(newId);
        }
        return Boolean(newId);
      },
      indent: () => {
        if (disabled) return false;
        const moved = checklistHandlers.onIndentItem(
          checklistModule.id,
          currentItemId
        );
        if (moved) {
          requestItemFocus(currentItemId);
        }
        return moved;
      },
      outdent: () => {
        if (disabled) return false;
        const moved = checklistHandlers.onOutdentItem(
          checklistModule.id,
          currentItemId
        );
        if (moved) {
          requestItemFocus(currentItemId);
        }
        return moved;
      },
      remove: (event) => {
        const target = event?.target;
        if (!(target instanceof HTMLInputElement)) {
          return false;
        }
        if (target.value.trim() !== "") {
          return false;
        }
        handleItemRemoval(checklistModule, currentItemId);
        return true;
      },
    };
  }, [
    activeChecklistItem,
    checklistHandlers,
    disabled,
    handleItemRemoval,
    moduleEntry,
    moveFocusByOffset,
    requestItemFocus,
  ]);
}

function ModuleCard({
  moduleEntry,
  projectId,
  depth,
  order,
  scopeId,
  isStructureMode,
  structureSelectionId,
  dateAnnotations,
  onDateTokenClick,
  onRequestEmptyCleanup,
  onKeepModuleAlive,
  onModuleInteractionChange,
  disabled,
  registerModuleRef,
  focusModuleContainer,
  focusFirstInteractiveElement,
  onModuleClick,
  onModuleFocus,
  onModuleDragStart,
  onModuleDragOver,
  onModuleDrop,
  onModuleDragEnd,
  onMoveModule,
  onRemoveModule,
  onTextareaChange,
  checklistHandlers,
  fileContextHandlers,
  onModuleSectionChange,
  handleItemRemoval,
  renderChecklistItems,
  renderChildren,
  activeChecklistItem,
  requestItemFocus,
  moveFocusByOffset,
  draftPaths,
  setDraftPaths,
  newContextFileDrafts,
  setNewContextFileDrafts,
  contextFileAnalysisState,
  contextFileMetaState,
  onAnalyzeContextFile,
  contextFileDocState,
  onOpenDocReference,
  onSymbolSelect,
}: ModuleCardProps) {
  const insideHandlers = useChecklistInsideHandlers({
    moduleEntry,
    disabled,
    activeChecklistItem,
    checklistHandlers,
    moveFocusByOffset,
    handleItemRemoval,
    requestItemFocus,
  });

  const getContextFileDraft = () =>
    newContextFileDrafts[moduleEntry.id] ?? {
      path: "",
      label: "",
      error: undefined,
    };

  const updateContextFileDraft = (update: Partial<ContextFileDraft>) => {
    setNewContextFileDrafts((previous) => {
      const current = previous[moduleEntry.id] ?? {
        path: "",
        label: "",
        error: undefined,
      };
      return {
        ...previous,
        [moduleEntry.id]: {
          ...current,
          ...update,
        },
      };
    });
  };

  const resetContextFileDraft = () => {
    setNewContextFileDrafts((previous) => {
      if (!previous[moduleEntry.id]) {
        return previous;
      }
      const next = { ...previous };
      delete next[moduleEntry.id];
      return next;
    });
  };

  return (
    <ModuleCardShell
      moduleEntry={moduleEntry}
      depth={depth}
      order={order}
      scopeId={scopeId}
      isStructureMode={isStructureMode}
      structureSelectionId={structureSelectionId}
      onRequestEmptyCleanup={onRequestEmptyCleanup}
      onKeepModuleAlive={onKeepModuleAlive}
      onModuleInteractionChange={onModuleInteractionChange}
      disabled={disabled}
      registerModuleRef={registerModuleRef}
      focusModuleContainer={focusModuleContainer}
      focusFirstInteractiveElement={focusFirstInteractiveElement}
      onModuleClick={onModuleClick}
      onModuleFocus={onModuleFocus}
      onModuleDragStart={onModuleDragStart}
      onModuleDragOver={onModuleDragOver}
      onModuleDrop={onModuleDrop}
      onModuleDragEnd={onModuleDragEnd}
      onMoveModule={onMoveModule}
      onRemoveModule={onRemoveModule}
      onModuleSectionChange={onModuleSectionChange}
      insideHandlers={insideHandlers}
    >
      {({ isInside }) => (
        <>
          {moduleEntry.kind === "checklist" &&
            renderChecklistItems(moduleEntry as ChecklistModule, isInside)}

          {moduleEntry.kind === "textarea" && (
            <div className="mt-3">
              <InlineDateTextarea
                placeholder="Ajoute du contenu..."
                value={moduleEntry.config.content}
                onChange={(nextValue) =>
                  onTextareaChange(moduleEntry.id, nextValue)
                }
                disabled={disabled}
                context={{
                  field: "textarea",
                  moduleId: moduleEntry.id,
                }}
                dateAnnotations={dateAnnotations}
                onDateTokenClick={onDateTokenClick}
                projectId={projectId}
              />
            </div>
          )}

          {moduleEntry.kind === "fileContext" && (
            <div className="mt-3 space-y-4">
              <div className="space-y-3">
                {moduleEntry.config.files.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Aucun ContextFile ajouté pour le moment.
                  </p>
                ) : (
                  moduleEntry.config.files.map((file, index) => {
                    const pathInputId = `${moduleEntry.id}-${file.id}-path`;
                    const labelInputId = `${moduleEntry.id}-${file.id}-label`;
                    const hasDraftPath = Object.prototype.hasOwnProperty.call(
                      draftPaths,
                      file.id
                    );
                    const draftValue = hasDraftPath
                      ? draftPaths[file.id]!
                      : file.path;
                    const normalizedDraftPath = draftValue.trim();
                    const normalizedCurrentPath = file.path.trim();
                    const normalizedDisplayedPath = hasDraftPath
                      ? normalizedDraftPath
                      : normalizedCurrentPath;
                    const pathChanged =
                      hasDraftPath &&
                      normalizedDraftPath.length > 0 &&
                      normalizedDraftPath !== normalizedCurrentPath;
                    const duplicatePath =
                      pathChanged &&
                      moduleEntry.config.files.some(
                        (other) =>
                          other.id !== file.id &&
                          other.path.trim().toLowerCase() ===
                            normalizedDraftPath.toLowerCase()
                      );
                    const isApplyDisabled =
                      disabled ||
                      normalizedDraftPath.length === 0 ||
                      !pathChanged ||
                      duplicatePath;
                    return (
                      <div
                        key={file.id}
                        className="rounded border px-3 py-3 shadow-sm"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <p className="text-sm font-semibold">
                              {file.label.trim() || `Context File ${index + 1}`}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {file.path || "Chemin non défini"}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              Référence · {`![[${file.contextFileId}.md]]`}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              className="inline-flex items-center gap-1 rounded border px-2 py-1 text-xs font-medium text-primary hover:bg-primary/5 disabled:opacity-50"
                              onClick={() =>
                                onAnalyzeContextFile(
                                  file.contextFileId,
                                  normalizedDisplayedPath
                                )
                              }
                              disabled={
                                disabled ||
                                !normalizedCurrentPath ||
                                contextFileAnalysisState[file.contextFileId]
                                  ?.status === "loading"
                              }
                            >
                              {contextFileAnalysisState[file.contextFileId]
                                ?.status === "loading"
                                ? "Analyse..."
                                : "Analyser"}
                            </button>
                            <button
                              type="button"
                              className="inline-flex items-center gap-1 rounded border px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-muted/60 disabled:opacity-50"
                              onClick={() =>
                                onOpenDocReference(file.contextFileId)
                              }
                              disabled={disabled}
                              title="Copier la référence ![[...]]"
                            >
                              Ouvrir la doc
                            </button>
                            <button
                              type="button"
                              className="inline-flex items-center gap-1 rounded border px-2 py-1 text-xs font-medium text-muted-foreground hover:text-destructive disabled:opacity-50"
                              onClick={() =>
                                fileContextHandlers.onRemoveFile(
                                  moduleEntry.id,
                                  file.id
                                )
                              }
                              disabled={disabled}
                            >
                              <Trash2Icon className="h-3.5 w-3.5" />
                              Retirer
                            </button>
                          </div>
                        </div>
                        {(() => {
                          const analysisState =
                            contextFileAnalysisState[file.contextFileId];
                          const docState =
                            contextFileDocState[file.contextFileId];
                          const messages: JSX.Element[] = [];
                          if (!analysisState) {
                            // rien à afficher
                          } else if (analysisState.status === "success") {
                            messages.push(
                              <p
                                key="analysis-success"
                                className="text-xs text-emerald-600"
                              >
                                {analysisState.message ?? "Prêt"}
                              </p>
                            );

                            const functions =
                              analysisState.symbols?.functions ?? [];
                            const constants =
                              analysisState.symbols?.constants ?? [];
                            const metaOrder =
                              contextFileMetaState[file.contextFileId]?.order ??
                              [];
                            const orderedFunctions = sortByYamlOrder(
                              functions,
                              metaOrder
                            );
                            const orderedConstants = sortByYamlOrder(
                              constants,
                              metaOrder
                            );

                            if (
                              orderedFunctions.length > 0 ||
                              orderedConstants.length > 0
                            ) {
                              messages.push(
                                <div
                                  key="analysis-symbols"
                                  className="mt-2 space-y-2"
                                >
                                  {orderedFunctions.length > 0 && (
                                    <div className="space-y-1">
                                      <p className="text-xs font-medium text-muted-foreground">
                                        Fonctions
                                      </p>
                                      <div className="space-y-1">
                                        {orderedFunctions.map((fn) => {
                                          const documented = Boolean(
                                            fn.documented
                                          );
                                          return (
                                            <button
                                              key={`fn-${fn.name}`}
                                              type="button"
                                              className="flex w-full items-center justify-between rounded border border-transparent px-2 py-1 text-left text-xs font-mono hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
                                              disabled={disabled}
                                              onClick={() =>
                                                onSymbolSelect?.({
                                                  contextFileId:
                                                    file.contextFileId,
                                                  kind: "function",
                                                  name: fn.name,
                                                  path: file.path,
                                                  documented,
                                                })
                                              }
                                            >
                                              <span className="truncate">
                                                {fn.name}
                                              </span>
                                              <span className="text-[10px] uppercase text-muted-foreground">
                                                {documented ? "Doc" : "Vide"}
                                              </span>
                                            </button>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  )}

                                  {orderedConstants.length > 0 && (
                                    <div className="space-y-1">
                                      <p className="text-xs font-medium text-muted-foreground">
                                        Constantes
                                      </p>
                                      <div className="space-y-1">
                                        {orderedConstants.map((c) => {
                                          const documented = Boolean(
                                            c.documented
                                          );
                                          return (
                                            <button
                                              key={`const-${c.name}`}
                                              type="button"
                                              className="flex w-full items-center justify-between rounded border border-transparent px-2 py-1 text-left text-xs font-mono hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
                                              disabled={disabled}
                                              onClick={() =>
                                                onSymbolSelect?.({
                                                  contextFileId:
                                                    file.contextFileId,
                                                  kind: "constant",
                                                  name: c.name,
                                                  path: file.path,
                                                  documented,
                                                })
                                              }
                                            >
                                              <span className="truncate">
                                                {c.name}
                                              </span>
                                              <span className="text-[10px] uppercase text-muted-foreground">
                                                {documented ? "Doc" : "Vide"}
                                              </span>
                                            </button>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              );
                            }
                          } else if (analysisState.status === "error") {
                            messages.push(
                              <p
                                key="analysis-error"
                                className="text-xs text-destructive"
                              >
                                {analysisState.message ??
                                  "Impossible d'analyser le ContextFile."}
                              </p>
                            );
                          }

                          if (docState && docState.status !== "idle") {
                            messages.push(
                              <p
                                key="doc-state"
                                className={`text-xs ${
                                  docState.status === "copied"
                                    ? "text-emerald-600"
                                    : "text-destructive"
                                }`}
                              >
                                {docState.message}
                              </p>
                            );
                          }
                          if (messages.length === 0) {
                            return null;
                          }
                          return <div className="space-y-1">{messages}</div>;
                        })()}
                        <div className="mt-3 space-y-3">
                          <div className="space-y-1">
                            <label
                              className="text-xs font-medium text-muted-foreground"
                              htmlFor={pathInputId}
                            >
                              Chemin
                            </label>
                            <div className="flex items-center gap-2">
                              <div className="min-w-0 flex-1">
                                <ProjectFileCombobox
                                  projectId={projectId}
                                  value={draftValue ? draftValue : null}
                                  id={pathInputId}
                                  onChange={(nextPath) => {
                                    const normalizedNext = nextPath.trim();
                                    const normalizedExisting = file.path.trim();
                                    setDraftPaths((previous) => {
                                      if (
                                        normalizedNext === normalizedExisting &&
                                        !Object.prototype.hasOwnProperty.call(
                                          previous,
                                          file.id
                                        )
                                      ) {
                                        return previous;
                                      }
                                      if (
                                        normalizedNext === normalizedExisting
                                      ) {
                                        const next = { ...previous };
                                        delete next[file.id];
                                        return next;
                                      }
                                      return {
                                        ...previous,
                                        [file.id]: nextPath,
                                      };
                                    });
                                  }}
                                  disabled={disabled}
                                />
                              </div>
                              <button
                                type="button"
                                className="inline-flex shrink-0 items-center gap-1 rounded border px-3 py-1 text-sm font-medium text-primary hover:bg-primary/5 disabled:cursor-not-allowed disabled:opacity-50"
                                onClick={() => {
                                  const nextPath = normalizedDraftPath;
                                  fileContextHandlers.onFileChange(
                                    moduleEntry.id,
                                    file.id,
                                    { path: nextPath }
                                  );
                                  setDraftPaths((previous) => {
                                    if (
                                      !Object.prototype.hasOwnProperty.call(
                                        previous,
                                        file.id
                                      )
                                    ) {
                                      return previous;
                                    }
                                    const next = { ...previous };
                                    delete next[file.id];
                                    return next;
                                  });
                                }}
                                disabled={isApplyDisabled}
                              >
                                Mettre à jour
                              </button>
                            </div>
                            {duplicatePath && (
                              <p className="text-xs text-destructive">
                                Ce fichier est déjà référencé.
                              </p>
                            )}
                          </div>
                          <div className="space-y-1">
                            <label
                              className="text-xs font-medium text-muted-foreground"
                              htmlFor={labelInputId}
                            >
                              Label
                            </label>
                            <input
                              id={labelInputId}
                              type="text"
                              className="w-full rounded border px-3 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                              placeholder="Context File"
                              value={file.label}
                              onChange={(event) =>
                                fileContextHandlers.onFileChange(
                                  moduleEntry.id,
                                  file.id,
                                  { label: event.target.value }
                                )
                              }
                              disabled={disabled}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {(() => {
                const draft = getContextFileDraft();
                const normalizedDraftPath = draft.path.trim();
                const normalizedDraftLabel = draft.label.trim();
                const duplicatePath = moduleEntry.config.files.some(
                  (file) =>
                    file.path.trim().toLowerCase() ===
                    normalizedDraftPath.toLowerCase()
                );
                const error =
                  draft.error ??
                  (duplicatePath
                    ? "Ce fichier est déjà référencé."
                    : undefined);
                const isAddDisabled =
                  disabled ||
                  !normalizedDraftPath ||
                  !normalizedDraftLabel ||
                  duplicatePath;
                const handleAdd = () => {
                  if (isAddDisabled) {
                    updateContextFileDraft({
                      error: duplicatePath
                        ? "Ce fichier est déjà référencé."
                        : "Complète le fichier et le label.",
                    });
                    return;
                  }
                  fileContextHandlers.onAddFile(moduleEntry.id, {
                    path: normalizedDraftPath,
                    label: normalizedDraftLabel,
                  });
                  resetContextFileDraft();
                };

                return (
                  <div className="rounded border px-3 py-3">
                    <p className="text-sm font-semibold">
                      Ajouter un ContextFile
                    </p>
                    <div className="mt-3 space-y-3">
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-muted-foreground">
                          Fichier
                        </label>
                        <ProjectFileCombobox
                          projectId={projectId}
                          value={draft.path || null}
                          onChange={(nextPath) =>
                            updateContextFileDraft({
                              path: nextPath,
                              error: undefined,
                            })
                          }
                          disabled={disabled}
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-muted-foreground">
                          Label
                        </label>
                        <input
                          type="text"
                          className="w-full rounded border px-3 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                          placeholder="Design system, API auth..."
                          value={draft.label}
                          onChange={(event) =>
                            updateContextFileDraft({
                              label: event.target.value,
                              error: undefined,
                            })
                          }
                          disabled={disabled}
                        />
                      </div>
                      {error && (
                        <p className="text-xs text-destructive">{error}</p>
                      )}
                      <button
                        type="button"
                        className="inline-flex items-center gap-2 rounded border px-3 py-1 text-sm font-medium text-primary hover:bg-primary/5 disabled:opacity-50"
                        onClick={handleAdd}
                        disabled={isAddDisabled}
                      >
                        <PlusIcon className="h-4 w-4" />
                        Ajouter
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {moduleEntry.kind === "notesGroup" &&
            moduleEntry.children?.length > 0 && (
              <div className="mt-3 space-y-3 border-l pl-3">
                {renderChildren(moduleEntry.children)}
              </div>
            )}
        </>
      )}
    </ModuleCardShell>
  );
}

type ModuleCardShellProps = {
  moduleEntry: Module;
  depth: number;
  order: number;
  scopeId: string;
  isStructureMode: boolean;
  structureSelectionId: string | null;
  onRequestEmptyCleanup: (moduleId: string | null) => void;
  onKeepModuleAlive: (moduleId: string | null) => void;
  onModuleInteractionChange: (moduleId: string, isActive: boolean) => void;
  disabled: boolean;
  registerModuleRef: (moduleId: string, node: HTMLDivElement | null) => void;
  focusModuleContainer: (moduleId: string | null) => void;
  focusFirstInteractiveElement: (moduleId: string | null) => boolean;
  onModuleClick: (moduleId: string) => void;
  onModuleFocus: (moduleId: string) => void;
  onModuleDragStart: (moduleId: string) => void;
  onModuleDragOver: (
    event: DragEvent<HTMLDivElement>,
    moduleId: string
  ) => void;
  onModuleDrop: (moduleId: string) => void;
  onModuleDragEnd: () => void;
  onMoveModule: (moduleId: string, direction: -1 | 1) => void;
  onRemoveModule: (moduleId: string) => void;
  onModuleSectionChange: (moduleId: string, section: string) => void;
  insideHandlers?: CommandFocusInsideHandlers;
  children: (context: { isInside: boolean }) => ReactNode;
};

function ModuleCardShell({
  moduleEntry,
  depth,
  order,
  scopeId,
  isStructureMode,
  structureSelectionId,
  onRequestEmptyCleanup,
  onKeepModuleAlive,
  onModuleInteractionChange,
  disabled,
  registerModuleRef,
  focusModuleContainer,
  focusFirstInteractiveElement,
  onModuleClick,
  onModuleFocus,
  onModuleDragStart,
  onModuleDragOver,
  onModuleDrop,
  onModuleDragEnd,
  onMoveModule,
  onRemoveModule,
  onModuleSectionChange,
  insideHandlers,
  children,
}: ModuleCardShellProps) {
  const participantHandlers = useMemo(
    () => ({
      onEnterInside: () => {
        onKeepModuleAlive(moduleEntry.id);
        return focusFirstInteractiveElement(moduleEntry.id);
      },
      onExitInside: () => {
        focusModuleContainer(moduleEntry.id);
        onRequestEmptyCleanup(moduleEntry.id);
      },
      onRemove: () => onRemoveModule(moduleEntry.id),
      insideHandlers,
    }),
    [
      focusFirstInteractiveElement,
      focusModuleContainer,
      insideHandlers,
      moduleEntry.id,
      onKeepModuleAlive,
      onRemoveModule,
      onRequestEmptyCleanup,
    ]
  );

  const { isActive, isInside } = useCommandFocusParticipant(scopeId, {
    id: moduleEntry.id,
    order,
    type: moduleEntry.kind,
    handlers: participantHandlers,
  });
  useEffect(() => {
    console.log("[CF-Module] participant", {
      scopeId,
      moduleId: moduleEntry.id,
      isActive,
      isInside,
    });
  }, [isActive, isInside, moduleEntry.id, scopeId]);
  const isStructureSelected =
    isStructureMode && structureSelectionId === moduleEntry.id;

  return (
    <div
      className={`rounded border bg-background/80 p-3 shadow-sm ${
        isStructureSelected ? "ring-2 ring-primary" : ""
      }`}
      style={{ marginLeft: depth * 12 }}
      id={`card-module-${moduleEntry.id}`}
      ref={(node) => registerModuleRef(moduleEntry.id, node)}
      tabIndex={isActive ? 0 : -1}
      role="option"
      aria-selected={isActive}
      onClick={() => onModuleClick(moduleEntry.id)}
      onFocus={() => onModuleFocus(moduleEntry.id)}
      onFocusCapture={() => onModuleInteractionChange(moduleEntry.id, true)}
      onBlurCapture={(event) => {
        const nextTarget = event.relatedTarget as Node | null;
        if (nextTarget && event.currentTarget.contains(nextTarget)) {
          return;
        }
        onModuleInteractionChange(moduleEntry.id, false);
      }}
      draggable={isActive}
      onDragStart={() => onModuleDragStart(moduleEntry.id)}
      onDragOver={(event) => onModuleDragOver(event, moduleEntry.id)}
      onDrop={(event) => {
        event.preventDefault();
        onModuleDrop(moduleEntry.id);
      }}
      onDragEnd={onModuleDragEnd}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          {moduleEntry.kind === "checklist" ? (
            <input
              type="text"
              className="text-sm font-semibold bg-transparent border-b border-transparent focus:border-primary focus:outline-none"
              defaultValue={moduleEntry.section || "Checklist"}
              onBlur={(event) =>
                onModuleSectionChange(
                  moduleEntry.id,
                  event.target.value.trim() || "Checklist"
                )
              }
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  const value = (event.target as HTMLInputElement).value;
                  onModuleSectionChange(
                    moduleEntry.id,
                    value.trim() || "Checklist"
                  );
                  (event.target as HTMLInputElement).blur();
                }
              }}
              disabled={disabled}
            />
          ) : (
            <p className="text-sm font-semibold">{moduleEntry.section}</p>
          )}
          <p className="text-xs uppercase text-muted-foreground">
            {MODULE_TYPE_LABELS[moduleEntry.kind] ?? moduleEntry.kind}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex overflow-hidden rounded border text-xs">
            <button
              type="button"
              className="px-1 text-muted-foreground hover:text-primary"
              onClick={() => onMoveModule(moduleEntry.id, -1)}
            >
              ↑
            </button>
            <div className="h-4 w-px bg-border" />
            <button
              type="button"
              className="px-1 text-muted-foreground hover:text-primary"
              onClick={() => onMoveModule(moduleEntry.id, 1)}
            >
              ↓
            </button>
          </div>
          <button
            type="button"
            className="text-xs text-muted-foreground hover:text-destructive"
            onClick={() => onRemoveModule(moduleEntry.id)}
          >
            Supprimer
          </button>
        </div>
      </div>

      {children({ isInside })}
    </div>
  );
}
