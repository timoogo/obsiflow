import type { BoardDTO } from "@/lib/vault/types";

export type Card = BoardDTO["cards"][string];

export type ModuleKind =
  | "checklist"
  | "textarea"
  | "fileContext"
  | "notesGroup"
  | "date";

export type ChecklistItem = {
  id: string;
  label: string;
  checked: boolean;
  children?: ChecklistItem[];
};

export type ChecklistModule = {
  id: string;
  kind: "checklist";
  section: string;
  children?: Module[];
  config: {
    items: ChecklistItem[];
  };
  draft?: string;
};

export type TextareaModule = {
  id: string;
  kind: "textarea";
  section: string;
  children?: Module[];
  config: {
    content: string;
  };
};

export type FileContextEntry = {
  id: string;
  path: string;
  label: string;
  contextFileId: string;
};

export type FileContextModule = {
  id: string;
  kind: "fileContext";
  section: string;
  children?: Module[];
  config: {
    files: FileContextEntry[];
  };
};

export type DateType = "due" | "milestone" | "scheduled" | "range";

export type DateModuleConfig =
  | {
      dateType: "range";
      from?: string;
      to?: string;
      label?: string;
    }
  | {
      dateType: "due" | "milestone" | "scheduled";
      date?: string;
      time?: string;
      label?: string;
    };

export type DateModule = {
  id: string;
  kind: "date";
  section: string;
  children?: Module[];
  config: DateModuleConfig;
};

export type NotesGroupModule = {
  id: string;
  kind: "notesGroup";
  section: string;
  children: Module[];
  config?: Record<string, never>;
};

export type Module =
  | ChecklistModule
  | TextareaModule
  | FileContextModule
  | DateModule
  | NotesGroupModule;

export type SerializedModule = {
  id: string;
  kind: ModuleKind;
  section: string;
  config?: Record<string, unknown>;
  children?: SerializedModule[];
};

export type MarkdownSection = {
  title: string;
  content: string;
};

export const DEFAULT_SECTION_BY_KIND: Record<ModuleKind, string> = {
  checklist: "Checklist",
  textarea: "Notes",
  fileContext: "Contextes Fichiers",
  notesGroup: "Notes",
  date: "Dates",
};

export const MODULE_TYPE_LABELS: Record<ModuleKind, string> = {
  checklist: "Checklist",
  textarea: "Textarea",
  fileContext: "Contexte fichier",
  notesGroup: "Bloc composé",
  date: "Date",
};

export const HEADING_REGEX = /^##\s+(.+)$/;

export const generateId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2, 9);

export function createFileContextEntry(initial?: Partial<FileContextEntry>): FileContextEntry {
  const id =
    typeof initial?.id === "string" && initial.id.trim().length > 0
      ? initial.id
      : generateId();
  const path = typeof initial?.path === "string" ? initial.path : "";
  const label =
    typeof initial?.label === "string" ? initial.label : "";
  const contextFileId =
    typeof initial?.contextFileId === "string" && initial.contextFileId.trim().length > 0
      ? initial.contextFileId
      : generateId();

  return {
    id,
    path,
    label,
    contextFileId,
  };
}

function normalizeFileContextEntries(rawEntries: unknown): FileContextEntry[] {
  if (!Array.isArray(rawEntries)) {
    return [];
  }

  const entries: FileContextEntry[] = [];
  rawEntries.forEach((raw) => {
    if (typeof raw === "string") {
      entries.push(
        createFileContextEntry({
          path: raw,
        }),
      );
      return;
    }
    if (!raw || typeof raw !== "object") {
      return;
    }
    const candidate = raw as {
      id?: unknown;
      path?: unknown;
      label?: unknown;
      contextFileId?: unknown;
    };
    const path =
      typeof candidate.path === "string" ? candidate.path : "";
    const label = typeof candidate.label === "string" ? candidate.label : "";
    const contextFileId =
      typeof candidate.contextFileId === "string" && candidate.contextFileId.trim().length > 0
        ? candidate.contextFileId
        : undefined;
    const id =
      typeof candidate.id === "string" && candidate.id.trim().length > 0
        ? candidate.id
        : undefined;
    entries.push(
      createFileContextEntry({
        id,
        path,
        label,
        contextFileId,
      }),
    );
  });
  return entries;
}

