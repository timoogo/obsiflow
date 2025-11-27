"use client";

import { Checkbox } from "@/components/ui/checkbox";
import type { BoardDTO } from "@/lib/vault/types";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useCommandCenterStore } from "@/store/command-center.store";
import { JSX, useCallback, useEffect, useMemo, useRef, useState } from "react";

type Card = BoardDTO["cards"][string];

type ModuleKind = "checklist" | "textarea" | "fileContext" | "notesGroup";
type InteractionMode = "modules-list" | "inside-module";

type ChecklistItem = {
  id: string;
  label: string;
  checked: boolean;
};

type ChecklistModule = {
  id: string;
  kind: "checklist";
  section: string;
  children?: Module[];
  config: {
    items: ChecklistItem[];
  };
  draft?: string;
};

type TextareaModule = {
  id: string;
  kind: "textarea";
  section: string;
  children?: Module[];
  config: {
    content: string;
  };
};

type FileContextModule = {
  id: string;
  kind: "fileContext";
  section: string;
  children?: Module[];
  config: {
    files: string[];
  };
  draft?: string;
};

type NotesGroupModule = {
  id: string;
  kind: "notesGroup";
  section: string;
  children: Module[];
  config?: Record<string, never>;
};

type Module =
  | ChecklistModule
  | TextareaModule
  | FileContextModule
  | NotesGroupModule;

type SerializedModule = {
  id: string;
  kind: ModuleKind;
  section: string;
  config?: Record<string, unknown>;
  children?: SerializedModule[];
};

type MarkdownSection = {
  title: string;
  content: string;
};

const DEFAULT_SECTION_BY_KIND: Record<ModuleKind, string> = {
  checklist: "Checklist",
  textarea: "Notes",
  fileContext: "Contextes Fichiers",
  notesGroup: "Notes",
};

const MODULE_TYPE_LABELS: Record<ModuleKind, string> = {
  checklist: "Checklist",
  textarea: "Textarea",
  fileContext: "Contexte fichier",
  notesGroup: "Bloc composé",
};

const HEADING_REGEX = /^##\s+(.+)$/;

const generateId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2, 9);

function splitMarkdownSections(markdown: string): MarkdownSection[] {
  const lines = markdown.split(/\r?\n/);
  const sections: MarkdownSection[] = [];
  let currentTitle: string | null = null;
  let buffer: string[] = [];

  const pushSection = () => {
    if (currentTitle === null) return;
    sections.push({ title: currentTitle, content: buffer.join("\n").trim() });
  };

  for (const line of lines) {
    const match = line.match(HEADING_REGEX);
    if (match) {
      pushSection();
      currentTitle = match[1].trim();
      buffer = [];
    } else if (currentTitle !== null) {
      buffer.push(line);
    }
  }

  pushSection();

  return sections;
}

function buildSectionQueues(sections: MarkdownSection[]) {
  const map = new Map<string, MarkdownSection[]>();
  sections.forEach((section) => {
    const key = section.title.trim();
    const bucket = map.get(key) ?? [];
    bucket.push(section);
    map.set(key, bucket);
  });
  return map;
}

function consumeSection(
  queues: Map<string, MarkdownSection[]>,
  title: string,
): MarkdownSection | undefined {
  const key = title.trim();
  const bucket = queues.get(key);
  if (!bucket || bucket.length === 0) return undefined;
  return bucket.shift();
}

function parseChecklistItemsFromMarkdown(content: string): ChecklistItem[] {
  return content
    .split(/\r?\n/)
    .map((line) => line.match(/^- \[( |x|X)\]\s*(.+)$/))
    .filter((match): match is RegExpMatchArray => Boolean(match))
    .map(([, state, label]) => ({
      id: generateId(),
      label: label.trim(),
      checked: state.trim().toLowerCase() === "x",
    }));
}

function parseFileListFromMarkdown(content: string): string[] {
  return content
    .split(/\r?\n/)
    .map((line) => line.replace(/^[-*]\s*/, "").trim())
    .filter(Boolean);
}

function renderChecklistMarkdown(items: ChecklistItem[]): string {
  if (!items.length) return "";
  return items.map((item) => `- [${item.checked ? "x" : " "}] ${item.label}`).join("\n");
}

function renderTextareaMarkdown(content: string): string {
  return content.trim();
}

function renderFileListMarkdown(files: string[]): string {
  if (!files.length) return "";
  return files.map((file) => `- ${file}`).join("\n");
}

function isModuleKind(value: unknown): value is ModuleKind {
  return value === "checklist" || value === "textarea" || value === "fileContext" || value === "notesGroup";
}

function normalizeSection(section: unknown, kind: ModuleKind): string {
  if (typeof section === "string" && section.trim().length > 0) {
    return section.trim();
  }
  return DEFAULT_SECTION_BY_KIND[kind];
}

function normalizeChecklistItems(raw: unknown, fallback: ChecklistItem[] = []): ChecklistItem[] {
  if (!Array.isArray(raw)) return fallback;
  return raw
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const label = typeof (item as { label?: unknown }).label === "string" ? (item as { label: string }).label.trim() : "";
      if (!label) return null;
      const id = typeof (item as { id?: unknown }).id === "string" && (item as { id: string }).id.trim()
        ? (item as { id: string }).id
        : generateId();
      return {
        id,
        label,
        checked: Boolean((item as { checked?: unknown }).checked),
      };
    })
    .filter((item): item is ChecklistItem => item !== null);
}

