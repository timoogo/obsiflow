import type { BoardDescriptor } from "@/lib/obsiflow/board.identity";
import { loadCardTemplate } from "./card-template-loader";
import {
  loadModuleDefinitionById,
  loadModuleDefinitions,
} from "./module-loader";
import type {
  ModuleTemplateDefinition,
  ModuleTemplateInstance,
  RenderedCardTemplate,
  TemplateVariableDefinition,
} from "./types";

const VARIABLE_PATTERN = /{{\s*([a-zA-Z0-9._-]+)\s*}}/g;
const MODULE_PATTERN = /@module\(([^)]+)\)/g;

function coerceVariableValue(
  definition: TemplateVariableDefinition,
  value: unknown
) {
  switch (definition.type) {
    case "number": {
      if (value === undefined || value === null || value === "") return null;
      const next = Number(value);
      return Number.isNaN(next) ? null : next;
    }
    case "boolean": {
      if (typeof value === "boolean") return value;
      if (typeof value === "string") {
        return ["true", "1", "yes", "on"].includes(value.toLowerCase());
      }
      if (typeof value === "number") {
        return value !== 0;
      }
      return false;
    }
    default:
      return value === undefined || value === null ? "" : String(value);
  }
}

function resolveVariables(
  definitions: TemplateVariableDefinition[],
  provided: Record<string, unknown>
) {
  const resolved: Record<string, unknown> = {};
  for (const variable of definitions) {
    const incoming = provided[variable.key];
    const value =
      incoming !== undefined
        ? coerceVariableValue(variable, incoming)
        : variable.defaultValue ?? (variable.type === "boolean" ? false : "");
    if (variable.required && (value === "" || value === null)) {
      throw new Error(`La variable '${variable.label}' est requise.`);
    }
    resolved[variable.key] = value;
  }
  return resolved;
}

async function resolveModuleDefinition(
  moduleInstance: ModuleTemplateInstance
): Promise<ModuleTemplateDefinition> {
  const definition = await loadModuleDefinitionById(moduleInstance.moduleType);
  if (definition) return definition;
  return {
    id: moduleInstance.moduleType,
    label: moduleInstance.moduleType,
    fields: [],
  };
}

function renderModulePlaceholder(
  module: ModuleTemplateInstance,
  definition: ModuleTemplateDefinition,
  values: Record<string, unknown>
) {
  const payload = {
    id: module.id,
    type: module.moduleType,
    bindings: module.bindings,
    definition,
    resolvedValues: values,
  };
  return [
    "",
    `<!-- module:${module.id} type:${module.moduleType} -->`,
    "```json",
    JSON.stringify(payload, null, 2),
    "```",
    "",
  ].join("\n");
}

function interpolateVariables(content: string, variables: Record<string, unknown>) {
  return content.replace(VARIABLE_PATTERN, (_, key) => {
    const value = variables[key];
    return value === undefined || value === null ? "" : String(value);
  });
}

function injectModulePlaceholders(
  content: string,
  placeholders: Record<string, string>
) {
  return content.replace(MODULE_PATTERN, (_, moduleId) => {
    const key = moduleId.trim();
    return placeholders[key] ?? "";
  });
}

function deriveTitle(
  templateTitle: string,
  variables: Record<string, unknown>
) {
  if (typeof variables.title === "string" && variables.title.trim()) {
    return variables.title.trim();
  }
  if (typeof variables.name === "string" && variables.name.trim()) {
    return variables.name.trim();
  }
  return templateTitle;
}

export async function renderCardTemplateInstance(
  descriptor: BoardDescriptor,
  templateId: string,
  providedVariables: Record<string, unknown> = {}
): Promise<RenderedCardTemplate> {
  const template = await loadCardTemplate(descriptor, templateId);
  if (!template) {
    throw new Error(`Template '${templateId}' introuvable`);
  }

  const resolvedVariables = resolveVariables(
    template.variables,
    providedVariables
  );

  const moduleDefinitions = await loadModuleDefinitions();
  const placeholderMap: Record<string, string> = {};
  const resolvedModules = await Promise.all(
    template.modules.map(async (module) => {
      const definition =
        moduleDefinitions.find((entry) => entry.id === module.moduleType) ??
        (await resolveModuleDefinition(module));
      placeholderMap[module.id] = renderModulePlaceholder(
        module,
        definition,
        resolvedVariables
      );
      return {
        ...module,
        definition,
      };
    })
  );

  const interpolatedLayout = interpolateVariables(
    template.layout,
    resolvedVariables
  );
  const finalContent = injectModulePlaceholders(
    interpolatedLayout,
    placeholderMap
  ).trim();

  return {
    type: template.type,
    title: deriveTitle(template.label, resolvedVariables),
    content: finalContent,
    metadata: {
      template: {
        id: template.id,
        label: template.label,
        description: template.description,
        type: template.type,
      },
      variables: resolvedVariables,
      modules: resolvedModules,
    },
  };
}