export function splitMarkdownSections(markdown: string): MarkdownSection[] {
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

export function buildSectionQueues(sections: MarkdownSection[]) {
  const map = new Map<string, MarkdownSection[]>();
  sections.forEach((section) => {
    const key = section.title.trim();
    const bucket = map.get(key) ?? [];
    bucket.push(section);
    map.set(key, bucket);
  });
  return map;
}

export function consumeSection(
  queues: Map<string, MarkdownSection[]>,
  title: string,
): MarkdownSection | undefined {
  const key = title.trim();
  const bucket = queues.get(key);
  if (!bucket || bucket.length === 0) return undefined;
  return bucket.shift();
}

export function parseChecklistItemsFromMarkdown(content: string): ChecklistItem[] {
  const root: { children: ChecklistItem[] } = { children: [] };
  type StackEntry = { depth: number; node: { children?: ChecklistItem[] } };
  const stack: StackEntry[] = [{ depth: -1, node: root }];

  const normalizedLines = content.split(/\r?\n/);
  for (const line of normalizedLines) {
    const match = line.match(/^(\s*)- \[( |x|X)\]\s*(.+)$/);
    if (!match) continue;
    const [, indent, state, label] = match;
    const spaceCount = indent.replace(/\t/g, "  ").length;
    const depth = Math.floor(spaceCount / 2);

    while (stack.length > 1 && stack[stack.length - 1].depth >= depth) {
      stack.pop();
    }

    const parent = stack[stack.length - 1];
    if (!parent.node.children) {
      parent.node.children = [];
    }

    const item: ChecklistItem = {
      id: generateId(),
      label: label.trim(),
      checked: state.trim().toLowerCase() === "x",
    };

    parent.node.children.push(item);
    stack.push({ depth, node: item });
  }

  return root.children ?? [];
}

export function parseFileListFromMarkdown(content: string): FileContextEntry[] {
  return content
    .split(/\r?\n/)
    .map((line) => line.replace(/^[-*]\s*/, "").trim())
    .filter(Boolean)
    .map((path) => createFileContextEntry({ path }));
}

export function renderChecklistMarkdown(
  items: ChecklistItem[],
  indent = 0,
): string {
  if (!items.length) return "";

  const lines: string[] = [];
  const prefix = " ".repeat(indent);

  for (const item of items) {
    lines.push(`${prefix}- [${item.checked ? "x" : " "}] ${item.label}`);
    if (item.children?.length) {
      const childContent = renderChecklistMarkdown(item.children, indent + 2);
      if (childContent) {
        lines.push(childContent);
      }
    }
  }

  return lines.join("\n");
}

export function renderTextareaMarkdown(content: string): string {
  return content.trim();
}

export function renderContextFileSections(files: FileContextEntry[]): string[] {
  return files
    .map((file) => {
      const label = file.label.trim() || file.path.trim() || "Context File";
      const contextId = file.contextFileId || file.id;
      if (!contextId) {
        return null;
      }
      return [`## Context File ${label}`, `![[${contextId}.md]]`].join("\n");
    })
    .filter((section): section is string => Boolean(section));
}

const DATE_TYPE_LABELS: Record<DateType, string> = {
  due: "Échéance",
  milestone: "Jalon",
  scheduled: "Planifié",
  range: "Période",
};

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

function formatIsoDateForDisplay(value?: string): string {
  if (!value || !ISO_DATE_REGEX.test(value)) {
    return value ?? "";
  }
  const [year, month, day] = value.split("-");
  return [day, month, year].join("/");
}

export function isModuleKind(value: unknown): value is ModuleKind {
  return (
    value === "checklist" ||
    value === "textarea" ||
    value === "fileContext" ||
    value === "notesGroup" ||
    value === "date"
  );
}

export function normalizeSection(section: unknown, kind: ModuleKind): string {
  if (typeof section === "string" && section.trim().length > 0) {
    return section.trim();
  }
  return DEFAULT_SECTION_BY_KIND[kind];
}

export function normalizeChecklistItems(
  raw: unknown,
  fallback: ChecklistItem[] = [],
): ChecklistItem[] {
  if (!Array.isArray(raw)) return fallback;

  return raw
    .map((item) => {
      if (!item || typeof item !== "object") return null;

      const rawLabel = (item as { label?: unknown }).label;
      const label = typeof rawLabel === "string" ? rawLabel.trim() : "";
      if (!label) return null;

      const rawId = (item as { id?: unknown }).id;
      const id =
        typeof rawId === "string" && rawId.trim().length > 0
          ? rawId
          : generateId();

      const checked = Boolean((item as { checked?: unknown }).checked);

      const rawChildren = (item as { children?: unknown }).children;
      const children = Array.isArray(rawChildren)
        ? normalizeChecklistItems(rawChildren, [])
        : [];

      return {
        id,
        label,
        checked,
        ...(children.length ? { children } : {}),
      };
    })
    .filter((item): item is ChecklistItem => item !== null);
}

function resolveRawConfig(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== "object") {
    return {};
  }
  const config = (raw as { config?: unknown }).config;
  if (config && typeof config === "object") {
    return config as Record<string, unknown>;
  }
  const props = (raw as { props?: unknown }).props;
  if (props && typeof props === "object") {
    return props as Record<string, unknown>;
  }
  return {};
}