function normalizeModuleFromYaml(raw: unknown): Module {
  const fallbackKind: ModuleKind = "textarea";
  if (!raw || typeof raw !== "object") {
    return createTextareaModule();
  }

  const kind = isModuleKind((raw as { kind?: unknown }).kind) ? ((raw as { kind: ModuleKind }).kind) : fallbackKind;
  const id = typeof (raw as { id?: unknown }).id === "string" && (raw as { id: string }).id.trim()
    ? (raw as { id: string }).id
    : generateId();
  const section = normalizeSection((raw as { section?: unknown }).section, kind);
  const baseChildren = Array.isArray((raw as { children?: unknown }).children)
    ? ((raw as { children: unknown[] }).children)
    : [];

  if (kind === "checklist") {
    const items = normalizeChecklistItems((raw as { config?: { items?: unknown } }).config?.items, []);
    return {
      id,
      kind,
      section,
      config: { items },
      draft: "",
      children: baseChildren.map((child) => normalizeModuleFromYaml(child)),
    };
  }
  if (kind === "textarea") {
    const content = typeof (raw as { config?: { content?: unknown } }).config?.content === "string"
      ? (raw as { config: { content: string } }).config.content
      : "";
    return {
      id,
      kind,
      section,
      config: { content },
      children: baseChildren.map((child) => normalizeModuleFromYaml(child)),
    };
  }
  if (kind === "fileContext") {
    const filesRaw = (raw as { config?: { files?: unknown } }).config?.files;
    const files = Array.isArray(filesRaw)
      ? (filesRaw as unknown[]).filter((value): value is string => typeof value === "string" && value.trim().length > 0)
      : [];
    return {
      id,
      kind,
      section,
      config: { files },
      draft: "",
      children: baseChildren.map((child) => normalizeModuleFromYaml(child)),
    };
  }
  // notesGroup
  return {
    id,
    kind: "notesGroup",
    section,
    config: {},
    children: baseChildren.map((child) => normalizeModuleFromYaml(child)),
  };
}

function attachSectionsToModules(
  modules: Module[],
  queues: Map<string, MarkdownSection[]>,
): Module[] {
  return modules.map((module) => {
    const matched = consumeSection(queues, module.section);
    let next: Module = module;

    if (matched) {
      if (module.kind === "checklist") {
        const parsed = parseChecklistItemsFromMarkdown(matched.content);
        if (parsed.length > 0) {
          next = {
            ...module,
            config: { items: parsed },
            draft: "",
          };
        }
      } else if (module.kind === "textarea") {
        next = {
          ...module,
          config: { content: matched.content.trim() },
        };
      } else if (module.kind === "fileContext") {
        const files = parseFileListFromMarkdown(matched.content);
        next = {
          ...module,
          config: { files },
          draft: "",
        };
      }
    }

    if (module.children?.length) {
      next = {
        ...next,
        children: attachSectionsToModules(module.children ?? [], queues),
      } as Module;
    }

    return next;
  });
}

function inferModulesFromMarkdown(markdown: string): Module[] {
  const sections = splitMarkdownSections(markdown);
  if (sections.length === 0) {
    const fallbackContent = markdown.trim();
    if (!fallbackContent) {
      return [];
    }
    return [createTextareaModule(DEFAULT_SECTION_BY_KIND.textarea, fallbackContent)];
  }

  return sections.map((section) => {
    const checklistItems = parseChecklistItemsFromMarkdown(section.content);
    if (checklistItems.length > 0) {
      return createChecklistModule(section.title, checklistItems);
    }
    return createTextareaModule(section.title, section.content.trim());
  });
}

function parseModulesFromCard(card: Card | null): Module[] {
  if (!card) return [];
  const markdown = card.content ?? "";
  const sections = splitMarkdownSections(markdown);
  const sectionQueues = buildSectionQueues(sections);
  const rawModules = Array.isArray((card.yaml as { modules?: unknown })?.modules)
    ? ((card.yaml as { modules: unknown[] }).modules)
    : [];

  if (rawModules.length === 0) {
    return inferModulesFromMarkdown(markdown);
  }

  const normalized = rawModules.map((raw) => normalizeModuleFromYaml(raw));
  return attachSectionsToModules(normalized, sectionQueues);
}

function serializeModulesForYaml(modules: Module[]): SerializedModule[] {
  return modules.map((module) => {
    const base: SerializedModule = {
      id: module.id,
      kind: module.kind,
      section: module.section,
    };

    if (module.kind === "checklist") {
      base.config = {
        items: module.config.items.map((item) => ({
          id: item.id,
          label: item.label,
          checked: item.checked,
        })),
      };
    } else if (module.kind === "textarea") {
      base.config = {
        content: module.config.content,
      };
    } else if (module.kind === "fileContext") {
      base.config = {
        files: module.config.files,
      };
    }

    if (module.children?.length) {
      base.children = serializeModulesForYaml(module.children);
    }

    return base;
  });
}

function renderModulesToMarkdown(modules: Module[]): string {
  const parts: string[] = [];

  const render = (module: Module) => {
    const sectionTitle = module.section?.trim() || DEFAULT_SECTION_BY_KIND[module.kind];
    parts.push(`## ${sectionTitle}`);

    if (module.kind === "checklist") {
      const content = renderChecklistMarkdown(module.config.items);
      if (content) parts.push(content);
    } else if (module.kind === "textarea") {
      const content = renderTextareaMarkdown(module.config.content);
      if (content) parts.push(content);
    } else if (module.kind === "fileContext") {
      const content = renderFileListMarkdown(module.config.files);
      if (content) parts.push(content);
    }

    if (module.children?.length) {
      module.children.forEach(render);
    }
  };

  modules.forEach(render);

  return parts.join("\n\n").trim();
}

