import type { BoardDescriptor } from "@/lib/obsiflow/board.identity";
import { getModuleTemplate } from "./module-registry";
import { loadCardTemplate } from "./card-template-loader";
import type {
  ModulePropSchema,
  RenderedCardTemplate,
  ResolvedModuleInstance,
  TemplateModuleInstance,
  TemplateVariableDefinition,
} from "./types";

const BOARD_MODULE_KIND_VALUES = [
  "checklist",
  "textarea",
  "fileContext",
  "notesGroup",
  "date",
] as const;
type BoardModuleKind = (typeof BOARD_MODULE_KIND_VALUES)[number];
const BOARD_MODULE_KIND_SET = new Set<string>(BOARD_MODULE_KIND_VALUES);
const BOARD_SECTION_DEFAULTS: Record<BoardModuleKind, string> = {
  checklist: "Checklist",
  textarea: "Notes",
  fileContext: "Contextes Fichiers",
  notesGroup: "Notes",
  date: "Dates",
};

function coerceValue(value: unknown, type: TemplateVariableDefinition["type"]) {
  if (type === "number") {
    if (value === undefined || value === null || value === "") return null;
    const next = Number(value);
    if (Number.isNaN(next)) return null;
    return next;
  }
  if (type === "boolean") {
    if (typeof value === "boolean") return value;
    if (typeof value === "string") {
      return ["true", "1", "yes", "on"].includes(value.trim().toLowerCase());
    }
    if (typeof value === "number") {
      return value !== 0;
    }
    return false;
  }
  if (type === "select" || type === "text") {
    if (value === undefined || value === null) return "";
    return String(value);
  }
  return value;
}

function resolveVariableValues(
  definitions: TemplateVariableDefinition[],
  payload: Record<string, unknown>
) {
  const resolved: Record<string, unknown> = {};
  for (const definition of definitions) {
    const provided = payload[definition.id];
    let value =
      provided !== undefined
        ? coerceValue(provided, definition.type)
        : definition.defaultValue ?? null;
    if (
      definition.type === "select" &&
      definition.options &&
      value !== null &&
      value !== undefined
    ) {
      const exists = definition.options.some(
        (option) => option.value === String(value)
      );
      if (!exists) {
        value =
          definition.options.find((option) => option.default)?.value ??
          definition.options[0]?.value ??
          "";
      }
    }
    if (definition.required && (value === null || value === "")) {
      throw new Error(`La variable '${definition.label}' est requise.`);
    }
    resolved[definition.id] = value;
  }
  return resolved;
}

const VARIABLE_REGEX = /{{\s*([a-zA-Z0-9._-]+)\s*}}/g;

function interpolateVariables(template: string, values: Record<string, unknown>) {
  return template.replace(VARIABLE_REGEX, (_, key) => {
    const value = values[key];
    return value === undefined || value === null ? "" : String(value);
  });
}

function replaceModulePlaceholders(
  layout: string,
  modules: { [key: string]: string }
) {
  return layout.replace(/@module\(([^)]+)\)/g, (_, moduleId) => {
    const trimmed = String(moduleId).trim();
    return modules[trimmed] ?? "";
  });
}

function coercePropValue(value: unknown, schema?: ModulePropSchema) {
  if (!schema) return value;
  if (schema.type === "json") {
    return value;
  }
  return coerceValue(value, schema.type as TemplateVariableDefinition["type"]);
}

function renderModulePlaceholder(
  module: TemplateModuleInstance,
  props: Record<string, unknown>
) {
  const serialized = JSON.stringify(props, null, 2);
  return [
    "",
    `<!-- module:${module.id} type:${module.moduleType} -->`,
    "```json",
    serialized,
    "```",
    "",
  ].join("\n");
}

