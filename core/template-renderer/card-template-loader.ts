import fs from "fs/promises";
import path from "path";
import matter from "gray-matter";
import type { BoardDescriptor } from "@/lib/obsiflow/board.identity";
import { getProjectSettings } from "@/lib/server/board";
import type {
  CardTemplateDefinition,
  CardTemplateSummary,
  TemplateModuleInstance,
  TemplateVariableDefinition,
  TemplateVariableOption,
} from "./types";

const TEMPLATES_PATH = ["_templates", "cards"];

async function resolveTemplatesDir(descriptor: BoardDescriptor) {
  const settings = await getProjectSettings(descriptor.projectId);
  const root = settings.projectRoot ?? settings.repoPath;
  return path.join(root, ...TEMPLATES_PATH);
}

function normalizeVariableOption(input: unknown): TemplateVariableOption | null {
  if (!input) return null;
  if (typeof input === "string") {
    return {
      value: input,
      label: input,
    };
  }
  if (
    typeof input === "object" &&
    typeof (input as { value?: unknown }).value === "string"
  ) {
    const label =
      typeof (input as { label?: unknown }).label === "string"
        ? (input as { label: string }).label
        : (input as { value: string }).value;
    return {
      value: (input as { value: string }).value,
      label,
    };
  }
  return null;
}

function normalizeVariableDefinition(
  variable: unknown,
  index: number
): TemplateVariableDefinition | null {
  if (!variable || typeof variable !== "object") return null;
  const key =
    typeof (variable as { key?: unknown }).key === "string"
      ? (variable as { key: string }).key
      : typeof (variable as { id?: unknown }).id === "string"
        ? (variable as { id: string }).id
        : `var_${index}`;
  const rawType =
    typeof (variable as { type?: unknown }).type === "string"
      ? ((variable as { type: string }).type as string)
      : "text";
  const type =
    rawType === "number" ||
    rawType === "boolean" ||
    rawType === "select" ||
    rawType === "text"
      ? rawType
      : "text";
  const optionsRaw = Array.isArray(
    (variable as { options?: unknown[] }).options
  )
    ? ((variable as { options: unknown[] }).options as unknown[])
    : undefined;
  const options = optionsRaw
    ?.map((option) => normalizeVariableOption(option))
    .filter((entry): entry is TemplateVariableOption => Boolean(entry));

  return {
    id: key,
    label:
      typeof (variable as { label?: unknown }).label === "string" &&
      (variable as { label: string }).label.trim().length > 0
        ? (variable as { label: string }).label.trim()
        : key,
    type,
    required: Boolean((variable as { required?: boolean }).required),
    description:
      typeof (variable as { description?: unknown }).description === "string"
        ? (variable as { description: string }).description
        : undefined,
    defaultValue:
      (variable as { default?: unknown }).default ??
      (variable as { defaultValue?: unknown }).defaultValue ??
      null,
    options,
  };
}

function normalizeModuleInstance(
  raw: unknown,
  index: number
): TemplateModuleInstance | null {
  if (!raw || typeof raw !== "object") return null;
  const moduleType =
    typeof (raw as { moduleType?: unknown }).moduleType === "string"
      ? (raw as { moduleType: string }).moduleType
      : typeof (raw as { type?: unknown }).type === "string"
        ? (raw as { type: string }).type
        : null;
  if (!moduleType) return null;
  const id =
    typeof (raw as { id?: unknown }).id === "string"
      ? (raw as { id: string }).id
      : `${moduleType}-${index}`;
  const bindings =
    typeof (raw as { bindings?: unknown }).bindings === "object" &&
    (raw as { bindings: Record<string, unknown> }).bindings
      ? (raw as { bindings: Record<string, unknown> }).bindings
      : {};
  return {
    id,
    moduleType,
    bindings,
  };
}