function updateModuleTree(
  modules: Module[],
  moduleId: string,
  updater: (module: Module) => Module,
): { modules: Module[]; changed: boolean } {
  let changed = false;
  const next = modules.map((mod) => {
    if (mod.id === moduleId) {
      changed = true;
      return updater(mod);
    }
    if (mod.children?.length) {
      const childResult = updateModuleTree(mod.children, moduleId, updater);
      if (childResult.changed) {
        changed = true;
        return {
          ...mod,
          children: childResult.modules,
        } as Module;
      }
    }
    return mod;
  });

  return { modules: changed ? next : modules, changed };
}

function removeModuleFromTree(
  modules: Module[],
  moduleId: string,
): { modules: Module[]; removed: boolean } {
  let removed = false;
  const filtered = modules
    .map((mod) => {
      if (mod.id === moduleId) {
        removed = true;
        return null;
      }
      if (mod.children?.length) {
        const childResult = removeModuleFromTree(mod.children, moduleId);
        if (childResult.removed) {
          removed = true;
          return {
            ...mod,
            children: childResult.modules,
          } as Module;
        }
      }
      return mod;
    })
    .filter((module): module is Module => module !== null);

  return { modules: removed ? filtered : modules, removed };
}

function moveModuleWithinList(
  modules: Module[],
  moduleId: string,
  direction: -1 | 1,
): { modules: Module[]; moved: boolean } {
  const index = modules.findIndex((module) => module.id === moduleId);
  if (index !== -1) {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= modules.length) {
      return { modules, moved: false };
    }
    const next = [...modules];
    const [removed] = next.splice(index, 1);
    next.splice(targetIndex, 0, removed);
    return { modules: next, moved: true };
  }

  for (let i = 0; i < modules.length; i += 1) {
    const current = modules[i];
    if (current.children?.length) {
      const childResult = moveModuleWithinList(current.children, moduleId, direction);
      if (childResult.moved) {
        const next = [...modules];
        next[i] = {
          ...current,
          children: childResult.modules,
        } as Module;
        return { modules: next, moved: true };
      }
    }
  }

  return { modules, moved: false };
}

function createChecklistModule(section = DEFAULT_SECTION_BY_KIND.checklist, items: ChecklistItem[] = []): ChecklistModule {
  return {
    id: generateId(),
    kind: "checklist",
    section,
    config: { items },
    draft: "",
  };
}

function createTextareaModule(section = DEFAULT_SECTION_BY_KIND.textarea, content = ""): TextareaModule {
  return {
    id: generateId(),
    kind: "textarea",
    section,
    config: { content },
  };
}

function createFileContextModule(section = DEFAULT_SECTION_BY_KIND.fileContext, files: string[] = []): FileContextModule {
  return {
    id: generateId(),
    kind: "fileContext",
    section,
    config: { files },
    draft: "",
  };
}

function createMeetingNotesModule(): NotesGroupModule {
  return {
    id: generateId(),
    kind: "notesGroup",
    section: "Notes de réunion",
    config: {},
    children: [
      createChecklistModule("Points à aborder"),
      createTextareaModule("Compte-rendu"),
    ],
  };
}

function flattenModules(modules: Module[]): Module[] {
  const list: Module[] = [];
  const visit = (items: Module[]) => {
    items.forEach((mod) => {
      list.push(mod);
      if (mod.children?.length) {
        visit(mod.children);
      }
    });
  };
  visit(modules);
  return list;
}

function findModulePath(modules: Module[], targetId: string, currentPath: number[] = []): number[] | null {
  for (let index = 0; index < modules.length; index += 1) {
    const current = modules[index];
    const path = [...currentPath, index];
    if (current.id === targetId) {
      return path;
    }
    if (current.children?.length) {
      const childPath = findModulePath(current.children, targetId, path);
      if (childPath) {
        return childPath;
      }
    }
  }
  return null;
}

function getChildrenAtPath(modules: Module[], path: number[]): Module[] {
  if (path.length === 0) {
    return modules;
  }
  let currentModules = modules;
  let currentModule: Module | undefined;
  for (let i = 0; i < path.length; i += 1) {
    currentModule = currentModules[path[i]];
    if (!currentModule) {
      return [];
    }
    currentModules = currentModule.children ?? [];
  }
  return currentModule?.children ?? [];
}

function setChildrenAtPath(modules: Module[], path: number[], newChildren: Module[]): Module[] {
  if (path.length === 0) {
    return newChildren;
  }
  return modules.map((module, index) => {
    if (index !== path[0]) {
      return module;
    }
    if (path.length === 1) {
      return {
        ...module,
        children: newChildren,
      };
    }
    const childChildren = module.children ?? [];
    return {
      ...module,
      children: setChildrenAtPath(childChildren, path.slice(1), newChildren),
    };
  });
}

function reorderModules(
  modules: Module[],
  sourceId: string,
  targetId: string,
): { modules: Module[]; moved: boolean } {
  const sourcePath = findModulePath(modules, sourceId);
  const targetPath = findModulePath(modules, targetId);
  if (!sourcePath || !targetPath) {
    return { modules, moved: false };
  }
  const sourceParentPath = sourcePath.slice(0, -1);
  const targetParentPath = targetPath.slice(0, -1);
  if (
    sourceParentPath.length !== targetParentPath.length ||
    sourceParentPath.some((value, index) => value !== targetParentPath[index])
  ) {
    return { modules, moved: false };
  }

  const siblings = [...getChildrenAtPath(modules, sourceParentPath)];
  const sourceIndex = sourcePath[sourcePath.length - 1];
  const targetIndex = targetPath[targetPath.length - 1];
  if (sourceIndex === targetIndex) {
    return { modules, moved: false };
  }

  const [movedModule] = siblings.splice(sourceIndex, 1);
  let insertIndex = targetIndex;
  if (sourceIndex < targetIndex) {
    insertIndex -= 1;
  }
  siblings.splice(insertIndex, 0, movedModule);

  const updatedModules = setChildrenAtPath(modules, sourceParentPath, siblings);
  return { modules: updatedModules, moved: true };
}