function normalizeModuleConfig(
  kind: ModuleKind,
  rawConfig: Record<string, unknown>,
):
  | ChecklistModule["config"]
  | TextareaModule["config"]
  | FileContextModule["config"]
  | DateModule["config"]
  | NotesGroupModule["config"] {
  if (kind === "checklist") {
    return {
      items: normalizeChecklistItems((rawConfig as { items?: unknown }).items, []),
    } satisfies ChecklistModule["config"];
  }
  if (kind === "textarea") {
    const content =
      typeof (rawConfig as { content?: unknown }).content === "string"
        ? (rawConfig as { content: string }).content
        : "";
    return {
      content,
    } satisfies TextareaModule["config"];
  }
  if (kind === "fileContext") {
    const filesRaw = (rawConfig as { files?: unknown }).files;
    return {
      files: normalizeFileContextEntries(filesRaw),
    } satisfies FileContextModule["config"];
  }
  if (kind === "date") {
    const rawDateType = (rawConfig as { dateType?: unknown }).dateType;
    const dateType: DateType =
      rawDateType === "due" ||
      rawDateType === "milestone" ||
      rawDateType === "scheduled" ||
      rawDateType === "range"
        ? rawDateType
        : "due";
    const rawLabel = (rawConfig as { label?: unknown }).label;
    const label =
      typeof rawLabel === "string" && rawLabel.trim().length > 0
        ? rawLabel.trim()
        : undefined;

    if (dateType === "range") {
      const rawFrom = (rawConfig as { from?: unknown }).from;
      const rawTo = (rawConfig as { to?: unknown }).to;
      const from = typeof rawFrom === "string" && ISO_DATE_REGEX.test(rawFrom)
        ? rawFrom
        : undefined;
      const to = typeof rawTo === "string" && ISO_DATE_REGEX.test(rawTo)
        ? rawTo
        : undefined;
      return {
        dateType,
        from,
        to,
        ...(label ? { label } : {}),
      } satisfies DateModule["config"];
    }

    const rawDate = (rawConfig as { date?: unknown }).date;
    const rawTime = (rawConfig as { time?: unknown }).time;
    const date = typeof rawDate === "string" && ISO_DATE_REGEX.test(rawDate)
      ? rawDate
      : undefined;
    const time = typeof rawTime === "string" && TIME_REGEX.test(rawTime)
      ? rawTime
      : undefined;
    return {
      dateType,
      date,
      ...(time ? { time } : {}),
      ...(label ? { label } : {}),
    } satisfies DateModule["config"];
  }
  return {} satisfies NotesGroupModule["config"];
}

