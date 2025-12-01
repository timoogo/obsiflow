import fs from "fs/promises";
import path from "path";
import matter from "gray-matter";
import type { BoardDescriptor } from "@/lib/obsiflow/board.identity";
import { getProjectSettings } from "@/lib/server/board";
import type {
  CardTemplateDefinition,
  CardTemplateMetadata,
  ModuleTemplateInstance,
  TemplateVariableDefinition,
} from "./types";

const TEMPLATES_SUBPATH = ["_templates", "cards"];

async function resolveTemplatesDir(descriptor: BoardDescriptor) {
  const settings = await getProjectSettings(descriptor.projectId);
  const root = settings.projectRoot ?? settings.repoPath;
  return path.join(root, ...TEMPLATES_SUBPATH);
}

function ensureDefaultLayout(layout: string) {
  if (/^##\s+default\b/im.test(layout)) {
    return layout.trim();
  }
  return `## default\n\n${layout}`.trim();
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

function extractLayoutSection(markdown: string) {
  const lines = markdown.split(/\r?\n/);
  let capturing = false;
  const buffer: string[] = [];
  for (const line of lines) {
    const headingMatch = line.match(/^##\s+(.+)$/i);
    if (headingMatch) {
      const heading = headingMatch[1].trim().toLowerCase();
      if (heading === "default") {
        capturing = true;
        continue;
      }
      if (capturing) break;
    }
    if (capturing) {
      buffer.push(line);
    }
  }
  if (!capturing) return markdown.trim();
  return buffer.join("\n").trim();
}

function normalizeVariable(raw: unknown, index: number): TemplateVariableDefinition | null {
  if (!raw || typeof raw !== "object") return null;
  const key =
    typeof (raw as { key?: unknown }).key === "string"
      ? (raw as { key: string }).key
      : typeof (raw as { id?: unknown }).id === "string"
        ? (raw as { id: string }).id
        : `var_${index}`;
  const type =
    typeof (raw as { type?: unknown }).type === "string"
      ? ((raw as { type: string }).type as TemplateVariableDefinition["type"])
      : "text";
  const options = Array.isArray((raw as { options?: unknown[] }).options)
    ? ((raw as { options: unknown[] }).options as unknown[]).filter(
        (entry): entry is { value: string; label?: string } =>
          typeof (entry as { value?: unknown }).value === "string"
      ).map((entry) => ({
        value: entry.value,
        label:
          typeof entry.label === "string" ? entry.label : entry.value,
      }))
    : undefined;
  return {
    key,
    id: key,
    label:
      typeof (raw as { label?: unknown }).label === "string"
        ? (raw as { label: string }).label
        : key,
    type,
    required: Boolean((raw as { required?: boolean }).required),
    defaultValue:
      (raw as { defaultValue?: unknown }).defaultValue ??
      (raw as { default?: unknown }).default ??
      null,
    options,
    description:
      typeof (raw as { description?: unknown }).description === "string"
        ? (raw as { description: string }).description
        : undefined,
  };
}

function normalizeModules(raw: unknown): ModuleTemplateInstance[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((entry, index) => {
      if (!entry || typeof entry !== "object") return null;
      const moduleType =
        typeof (entry as { moduleType?: unknown }).moduleType === "string"
          ? (entry as { moduleType: string }).moduleType
          : null;
      if (!moduleType) return null;
      const id =
        typeof (entry as { id?: unknown }).id === "string"
          ? (entry as { id: string }).id
          : `${moduleType}-${index}`;
      const bindings =
        typeof (entry as { bindings?: unknown }).bindings === "object" &&
        (entry as { bindings: Record<string, unknown> }).bindings
          ? (entry as { bindings: Record<string, unknown> }).bindings
          : {};
      return {
        id,
        moduleType,
        bindings,
      };
    })
    .filter((entry): entry is ModuleTemplateInstance => Boolean(entry));
}

function parseTemplateFile(
  filePath: string,
  content: string
): CardTemplateDefinition {
  const parsed = matter(content);
  const frontmatter = parsed.data ?? {};
  const templateMeta =
    typeof frontmatter.template === "object" && frontmatter.template
      ? (frontmatter.template as Record<string, unknown>)
      : {};
  const fileName = path.basename(filePath, path.extname(filePath));
  const id =
    typeof templateMeta.id === "string" && templateMeta.id.trim()
      ? templateMeta.id.trim()
      : fileName;
  const label =
    typeof templateMeta.label === "string" && templateMeta.label.trim()
      ? templateMeta.label.trim()
      : id;
  const description =
    typeof templateMeta.description === "string"
      ? templateMeta.description
      : undefined;
  const type =
    typeof templateMeta.type === "string" && templateMeta.type.trim()
      ? templateMeta.type.trim()
      : "card.default";
  const variablesRaw = Array.isArray(frontmatter.variables)
    ? frontmatter.variables
    : [];
  const modulesRaw = frontmatter.modules;
  return {
    id,
    label,
    description,
    type,
    variables: variablesRaw
      .map((variable, index) => normalizeVariable(variable, index))
      .filter((entry): entry is TemplateVariableDefinition => Boolean(entry)),
    modules: normalizeModules(modulesRaw),
    layout: extractLayoutSection(parsed.content ?? ""),
  };
}

export async function listCardTemplates(
  descriptor: BoardDescriptor
): Promise<CardTemplateMetadata[]> {
  const dir = await resolveTemplatesDir(descriptor);
  let entries: string[] = [];
  try {
    entries = await fs.readdir(dir);
  } catch {
    return [];
  }
  const templates: CardTemplateMetadata[] = [];
  for (const file of entries) {
    if (!file.endsWith(".md")) continue;
    const filePath = path.join(dir, file);
    try {
      const raw = await fs.readFile(filePath, "utf-8");
      const definition = parseTemplateFile(filePath, raw);
      templates.push({
        id: definition.id,
        label: definition.label,
        description: definition.description,
        type: definition.type,
        variables: definition.variables,
      });
    } catch (error) {
      console.error("[TemplateRenderer] Failed to list template", {
        file,
        error,
      });
    }
  }
  return templates.sort((a, b) => a.label.localeCompare(b.label));
}

export async function loadCardTemplate(
  descriptor: BoardDescriptor,
  templateId: string
): Promise<CardTemplateDefinition | null> {
  const dir = await resolveTemplatesDir(descriptor);
  let entries: string[] = [];
  try {
    entries = await fs.readdir(dir);
  } catch {
    return null;
  }
  for (const file of entries) {
    if (!file.endsWith(".md")) continue;
    const filePath = path.join(dir, file);
    try {
      const raw = await fs.readFile(filePath, "utf-8");
      const definition = parseTemplateFile(filePath, raw);
      if (definition.id === templateId) {
        return definition;
      }
    } catch (error) {
      console.error("[TemplateRenderer] Failed to load template", {
        file,
        error,
      });
    }
  }
  return null;
}

export async function saveCardTemplate(
  descriptor: BoardDescriptor,
  definition: CardTemplateDefinition
): Promise<string> {
  const dir = await resolveTemplatesDir(descriptor);
  await fs.mkdir(dir, { recursive: true });
  const baseName = definition.id?.trim()
    ? definition.id.trim()
    : slugify(definition.label ?? "template");
  const fileName = `${baseName}.md`;
  const frontmatter = {
    template: {
      id: baseName,
      label: definition.label ?? baseName,
      description: definition.description ?? "",
      type: definition.type ?? "card.default",
    },
    variables: definition.variables ?? [],
    modules: definition.modules ?? [],
  };
  const layout = ensureDefaultLayout(definition.layout ?? "");
  const fileContent = matter.stringify(layout, frontmatter);
  await fs.writeFile(path.join(dir, fileName), fileContent, "utf-8");
  return baseName;
}