function sanitizeModules(modules: Module[]): Module[] {
  return modules.map((module) => {
    if (module.children?.length) {
      return {
        ...module,
        children: sanitizeModules(module.children),
      };
    }
    return module;
  });
}

export type CardDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  card: Card | null;
  projectId: string | null;
  boardId: string | null;
  onSaved: () => Promise<void> | void;
};

export function CardDialog({ open, onOpenChange, card, projectId, boardId, onSaved }: CardDialogProps) {
  const [title, setTitle] = useState<string>(typeof card?.yaml?.title === "string" ? card.yaml.title : "");
  const [modules, setModules] = useState<Module[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showMetadata, setShowMetadata] = useState(false);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [selectedModuleId, setSelectedModuleId] = useState<string | null>(null);
  const [interactionMode, setInteractionMode] = useState<InteractionMode>("modules-list");

  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const moduleRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const dragSourceId = useRef<string | null>(null);
  const setCommandCardContext = useCommandCenterStore((state) => state.setCardContext);
  const setCommandBoardContext = useCommandCenterStore((state) => state.setBoardContext);
  const registerCardActionHandlers = useCommandCenterStore((state) => state.registerCardActionHandlers);

  useEffect(() => {
    setTitle(typeof card?.yaml?.title === "string" ? card.yaml.title : "");
    setIsEditingTitle(false);
    const parsedModules = card ? sanitizeModules(parseModulesFromCard(card)) : [];
    setModules(parsedModules);
    setSelectedModuleId(parsedModules[0]?.id ?? null);
    setInteractionMode("modules-list");
    setError(null);
    setShowMetadata(false);
  }, [card]);

  useEffect(() => {
    if (!selectedModuleId) return;
    const target = moduleRefs.current.get(selectedModuleId);
    if (target && interactionMode === "modules-list") {
      target.focus();
    }
  }, [selectedModuleId, interactionMode]);

  const focusModuleContainer = useCallback((moduleId: string | null) => {
    if (!moduleId) return;
    const target = moduleRefs.current.get(moduleId);
    if (target) {
      target.focus();
    }
  }, []);

  const focusFirstInteractiveElement = useCallback((moduleId: string | null) => {
    if (!moduleId) return false;
    const container = moduleRefs.current.get(moduleId);
    if (!container) return false;
    const selector = "input, textarea, button, select, [contenteditable='true'], [tabindex]";
    const first = container.querySelector<HTMLElement>(selector);
    if (first) {
      first.focus();
      return true;
    }
    return false;
  }, []);

  const enterModuleInteraction = useCallback(
    (moduleId: string) => {
      setSelectedModuleId(moduleId);
      const focused = focusFirstInteractiveElement(moduleId);
      if (focused) {
        setInteractionMode("inside-module");
      }
    },
    [focusFirstInteractiveElement],
  );

  const exitModuleInteraction = useCallback(() => {
    setInteractionMode("modules-list");
    focusModuleContainer(selectedModuleId);
  }, [focusModuleContainer, selectedModuleId]);

  const handleModuleDragStart = useCallback((moduleId: string) => {
    dragSourceId.current = moduleId;
  }, []);

  const handleModuleDragOver = useCallback(
    (event: React.DragEvent<HTMLDivElement>, targetId: string) => {
      if (!dragSourceId.current || dragSourceId.current === targetId) {
        return;
      }
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
    },
    [],
  );

  const handleModuleDrop = useCallback(
    (targetId: string) => {
      const sourceId = dragSourceId.current;
      dragSourceId.current = null;
      if (!sourceId || sourceId === targetId) return;
      setModules((prev) => {
        const result = reorderModules(prev, sourceId, targetId);
        if (!result.moved) {
          return prev;
        }
        setSelectedModuleId(sourceId);
        requestAnimationFrame(() => {
          if (!focusFirstInteractiveElement(sourceId)) {
            focusModuleContainer(sourceId);
          }
        });
        return result.modules;
      });
    },
    [focusFirstInteractiveElement, focusModuleContainer],
  );

  const handleModuleDragEnd = useCallback(() => {
    dragSourceId.current = null;
  }, []);

  useEffect(() => {
    if (isEditingTitle && titleInputRef.current) {
      titleInputRef.current.focus();
      titleInputRef.current.select();
    }
  }, [isEditingTitle]);

  const disabled = !card || !projectId || isSaving;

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

  const handleSave = useCallback(async () => {
    if (!card || !projectId) return;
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
          projectId,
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
      onOpenChange(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur lors de l’enregistrement");
    } finally {
      setIsSaving(false);
    }
  }, [card, projectId, finalMarkdown, modules, onOpenChange, onSaved, title]);

  const handleAddChecklistModule = useCallback(() => {
    setModules((prev) => {
      const next = [...prev, createChecklistModule()];
      setSelectedModuleId(next[next.length - 1].id);
      setInteractionMode("modules-list");
      return next;
    });
  }, []);

  const handleAddTextareaModule = useCallback(() => {
    setModules((prev) => {
      const next = [...prev, createTextareaModule()];
      setSelectedModuleId(next[next.length - 1].id);
      setInteractionMode("modules-list");
      return next;
    });
  }, []);

  const handleAddFileContextModule = useCallback(() => {
    setModules((prev) => {
      const next = [...prev, createFileContextModule()];
      setSelectedModuleId(next[next.length - 1].id);
      setInteractionMode("modules-list");
      return next;
    });
  }, []);

  const handleAddMeetingNotesModule = useCallback(() => {
    setModules((prev) => {
      const next = [...prev, createMeetingNotesModule()];
      setSelectedModuleId(next[next.length - 1].id);
      setInteractionMode("modules-list");
      return next;
    });
  }, []);

  const handleRemoveModule = useCallback((moduleId: string) => {
    setModules((prev) => {
      const result = removeModuleFromTree(prev, moduleId);
      if (!result.removed) {
        return prev;
      }
      if (selectedModuleId === moduleId) {
        const linear = flattenModules(result.modules);
        setSelectedModuleId(linear[0]?.id ?? null);
        setInteractionMode("modules-list");
      }
      return result.modules;
    });
  }, [selectedModuleId]);

  const handleMoveModule = useCallback((moduleId: string, direction: -1 | 1) => {
    setModules((prev) => {
      const result = moveModuleWithinList(prev, moduleId, direction);
      return result.moved ? result.modules : prev;
    });
  }, []);

  const handleChecklistDraftChange = useCallback((moduleId: string, value: string) => {
    setModules((prev) => {
      const result = updateModuleTree(prev, moduleId, (module) => {
        if (module.kind !== "checklist") return module;
        return { ...module, draft: value };
      });
      return result.changed ? result.modules : prev;
    });
  }, []);

  const handleChecklistAddItem = useCallback((moduleId: string) => {
    setModules((prev) => {
      const result = updateModuleTree(prev, moduleId, (module) => {
        if (module.kind !== "checklist") return module;
        const draft = (module.draft ?? "").trim();
        if (!draft) return module;
        const nextItem: ChecklistItem = { id: generateId(), label: draft, checked: false };
        return {
          ...module,
          config: { items: [...module.config.items, nextItem] },
          draft: "",
        };
      });
      return result.changed ? result.modules : prev;
    });
  }, []);

  const handleChecklistToggleItem = useCallback((moduleId: string, itemId: string) => {
    setModules((prev) => {
      const result = updateModuleTree(prev, moduleId, (module) => {
        if (module.kind !== "checklist") return module;
        return {
          ...module,
          config: {
            items: module.config.items.map((item) =>
              item.id === itemId ? { ...item, checked: !item.checked } : item,
            ),
          },
        };
      });
      return result.changed ? result.modules : prev;
    });
  }, []);

  const handleChecklistRemoveItem = useCallback((moduleId: string, itemId: string) => {
    setModules((prev) => {
      const result = updateModuleTree(prev, moduleId, (module) => {
        if (module.kind !== "checklist") return module;
        return {
          ...module,
          config: {
            items: module.config.items.filter((item) => item.id !== itemId),
          },
        };
      });
      return result.changed ? result.modules : prev;
    });
  }, []);

  const handleTextareaChange = useCallback((moduleId: string, value: string) => {
    setModules((prev) => {
      const result = updateModuleTree(prev, moduleId, (module) => {
        if (module.kind !== "textarea") return module;
        return {
          ...module,
          config: { content: value },
        };
      });
      return result.changed ? result.modules : prev;
    });
  }, []);

  const handleFileContextDraftChange = useCallback((moduleId: string, value: string) => {
    setModules((prev) => {
      const result = updateModuleTree(prev, moduleId, (module) => {
        if (module.kind !== "fileContext") return module;
        return { ...module, draft: value };
      });
      return result.changed ? result.modules : prev;
    });
  }, []);

  const handleFileContextAddLink = useCallback((moduleId: string) => {
    setModules((prev) => {
      const result = updateModuleTree(prev, moduleId, (module) => {
        if (module.kind !== "fileContext") return module;
        const alias = (module.draft ?? "").trim();
        if (!alias || module.config.files.includes(alias)) {
          return { ...module, draft: "" };
        }
        return {
          ...module,
          config: { files: [...module.config.files, alias] },
          draft: "",
        };
      });
      return result.changed ? result.modules : prev;
    });
  }, []);

  const handleFileContextRemoveLink = useCallback((moduleId: string, alias: string) => {
    setModules((prev) => {
      const result = updateModuleTree(prev, moduleId, (module) => {
        if (module.kind !== "fileContext") return module;
        return {
          ...module,
          config: {
            files: module.config.files.filter((entry) => entry !== alias),
          },
        };
      });
      return result.changed ? result.modules : prev;
    });
  }, []);

  const handleSaveTemplate = useCallback(async () => {
    if (!card || !projectId) return;
    try {
      const response = await fetch("/api/card-templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          templateName: title?.trim() || card.id,
          projectId,
          boardId,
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
  }, [boardId, card, finalMarkdown, modules, projectId, title]);

  useEffect(() => {
    // Si le dialog n'est pas ouvert ou qu'on n'a pas le contexte complet,
    // on reset les handlers et on repasse en contexte board si possible.
    if (!open || !card || !projectId) {
      registerCardActionHandlers(null);
      if (boardId && projectId) {
        setCommandBoardContext(projectId, boardId);
      }
      return;
    }
  
    // Contexte card pour le Command Center
    if (boardId) {
      setCommandCardContext(projectId, boardId, card.id);
    }
  
    // On construit l'objet handlers exposé au Command Center
    const handlers: CardActionHandlers = {
      isInsideModule: interactionMode === "inside-module",
      isMetadataVisible: showMetadata,
  
      // À adapter si tu as déjà une fonction dédiée
      toggleInsideModule: () => {
        // Exemple : si tu as un setInteractionMode dans ton composant,
        // remplace ce bloc par ton vrai toggle.
        // setInteractionMode((prev) =>
        //   prev === "inside-module" ? "list" : "inside-module"
        // );
        console.warn("[CardDialog] toggleInsideModule non implémenté");
      },
  
      addChecklist: handleAddChecklistModule,
      addMeetingNotes: handleAddMeetingNotesModule,
      addTextarea: handleAddTextareaModule,
      addFileContext: handleAddFileContextModule,
  
      // Pareil : à brancher sur ta vraie logique d’affichage des métadatas
      toggleMetadata: () => {
        // Exemple :
        // setShowMetadata((prev) => !prev);
        console.warn("[CardDialog] toggleMetadata non implémenté");
      },
  
      saveTemplate: handleSaveTemplate,
    };
  
    // On enregistre les handlers pour le Command Center
    registerCardActionHandlers(handlers);
  
    // Cleanup : on reset les handlers et on repasse en contexte board
    return () => {
      registerCardActionHandlers(null);
      if (boardId && projectId) {
        setCommandBoardContext(projectId, boardId);
      }
    };
  }, [
    boardId,
    card,
    handleAddChecklistModule,
    handleAddFileContextModule,
    handleAddMeetingNotesModule,
    handleAddTextareaModule,
    handleSaveTemplate,
    interactionMode,
    open,
    projectId,
    registerCardActionHandlers,
    setCommandBoardContext,
    setCommandCardContext,
    showMetadata,
  ]);
  

  const renderChecklistItems = useCallback(
    (module: ChecklistModule) => (
      <div className="mt-3 space-y-2">
        {module.config.items.length === 0 ? (
          <p className="text-xs text-muted-foreground">Checklist vide.</p>
        ) : (
          module.config.items.map((item) => (
            <div key={item.id} className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={item.checked}
                onCheckedChange={() => handleChecklistToggleItem(module.id, item.id)}
              />
              <span className="flex-1">{item.label}</span>
              <button
                type="button"
                className="text-xs text-muted-foreground hover:text-destructive"
                onClick={() => handleChecklistRemoveItem(module.id, item.id)}
              >
                Supprimer
              </button>
            </div>
          ))
        )}
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            className="flex-1 rounded border px-3 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
            placeholder="Nouvel item"
            value={module.draft ?? ""}
            onChange={(event) => handleChecklistDraftChange(module.id, event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                handleChecklistAddItem(module.id);
              }
            }}
            disabled={disabled}
          />
          <button
            type="button"
            className="rounded bg-primary px-3 py-1 text-sm font-medium text-primary-foreground disabled:opacity-50"
            onClick={() => handleChecklistAddItem(module.id)}
            disabled={disabled}
          >
            Ajouter
          </button>
        </div>
      </div>
    ),
    [disabled, handleChecklistAddItem, handleChecklistDraftChange, handleChecklistRemoveItem, handleChecklistToggleItem],
  );

  const renderFileContextLinks = useCallback(
    (module: FileContextModule) => (
      <div className="mt-3 space-y-2">
        {module.config.files.length === 0 ? (
          <p className="text-xs text-muted-foreground">Aucun fichier lié.</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {module.config.files.map((file) => (
              <li key={file} className="flex items-center justify-between gap-2 rounded border px-2 py-1">
                <span className="font-mono text-xs">{file}</span>
                <button
                  type="button"
                  className="text-xs text-muted-foreground hover:text-destructive"
                  onClick={() => handleFileContextRemoveLink(module.id, file)}
                >
                  Retirer
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            className="flex-1 rounded border px-3 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
            placeholder="@app/board/page.tsx"
            value={module.draft ?? ""}
            onChange={(event) => handleFileContextDraftChange(module.id, event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                handleFileContextAddLink(module.id);
              }
            }}
            disabled={disabled}
          />
          <button
            type="button"
            className="rounded bg-primary px-3 py-1 text-sm font-medium text-primary-foreground disabled:opacity-50"
            onClick={() => handleFileContextAddLink(module.id)}
            disabled={disabled}
          >
            Ajouter
          </button>
        </div>
      </div>
    ),
    [disabled, handleFileContextAddLink, handleFileContextDraftChange, handleFileContextRemoveLink],
  );

  const handleModuleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>, moduleId: string) => {
      if (interactionMode !== "modules-list") return;
      const flat = flattenModules(modules);
      const currentIndex = flat.findIndex((mod) => mod.id === moduleId);
      if (currentIndex === -1) return;

      if (event.key === "ArrowDown") {
        event.preventDefault();
        const next = flat[Math.min(flat.length - 1, currentIndex + 1)];
        if (next) {
          setSelectedModuleId(next.id);
        }
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        const prev = flat[Math.max(0, currentIndex - 1)];
        if (prev) {
          setSelectedModuleId(prev.id);
        }
      } else if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        enterModuleInteraction(moduleId);
      } else if (event.key === "Delete") {
        event.preventDefault();
        handleRemoveModule(moduleId);
      }
    },
    [enterModuleInteraction, handleRemoveModule, interactionMode, modules],
  );

  const renderModuleTree = useCallback(
    (items: Module[], depth = 0): JSX.Element[] => {
      return items.map((module) => (
        <div
          key={module.id}
          className="rounded border bg-background/80 p-3 shadow-sm"
          style={{ marginLeft: depth * 12 }}
          id={`card-module-${module.id}`}
          ref={(node) => {
            if (node) {
              moduleRefs.current.set(module.id, node);
            } else {
              moduleRefs.current.delete(module.id);
            }
          }}
          tabIndex={selectedModuleId === module.id ? 0 : -1}
          role="option"
          aria-selected={selectedModuleId === module.id}
          onClick={() => {
            setSelectedModuleId(module.id);
            setInteractionMode("modules-list");
          }}
          onFocus={() => {
            setSelectedModuleId(module.id);
          }}
          onKeyDown={(event) => handleModuleKeyDown(event, module.id)}
          onKeyDownCapture={(event) => {
            if (interactionMode !== "inside-module") {
              return;
            }
            if (event.key === "Escape") {
              event.preventDefault();
              exitModuleInteraction();
              return;
            }
            if (event.key === "ArrowUp" || event.key === "ArrowDown") {
              event.preventDefault();
              const direction = event.key === "ArrowUp" ? -1 : 1;
              handleMoveModule(module.id, direction);
              requestAnimationFrame(() => {
                if (!focusFirstInteractiveElement(module.id)) {
                  focusModuleContainer(module.id);
                }
              });
              return;
            }
            if (event.key === "Tab") {
              const container = moduleRefs.current.get(module.id);
              if (!container) return;
              const focusables = Array.from(
                container.querySelectorAll<HTMLElement>("input, textarea, button, select, [contenteditable='true'], [tabindex]"),
              ).filter((el) => !el.hasAttribute("disabled") && el.tabIndex !== -1);
              if (focusables.length === 0) {
                event.preventDefault();
                exitModuleInteraction();
                return;
              }
              const first = focusables[0];
              const last = focusables[focusables.length - 1];
              const active = document.activeElement;
              if (!event.shiftKey && active === last) {
                event.preventDefault();
                exitModuleInteraction();
              } else if (event.shiftKey && active === first) {
                event.preventDefault();
                exitModuleInteraction();
              }
            }
          }}
          draggable={selectedModuleId === module.id}
          onDragStart={() => handleModuleDragStart(module.id)}
          onDragOver={(event) => handleModuleDragOver(event, module.id)}
          onDrop={(event) => {
            event.preventDefault();
            handleModuleDrop(module.id);
          }}
          onDragEnd={handleModuleDragEnd}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-semibold">{module.section}</p>
              <p className="text-xs uppercase text-muted-foreground">
                {MODULE_TYPE_LABELS[module.kind] ?? module.kind}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex overflow-hidden rounded border text-xs">
                <button
                  type="button"
                  className="px-1 text-muted-foreground hover:text-primary"
                  onClick={() => handleMoveModule(module.id, -1)}
                >
                  ↑
                </button>
                <div className="h-4 w-px bg-border" />
                <button
                  type="button"
                  className="px-1 text-muted-foreground hover:text-primary"
                  onClick={() => handleMoveModule(module.id, 1)}
                >
                  ↓
                </button>
              </div>
              <button
                type="button"
                className="text-xs text-muted-foreground hover:text-destructive"
                onClick={() => handleRemoveModule(module.id)}
              >
                Supprimer
              </button>
            </div>
          </div>

          {module.kind === "checklist" && renderChecklistItems(module)}

          {module.kind === "textarea" && (
            <div className="mt-3">
              <textarea
                className="min-h-[140px] w-full rounded border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                placeholder="Ajoute du contenu..."
                value={module.config.content}
                onChange={(event) => handleTextareaChange(module.id, event.target.value)}
                disabled={disabled}
              />
            </div>
          )}

          {module.kind === "fileContext" && renderFileContextLinks(module)}

          {module.kind === "notesGroup" && module.children?.length > 0 && (
            <div className="mt-3 space-y-3 border-l pl-3">
              {renderModuleTree(module.children, depth + 1)}
            </div>
          )}
        </div>
      ));
    },
    [
      disabled,
      exitModuleInteraction,
      focusFirstInteractiveElement,
      focusModuleContainer,
      handleModuleKeyDown,
      handleModuleDragEnd,
      handleModuleDragOver,
      handleModuleDragStart,
      handleModuleDrop,
      handleMoveModule,
      handleRemoveModule,
      handleTextareaChange,
      interactionMode,
      renderChecklistItems,
      renderFileContextLinks,
      selectedModuleId,
    ],
  );

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 bg-black/50" />
        <DialogPrimitive.Content className="fixed left-1/2 top-1/2 z-50 h-[90vh] w-full max-w-5xl -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-lg border bg-background shadow-xl">
          <div className="flex h-full flex-col">
            <header className="border-b px-6 py-4">
              {card ? (
                <div className="space-y-1">
                  <div className="flex items-center gap-3 text-xs uppercase tracking-wide text-muted-foreground">
                    <span className="rounded bg-primary/10 px-2 py-1 text-primary">
                      {typeof card.yaml?.type === "string" ? card.yaml.type : "—"}
                    </span>
                    <span className="font-mono text-[11px] text-muted-foreground">{card.id}</span>
                  </div>
                  <div className="flex flex-col gap-1">
                    {isEditingTitle ? (
                      <input
                        ref={titleInputRef}
                        type="text"
                        className="w-full rounded-md border px-3 py-2 text-lg font-semibold focus:outline-none focus:ring-2 focus:ring-primary"
                        placeholder="Titre de la carte"
                        value={title}
                        onChange={(event) => setTitle(event.target.value)}
                        disabled={!card}
                        onBlur={() => setIsEditingTitle(false)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            setIsEditingTitle(false);
                          }
                        }}
                      />
                    ) : (
                      <button
                        type="button"
                        className="w-full rounded-md border border-transparent bg-transparent px-3 py-2 text-left text-lg font-semibold text-foreground hover:border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        onClick={() => card && setIsEditingTitle(true)}
                        disabled={!card}
                      >
                        {title?.trim() || "Titre de la carte"}
                      </button>
                    )}
                    <p className="font-mono text-xs text-muted-foreground">{card.path}</p>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">Sélectionne une carte pour démarrer.</p>
              )}
            </header>

            <div className="flex-1 overflow-y-auto px-6 py-4">
              {error && (
                <p className="mb-4 rounded border border-destructive bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {error}
                </p>
              )}

              <div className="flex flex-col gap-6 lg:flex-row">
                <ModulesPanel
                  modules={modules}
                  selectedModuleId={selectedModuleId}
                  interactionMode={interactionMode}
                  renderModuleTree={renderModuleTree}
                />

                <ActionsPanel
                  disabled={disabled}
                  interactionMode={interactionMode}
                  showMetadata={showMetadata}
                  onToggleMetadata={() => setShowMetadata((prev) => !prev)}
                  onToggleMode={(nextMode) => {
                    setInteractionMode(nextMode);
                    if (nextMode === "modules-list") {
                      focusModuleContainer(selectedModuleId);
                    } else if (selectedModuleId) {
                      focusFirstInteractiveElement(selectedModuleId);
                    }
                  }}
                  onAddChecklist={handleAddChecklistModule}
                  onAddMeetingNotes={handleAddMeetingNotesModule}
                  onAddTextarea={handleAddTextareaModule}
                  onAddFileContext={handleAddFileContextModule}
                  metadataPreview={metadataPreview}
                />
              </div>
            </div>

            <footer className="flex flex-col gap-2 border-t px-6 py-4 sm:flex-row sm:justify-end">
              <DialogPrimitive.Close asChild>
                <button
                  type="button"
                  className="rounded border px-4 py-2 text-sm"
                  onClick={() => onOpenChange(false)}
                >
                  Annuler
                </button>
              </DialogPrimitive.Close>
              <button
                type="button"
                className="rounded bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
                onClick={handleSave}
                disabled={disabled}
              >
                {isSaving ? "Enregistrement…" : "Enregistrer"}
              </button>
            </footer>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
type ModulesPanelProps = {
  modules: Module[];
  selectedModuleId: string | null;
  interactionMode: InteractionMode;
  renderModuleTree: (modules: Module[], depth?: number) => JSX.Element[];
};

function ModulesPanel({ modules, selectedModuleId, interactionMode, renderModuleTree }: ModulesPanelProps) {
  return (
    <section className="flex-1 space-y-4">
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
          data-mode={interactionMode}
        >
          {modules.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Aucun module pour l’instant. Utilise les actions à droite pour en ajouter.
            </p>
          ) : (
            renderModuleTree(modules)
          )}
        </div>
      </div>
    </section>
  );
}