async function resolveModuleInstance(
  module: TemplateModuleInstance,
  values: Record<string, unknown>
) {
  const definition = await getModuleTemplate(module.moduleType);
  if (!definition) {
    throw new Error(`Module '${module.moduleType}' introuvable.`);
  }
  const propsSchema = definition.schema?.props ?? {};
  const propsEntries = Object.entries(module.bindings ?? {});
  const resolvedProps: Record<string, unknown> = {};
  propsEntries.forEach(([key, binding]) => {
    if (typeof binding === "string") {
      resolvedProps[key] = interpolateVariables(binding, values);
    } else {
      resolvedProps[key] = binding;
    }
  });
  Object.entries(propsSchema).forEach(([propKey, schema]) => {
    if (resolvedProps[propKey] === undefined) {
      if (schema.default !== undefined) {
        resolvedProps[propKey] = schema.default;
      } else if (schema.required) {
        throw new Error(
          `La propriété '${propKey}' est requise pour le module '${module.moduleType}'.`
        );
      }
    }
    resolvedProps[propKey] = coercePropValue(resolvedProps[propKey], schema);
  });
  return {
    id: module.id,
    moduleType: module.moduleType,
    props: resolvedProps,
    definition,
  };
}

function isBoardModuleKind(value: unknown): value is BoardModuleKind {
  return typeof value === "string" && BOARD_MODULE_KIND_SET.has(value);
}

function sanitizeBoardModuleConfig(
  kind: BoardModuleKind,
  props: Record<string, unknown>
) {
  const config = { ...props };
  delete (config as { section?: unknown }).section;
  if (kind === "checklist") {
    const items = Array.isArray((config as { items?: unknown }).items)
      ? ((config as { items: unknown[] }).items)
      : [];
    (config as { items: unknown[] }).items = items;
  } else if (kind === "textarea") {
    const content =
      typeof (config as { content?: unknown }).content === "string"
        ? ((config as { content: string }).content)
        : "";
    (config as { content: string }).content = content;
  } else if (kind === "fileContext") {
    const filesRaw = (config as { files?: unknown }).files;
    const files = Array.isArray(filesRaw)
      ? (filesRaw as unknown[]).filter(
          (entry): entry is string => typeof entry === "string" && entry.trim().length > 0
        )
      : [];
    (config as { files: string[] }).files = files;
  }
  return config;
}

function augmentModuleForBoard(module: ResolvedModuleInstance): ResolvedModuleInstance {
  if (!isBoardModuleKind(module.moduleType)) {
    return module;
  }
  const sectionValue =
    typeof (module.props as { section?: unknown }).section === "string" &&
    (module.props as { section: string }).section.trim()
      ? (module.props as { section: string }).section.trim()
      : undefined;
  const section = sectionValue ?? BOARD_SECTION_DEFAULTS[module.moduleType];
  const config = sanitizeBoardModuleConfig(module.moduleType, module.props);
  return {
    ...module,
    kind: module.moduleType,
    section,
    config,
  } as ResolvedModuleInstance;
}

function deriveTitle(
  templateTitle: string,
  values: Record<string, unknown>
) {
  if (typeof values.title === "string" && values.title.trim()) {
    return values.title.trim();
  }
  if (typeof values.name === "string" && values.name.trim()) {
    return values.name.trim();
  }
  return templateTitle;
}

export async function renderCardTemplateInstance(
  descriptor: BoardDescriptor,
  templateId: string,
  payload: Record<string, unknown> = {}
): Promise<RenderedCardTemplate> {
  const template = await loadCardTemplate(descriptor, templateId);
  const resolvedVariables = resolveVariableValues(template.variables, payload);
  const resolvedModules = await Promise.all(
    template.modules.map((module) =>
      resolveModuleInstance(module, resolvedVariables)
    )
  );

  const placeholderMap: Record<string, string> = {};
  resolvedModules.forEach((resolved) => {
    placeholderMap[resolved.id] = renderModulePlaceholder(
      resolved,
      resolved.props
    );
  });

  const interpolatedLayout = interpolateVariables(
    template.layout,
    resolvedVariables
  );
  const finalContent = replaceModulePlaceholders(
    interpolatedLayout,
    placeholderMap
  ).trim();

  const boardReadyModules = resolvedModules.map(augmentModuleForBoard);

  const metadata = {
    template: {
      id: template.id,
      label: template.label,
      description: template.description,
      type: template.type,
    },
    variables: resolvedVariables,
    modules: boardReadyModules,
  };

  return {
    templateId: template.id,
    title: deriveTitle(template.label, resolvedVariables),
    type: template.type,
    content: finalContent,
    metadata,
  };
}
