import fs from "fs/promises";
import path from "path";
import matter from "gray-matter";
import type {
  ModuleFieldDefinition,
  ModuleTemplateDefinition,
} from "./types";

const MODULES_ROOT = path.join(process.cwd(), "core", "modules-templates");
const MODULES_FALLBACK = path.join(
  process.cwd(),
  "core",
  "modules-templates",
  "v2"
);

let registryCache: Map<string, ModuleTemplateDefinition> | null = null;

function normalizeFieldDefinition(raw: unknown): ModuleFieldDefinition | null {
  if (!raw || typeof raw !== "object") return null;
  const name = (raw as { name?: unknown }).name;
  const type = (raw as { type?: unknown }).type;
  if (typeof name !== "string" || typeof type !== "string") {
    return null;
  }
  const label =
    typeof (raw as { label?: unknown }).label === "string"
      ? ((raw as { label: string }).label).trim()
      : name;
  return {
    name,
    type: type as ModuleFieldDefinition["type"],
    label,
    required: Boolean((raw as { required?: boolean }).required),
    description:
      typeof (raw as { description?: unknown }).description === "string"
        ? (raw as { description: string }).description
        : undefined,
    options: Array.isArray((raw as { options?: unknown[] }).options)
      ? ((raw as { options: unknown[] }).options as unknown[]).filter(
          (entry): entry is { value: string; label?: string } =>
            typeof (entry as { value?: unknown }).value === "string"
        ).map((option) => ({
          value: option.value,
          label:
            typeof option.label === "string" ? option.label : option.value,
        }))
      : undefined,
    defaultValue: (raw as { defaultValue?: unknown }).defaultValue,
  };
}

async function readModuleFile(filePath: string) {
  const raw = await fs.readFile(filePath, "utf-8");
  const wrapped = raw.trim().startsWith("---")
    ? raw
    : `---\n${raw}\n---`;
  const parsed = matter(wrapped);
  const data = parsed.data ?? {};
  if (typeof data.id !== "string" || !data.id.trim()) {
    throw new Error(`Module definition missing id (${filePath})`);
  }
  const fieldsRaw = Array.isArray(data.fields) ? data.fields : [];
  const fields = fieldsRaw
    .map((field) => normalizeFieldDefinition(field))
    .filter((entry): entry is ModuleFieldDefinition => Boolean(entry));
  const definition: ModuleTemplateDefinition = {
    id: data.id.trim(),
    label:
      typeof data.label === "string" && data.label.trim()
        ? data.label.trim()
        : data.id.trim(),
    description:
      typeof data.description === "string" ? data.description : undefined,
    fields,
    ui:
      typeof data.ui === "object" && data.ui
        ? (data.ui as Record<string, unknown>)
        : undefined,
  };
  return definition;
}

async function discoverModuleFiles(
  basePath: string
): Promise<string[]> {
  try {
    return await fs.readdir(basePath);
  } catch {
    return [];
  }
}

async function buildRegistry() {
  if (registryCache) return registryCache;
  const registry = new Map<string, ModuleTemplateDefinition>();
  const directories = [MODULES_ROOT, MODULES_FALLBACK];
  for (const directory of directories) {
    const entries = await discoverModuleFiles(directory);
    for (const entry of entries) {
      if (!entry.endsWith(".yml") && !entry.endsWith(".yaml")) continue;
      const resolvedPath = path.join(directory, entry);
      try {
        const definition = await readModuleFile(resolvedPath);
        registry.set(definition.id, definition);
      } catch (error) {
        console.error("[TemplateRenderer] Failed to load module", {
          entry,
          error,
        });
      }
    }
    if (registry.size > 0) break;
  }
  registryCache = registry;
  return registry;
}

export async function loadModuleDefinitions(): Promise<ModuleTemplateDefinition[]> {
  const registry = await buildRegistry();
  return Array.from(registry.values());
}

export async function loadModuleDefinitionById(
  moduleId: string
): Promise<ModuleTemplateDefinition | null> {
  const registry = await buildRegistry();
  return registry.get(moduleId) ?? null;
}
