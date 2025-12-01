import fs from "fs/promises";
import path from "path";
import matter from "gray-matter";
import type {
  ModuleTemplateDefinition,
  ModuleTemplateDefinition as ModuleDefinition,
} from "./types";

const MODULES_DIR = path.join(process.cwd(), "core", "modules-templates");

let modulesCache: Map<string, ModuleTemplateDefinition> | null = null;

async function parseModuleFile(filePath: string) {
  const raw = await fs.readFile(filePath, "utf-8");
  const wrapped = raw.trim().startsWith("---")
    ? raw
    : `---\n${raw}\n---`;
  const parsed = matter(wrapped);
  const data = parsed.data ?? {};
  if (typeof data.id !== "string" || !data.id.trim()) {
    throw new Error(`Module template missing id (${filePath})`);
  }
  const definition: ModuleDefinition = {
    id: data.id.trim(),
    label:
      typeof data.label === "string" && data.label.trim()
        ? data.label.trim()
        : data.id.trim(),
    description:
      typeof data.description === "string" ? data.description : undefined,
    schema:
      typeof data.schema === "object" && data.schema
        ? (data.schema as ModuleDefinition["schema"])
        : undefined,
    ui:
      typeof data.ui === "object" && data.ui
        ? (data.ui as Record<string, unknown>)
        : undefined,
  };
  return definition;
}

async function loadModuleDefinitions() {
  if (modulesCache) return modulesCache;
  const map = new Map<string, ModuleTemplateDefinition>();
  let entries: string[] = [];
  try {
    entries = await fs.readdir(MODULES_DIR);
  } catch {
    modulesCache = map;
    return map;
  }
  for (const entry of entries) {
    if (!entry.endsWith(".yml") && !entry.endsWith(".yaml")) continue;
    const filePath = path.join(MODULES_DIR, entry);
    try {
      const definition = await parseModuleFile(filePath);
      map.set(definition.id, definition);
    } catch (error) {
      console.error("[TemplateRenderer] Failed to parse module template", {
        entry,
        error,
      });
    }
  }
  modulesCache = map;
  return map;
}

export async function getModuleTemplate(
  moduleType: string
): Promise<ModuleTemplateDefinition | null> {
  const registry = await loadModuleDefinitions();
  return registry.get(moduleType) ?? null;
}

export async function listModuleTemplates() {
  const registry = await loadModuleDefinitions();
  return Array.from(registry.values());
}