export function normalizeModuleFromYaml(raw: unknown): Module {
  const fallbackKind: ModuleKind = "textarea";
  if (!raw || typeof raw !== "object") {
    return createTextareaModule();
  }

  const rawKind = (raw as { kind?: unknown }).kind;
  const rawModuleType = (raw as { moduleType?: unknown }).moduleType;
  const kind = isModuleKind(rawKind)
    ? (rawKind as ModuleKind)
    : isModuleKind(rawModuleType)
      ? (rawModuleType as ModuleKind)
      : fallbackKind;
  const id =
    typeof (raw as { id?: unknown }).id === "string" && (raw as { id: string }).id.trim()
      ? (raw as { id: string }).id
      : generateId();
  const section = normalizeSection((raw as { section?: unknown }).section, kind);
  const baseChildren = Array.isArray((raw as { children?: unknown }).children)
    ? (raw as { children: unknown[] }).children
    : [];
  const rawConfig = resolveRawConfig(raw);

  if (kind === "checklist") {
    const config = normalizeModuleConfig(kind, rawConfig);
    return {
      id,
      kind,
      section,
      config,
      draft: "",
      children: baseChildren.map((child) => normalizeModuleFromYaml(child)),
    };
  }
  if (kind === "textarea") {
    const config = normalizeModuleConfig(kind, rawConfig);
    return {
      id,
      kind,
      section,
      config,
      children: baseChildren.map((child) => normalizeModuleFromYaml(child)),
    };
  }
  if (kind === "fileContext") {
    const config = normalizeModuleConfig(kind, rawConfig);
    return {
      id,
      kind,
      section,
      config,
      children: baseChildren.map((child) => normalizeModuleFromYaml(child)),
    };
  }
  if (kind === "date") {
    const config = normalizeModuleConfig(kind, rawConfig);
    return {
      id,
      kind,
      section,
      config,
      children: baseChildren.map((child) => normalizeModuleFromYaml(child)),
    };
  }
  return {
    id,
    kind: "notesGroup",
    section,
    config: normalizeModuleConfig(kind, rawConfig),
    children: baseChildren.map((child) => normalizeModuleFromYaml(child)),
  };
}