type ActionsPanelProps = {
  disabled: boolean;
  interactionMode: InteractionMode;
  showMetadata: boolean;
  metadataPreview: string;
  onToggleMode: (mode: InteractionMode) => void;
  onAddChecklist: () => void;
  onAddMeetingNotes: () => void;
  onAddTextarea: () => void;
  onAddFileContext: () => void;
  onToggleMetadata: () => void;
};

function ActionsPanel({
  disabled,
  interactionMode,
  showMetadata,
  metadataPreview,
  onToggleMode,
  onAddChecklist,
  onAddMeetingNotes,
  onAddTextarea,
  onAddFileContext,
  onToggleMetadata,
}: ActionsPanelProps) {
  return (
    <aside className="lg:w-72 lg:shrink-0">
      <div className="rounded border bg-muted/30 p-4">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Actions (style Trello)
        </h3>
        <div
          className="mt-3 flex items-center gap-2 rounded border bg-background/70 px-3 py-2 text-xs"
          title={
            interactionMode === "inside-module"
              ? "Mode inside-module actif: Tab navigue dans le module, Échap pour revenir"
              : "Mode navigation: flèches pour changer de module, Entrée pour entrer"
          }
        >
          <Checkbox
            id="mode-indicator"
            checked={interactionMode === "inside-module"}
            onCheckedChange={(checked) =>
              onToggleMode(checked ? "inside-module" : "modules-list")
            }
          />
          <label htmlFor="mode-indicator" className="text-muted-foreground">
            Mode inside-module
          </label>
        </div>
        <div className="mt-3 flex flex-col gap-2">
          <button
            type="button"
            className="rounded border bg-background px-3 py-2 text-sm font-medium transition hover:bg-muted"
            disabled={disabled}
            onClick={onAddChecklist}
          >
            Ajouter une checklist
          </button>
          <button
            type="button"
            className="rounded border bg-background px-3 py-2 text-sm font-medium transition hover:bg-muted"
            disabled={disabled}
            onClick={onAddMeetingNotes}
          >
            Ajouter des meeting notes
          </button>
          <button
            type="button"
            className="rounded border bg-background px-3 py-2 text-sm font-medium transition hover:bg-muted"
            disabled={disabled}
            onClick={onAddTextarea}
          >
            Ajouter un textarea
          </button>
          <button
            type="button"
            className="rounded border bg-background px-3 py-2 text-sm font-medium transition hover:bg-muted"
            disabled={disabled}
            onClick={onAddFileContext}
          >
            Ajouter un contexte fichier
          </button>
          <button
            type="button"
            className="rounded border bg-background px-3 py-2 text-sm font-medium transition hover:bg-muted"
            onClick={onToggleMetadata}
          >
            {showMetadata ? "Masquer YAML / _sys" : "Afficher YAML / _sys"}
          </button>
        </div>
      </div>

      {showMetadata && (
        <div className="mt-4 rounded border bg-muted/20 p-3">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Prévisualisation YAML
          </h4>
          <pre className="mt-2 max-h-[240px] overflow-y-auto rounded border bg-background/70 px-3 py-2 text-xs">
            {metadataPreview}
          </pre>
        </div>
      )}
    </aside>
  );
}