function extractDefaultSection(content: string) {
  const lines = content.split(/\r?\n/);
  let capture = false;
  const buffer: string[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const headingMatch = line.match(/^##\s+(.+)$/i);
    if (headingMatch) {
      const title = headingMatch[1].trim().toLowerCase();
      if (title === "default") {
        capture = true;
        continue;
      }
      if (capture) {
        break;
      }
    }
    if (capture) {
      buffer.push(line);
    }
  }
  if (!capture || buffer.length === 0) {
    return content.trim();
  }
  return buffer.join("\n").trim();
}

async function readCardTemplateFile(
  descriptor: BoardDescriptor,
  templatePath: string
): Promise<CardTemplateDefinition | null> {
  const fileContent = await fs.readFile(templatePath, "utf-8");
  const parsed = matter(fileContent);
  const data = parsed.data ?? {};
  const templateMeta =
    typeof data.template === "object" && data.template
      ? (data.template as Record<string, unknown>)
      : {};
  const idFromMeta =
    typeof templateMeta.id === "string" && templateMeta.id.trim().length > 0
      ? templateMeta.id.trim()
      : path.basename(templatePath, path.extname(templatePath));
  const label =
    typeof templateMeta.label === "string" && templateMeta.label.trim().length > 0
      ? templateMeta.label.trim()
      : idFromMeta;
  const description =
    typeof templateMeta.description === "string"
      ? templateMeta.description
      : undefined;
  const templateType =
    typeof templateMeta.type === "string" && templateMeta.type.trim().length > 0
      ? templateMeta.type.trim()
      : "card.default";
  const variablesRaw = Array.isArray(data.variables)
    ? data.variables
    : [];
  const modulesRaw = Array.isArray(data.modules) ? data.modules : [];
  const variables = variablesRaw
    .map((variable, index) => normalizeVariableDefinition(variable, index))
    .filter((entry): entry is TemplateVariableDefinition => Boolean(entry));
  const modules = modulesRaw
    .map((module, index) => normalizeModuleInstance(module, index))
    .filter((entry): entry is TemplateModuleInstance => Boolean(entry));
  const layout = extractDefaultSection(parsed.content ?? "");
  return {
    id: idFromMeta,
    label,
    description,
    type: templateType,
    variables,
    modules,
    layout,
  };
}

export async function listCardTemplates(
  descriptor: BoardDescriptor
): Promise<CardTemplateSummary[]> {
  const dir = await resolveTemplatesDir(descriptor);
  let entries: string[] = [];
  try {
    entries = await fs.readdir(dir);
  } catch {
    return [];
  }
  const templates: CardTemplateSummary[] = [];
  for (const entry of entries) {
    if (!entry.endsWith(".md")) continue;
    const templatePath = path.join(dir, entry);
    try {
      const definition = await readCardTemplateFile(descriptor, templatePath);
      if (!definition) continue;
      templates.push({
        id: definition.id,
        label: definition.label,
        description: definition.description,
        variables: definition.variables,
      });
    } catch (error) {
      console.error("[TemplateRenderer] Failed to parse template", {
        entry,
        error,
      });
    }
  }
  return templates.sort((a, b) => a.label.localeCompare(b.label));
}

export async function loadCardTemplate(
  descriptor: BoardDescriptor,
  templateId: string
): Promise<CardTemplateDefinition> {
  const dir = await resolveTemplatesDir(descriptor);
  const entries = await fs.readdir(dir).catch(() => []);
  for (const entry of entries) {
    if (!entry.endsWith(".md")) continue;
    const templatePath = path.join(dir, entry);
    const definition = await readCardTemplateFile(descriptor, templatePath);
    if (definition && definition.id === templateId) {
      return definition;
    }
  }
  throw new Error(`Template '${templateId}' introuvable`);
}

function slugifyTemplateName(name: string) {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

type SaveTemplateParams = {
  descriptor: BoardDescriptor;
  name: string;
  description?: string;
  type?: string;
  variables?: TemplateVariableDefinition[];
  modules?: TemplateModuleInstance[];
  layout: string;
};

export async function saveCardTemplate(params: SaveTemplateParams) {
  const dir = await resolveTemplatesDir(params.descriptor);
  await fs.mkdir(dir, { recursive: true });
  const slug = slugifyTemplateName(params.name) || `template-${Date.now()}`;
  const templateMeta = {
    id: slug,
    label: params.name,
    description: params.description ?? null,
    type: params.type ?? "card.default",
  };
  const frontmatter = {
    template: templateMeta,
    variables: params.variables ?? [],
    modules: params.modules ?? [],
  };
  const fileContent = matter.stringify(params.layout, frontmatter);
  await fs.writeFile(path.join(dir, `${slug}.md`), fileContent, "utf-8");
  return slug;
}