export function attachSectionsToModules(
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

export function inferModulesFromMarkdown(markdown: string): Module[] {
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

export function parseModulesFromCard(card: Card | null): Module[] {
  if (!card) return [];
  const markdown = card.content ?? "";
  const sections = splitMarkdownSections(markdown);
  const sectionQueues = buildSectionQueues(sections);
  const rawModules = Array.isArray((card.yaml as { modules?: unknown })?.modules)
    ? (card.yaml as { modules: unknown[] }).modules
    : [];

  if (rawModules.length === 0) {
    return inferModulesFromMarkdown(markdown);
  }

  const normalized = rawModules.map((raw) => normalizeModuleFromYaml(raw));
  return attachSectionsToModules(normalized, sectionQueues);
}

export function serializeModulesForYaml(modules: Module[]): SerializedModule[] {
  const serializeChecklistItems = (items: ChecklistItem[]): unknown[] =>
    items.map((item) => {
      const result: Record<string, unknown> = {
        id: item.id,
        label: item.label,
        checked: item.checked,
      };
      if (item.children?.length) {
        result.children = serializeChecklistItems(item.children);
      }
      return result;
    });

  return modules.map((module) => {
    const base: SerializedModule = {
      id: module.id,
      kind: module.kind,
      section: module.section,
    };

    if (module.kind === "checklist") {
      base.config = {
        items: serializeChecklistItems(module.config.items),
      };
    } else if (module.kind === "textarea") {
      base.config = {
        content: module.config.content,
      };
    } else if (module.kind === "fileContext") {
      const files = module.config.files
        .filter((file) => file.path.trim() || file.label.trim())
        .map((file) => {
          const entry: Record<string, string> = {
            id: file.id,
            contextFileId: file.contextFileId,
          };
          if (file.path.trim()) {
            entry.path = file.path.trim();
          }
          if (file.label.trim()) {
            entry.label = file.label.trim();
          }
          return entry;
        });
      base.config = {
        files,
      };
    } else if (module.kind === "date") {
      const label =
        typeof module.config.label === "string"
          ? module.config.label.trim()
          : "";
      if (module.config.dateType === "range") {
        base.config = {
          dateType: module.config.dateType,
          from: module.config.from,
          to: module.config.to,
          ...(label ? { label } : {}),
        };
      } else {
        base.config = {
          dateType: module.config.dateType,
          date: module.config.date,
          ...(module.config.time ? { time: module.config.time } : {}),
          ...(label ? { label } : {}),
        };
      }
    }

    if (module.children?.length) {
      base.children = serializeModulesForYaml(module.children);
    }

    return base;
  });
}

export function renderModulesToMarkdown(modules: Module[]): string {
  const parts: string[] = [];

  const render = (module: Module) => {
    if (module.kind === "fileContext") {
      const sections = renderContextFileSections(module.config.files);
      if (sections.length > 0) {
        parts.push(...sections);
      }
    } else {
      const sectionTitle = module.section?.trim() || DEFAULT_SECTION_BY_KIND[module.kind];
      parts.push(`## ${sectionTitle}`);

      if (module.kind === "checklist") {
        const content = renderChecklistMarkdown(module.config.items);
        if (content) parts.push(content);
      } else if (module.kind === "textarea") {
        const content = renderTextareaMarkdown(module.config.content);
        if (content) parts.push(content);
      } else if (module.kind === "date") {
        const label =
          typeof module.config.label === "string"
            ? module.config.label.trim()
            : "";
        const lines: string[] = [
          `- Type : ${DATE_TYPE_LABELS[module.config.dateType] ?? module.config.dateType}`,
        ];
        if (module.config.dateType === "range") {
          lines.push(`- Début : ${formatIsoDateForDisplay(module.config.from)}`);
          lines.push(`- Fin : ${formatIsoDateForDisplay(module.config.to)}`);
        } else {
          lines.push(`- Date : ${formatIsoDateForDisplay(module.config.date)}`);
          if (module.config.time) {
            lines.push(`- Heure : ${module.config.time}`);
          }
        }
        if (label) {
          lines.push(`- Nom : ${label}`);
        }
        parts.push(lines.join("\n"));
      }
    }

    if (module.children?.length) {
      module.children.forEach(render);
    }
  };

  modules.forEach(render);

  return parts.join("\n\n").trim();
}

export function createChecklistModule(
  section = DEFAULT_SECTION_BY_KIND.checklist,
  items: ChecklistItem[] = [],
): ChecklistModule {
  return {
    id: generateId(),
    kind: "checklist",
    section,
    config: { items },
    draft: "",
  };
}

export function createTextareaModule(
  section = DEFAULT_SECTION_BY_KIND.textarea,
  content = "",
): TextareaModule {
  return {
    id: generateId(),
    kind: "textarea",
    section,
    config: { content },
  };
}

export function createFileContextModule(
  section = DEFAULT_SECTION_BY_KIND.fileContext,
  files: FileContextEntry[] = [],
): FileContextModule {
  return {
    id: generateId(),
    kind: "fileContext",
    section,
    config: { files },
  };
}

export function createDateModule(
  config: DateModuleConfig,
  section = DEFAULT_SECTION_BY_KIND.date,
): DateModule {
  return {
    id: generateId(),
    kind: "date",
    section,
    config,
  };
}

export function createMeetingNotesModule(): NotesGroupModule {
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

export function sanitizeModules(modules: Module[]): Module[] {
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
