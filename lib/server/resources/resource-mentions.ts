import fs from "fs/promises";
import path from "path";

import { readMarkdown, resolveDefaultProjectId } from "@/lib/server/board";
import { getVaultRootPath } from "@/lib/workspaces/registry";
import {
  getResourceRegistryEntryByKey,
  type ResourceType,
  type ResourceFrontmatter,
} from "@/lib/resources/resources.registry";

export type ResourceListItem = {
  id: string;
  title: string;
  summary?: string;
  relativePath: string;
  frontmatter?: ResourceFrontmatter;
};

const MARKDOWN_EXTENSION = ".md";

function extractTitleFromContent(content: string): string | null {
  if (!content) return null;
  const match = content.match(/^#\s+(.+)$/m);
  return match?.[1]?.trim() ?? null;
}

function resolveResourceTitle(
  frontmatter: ResourceFrontmatter,
  content: string,
  fallback: string
): string {
  const candidate =
    (typeof frontmatter.title === "string" && frontmatter.title.trim()) ||
    (typeof frontmatter.name === "string" && frontmatter.name.trim()) ||
    (typeof frontmatter.label === "string" && frontmatter.label.trim()) ||
    extractTitleFromContent(content);
  return candidate ?? fallback;
}

function isResourceFile(fileName: string, typeKey: string): boolean {
  if (!fileName.endsWith(MARKDOWN_EXTENSION)) return false;
  const base = fileName.slice(0, -MARKDOWN_EXTENSION.length);
  return base.startsWith(`${typeKey}_`);
}

function normalizeQuery(value?: string) {
  const trimmed = value?.trim();
  return trimmed ? trimmed.toLowerCase() : null;
}

function matchesQuery(item: ResourceListItem, query: string | null): boolean {
  if (!query) return true;
  const haystack = `${item.title} ${item.id}`.toLowerCase();
  return haystack.includes(query);
}

export async function listResources(
  type: ResourceType,
  q?: string,
  projectId?: string
): Promise<ResourceListItem[]> {
  const entry = getResourceRegistryEntryByKey(type);
  if (!entry) {
    return [];
  }

  const resolvedProjectId = projectId ?? resolveDefaultProjectId();
  const vaultRoot = getVaultRootPath(resolvedProjectId);
  const folderPath = path.join(vaultRoot, entry.folderRelative);

  let dirEntries: Awaited<ReturnType<typeof fs.readdir>>;
  try {
    dirEntries = await fs.readdir(folderPath, { withFileTypes: true });
  } catch (error) {
    const nodeError = error as NodeJS.ErrnoException;
    if (nodeError?.code === "ENOENT") {
      return [];
    }
    throw error;
  }

  const items = await Promise.all(
    dirEntries
      .filter((entry) => entry.isFile())
      .map(async (dirent) => {
        if (!isResourceFile(dirent.name, entry.typeKey)) return null;
        const filePath = path.join(folderPath, dirent.name);
        const { frontmatter, content } = await readMarkdown(filePath);
        const id = path.basename(dirent.name, MARKDOWN_EXTENSION);
        const title = resolveResourceTitle(frontmatter, content, id);
        const summary = entry.buildSummary({
          id,
          title,
          frontmatter,
          relativePath: path.relative(vaultRoot, filePath),
        });
        return {
          id,
          title,
          summary: summary || undefined,
          relativePath: path.relative(vaultRoot, filePath),
          frontmatter,
        } satisfies ResourceListItem;
      })
  );

  const query = normalizeQuery(q);
  return items
    .filter((item): item is ResourceListItem => Boolean(item))
    .filter((item) => matchesQuery(item, query))
    .sort((a, b) => a.title.localeCompare(b.title));
}

export async function getResourceById(
  type: ResourceType,
  id: string,
  projectId?: string
): Promise<ResourceListItem | null> {
  const entry = getResourceRegistryEntryByKey(type);
  if (!entry) return null;
  if (!id.startsWith(`${type}_`)) {
    return null;
  }

  const resolvedProjectId = projectId ?? resolveDefaultProjectId();
  const vaultRoot = getVaultRootPath(resolvedProjectId);
  const filePath = path.join(vaultRoot, entry.folderRelative, `${id}.md`);

  try {
    const { frontmatter, content } = await readMarkdown(filePath);
    const title = resolveResourceTitle(frontmatter, content, id);
    const summary = entry.buildSummary({
      id,
      title,
      frontmatter,
      relativePath: path.relative(vaultRoot, filePath),
    });
    return {
      id,
      title,
      summary: summary || undefined,
      relativePath: path.relative(vaultRoot, filePath),
      frontmatter,
    };
  } catch (error) {
    const nodeError = error as NodeJS.ErrnoException;
    if (nodeError?.code === "ENOENT") {
      return null;
    }
    throw error;
  }
}

function makeRandomBase36(length: number): string {
  let value = "";
  for (let i = 0; i < length; i += 1) {
    value += Math.floor(Math.random() * 36).toString(36);
  }
  return value;
}

async function ensureUniqueId(
  folderPath: string,
  type: ResourceType
): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const length = 6 + Math.floor(Math.random() * 5);
    const id = `${type}_${makeRandomBase36(length)}`;
    const filePath = path.join(folderPath, `${id}.md`);
    try {
      await fs.access(filePath);
    } catch {
      return id;
    }
  }
  throw new Error("Impossible de generer un id unique.");
}

export async function createResource(
  type: ResourceType,
  title?: string,
  projectId?: string,
  metadata?: Record<string, string | number | boolean | null>
): Promise<{ id: string; relativePath: string; title: string }> {
  const entry = getResourceRegistryEntryByKey(type);
  if (!entry) {
    throw new Error(`Type resource invalide: ${type}`);
  }

  const resolvedProjectId = projectId ?? resolveDefaultProjectId();
  const vaultRoot = getVaultRootPath(resolvedProjectId);
  const folderPath = path.join(vaultRoot, entry.folderRelative);
  await fs.mkdir(folderPath, { recursive: true });

  const id = await ensureUniqueId(folderPath, type);
  const resolvedTitle = title?.trim() || entry.defaultTitle || id;
  const filePath = path.join(folderPath, `${id}.md`);
  const frontmatterLines = ["---", `resourceType: ${entry.typeSingular}`];
  if (resolvedTitle) {
    frontmatterLines.push(`title: ${resolvedTitle}`);
  }
  if (metadata) {
    Object.entries(metadata).forEach(([key, value]) => {
      if (value === null || value === undefined) return;
      frontmatterLines.push(`${key}: ${value}`);
    });
  }
  frontmatterLines.push("---", "");
  const contentLines = [`# ${resolvedTitle}`, ""];
  const fileContent = [...frontmatterLines, ...contentLines].join("\n");

  await fs.writeFile(filePath, fileContent, "utf8");

  return {
    id,
    relativePath: path.relative(vaultRoot, filePath),
    title: resolvedTitle,
  };
}

export async function updateResource(
  type: ResourceType,
  id: string,
  title: string,
  projectId?: string,
  metadata?: Record<string, string | number | boolean | null>
): Promise<{ id: string; relativePath: string; title: string }> {
  const entry = getResourceRegistryEntryByKey(type);
  if (!entry) {
    throw new Error(`Type resource invalide: ${type}`);
  }
  if (!id.startsWith(`${type}_`)) {
    throw new Error("Id resource invalide.");
  }

  const resolvedProjectId = projectId ?? resolveDefaultProjectId();
  const vaultRoot = getVaultRootPath(resolvedProjectId);
  const filePath = path.join(vaultRoot, entry.folderRelative, `${id}.md`);

  const { frontmatter, content } = await readMarkdown(filePath);
  const nextTitle = title.trim();
  const frontmatterLines = ["---", `resourceType: ${entry.typeSingular}`];
  frontmatterLines.push(`title: ${nextTitle}`);
  if (metadata) {
    Object.entries(metadata).forEach(([key, value]) => {
      if (value === null || value === undefined) return;
      frontmatterLines.push(`${key}: ${value}`);
    });
  }
  Object.entries(frontmatter ?? {}).forEach(([key, value]) => {
    if (key === "resourceType" || key === "title") return;
    if (metadata && Object.prototype.hasOwnProperty.call(metadata, key)) return;
    frontmatterLines.push(`${key}: ${value}`);
  });
  frontmatterLines.push("---", "");
  const bodyLines = content?.trim()
    ? content.replace(/^#\s+.+$/m, `# ${nextTitle}`)
    : `# ${nextTitle}`;
  const fileContent = [...frontmatterLines, bodyLines, ""].join("\n");

  await fs.writeFile(filePath, fileContent, "utf8");

  return {
    id,
    relativePath: path.relative(vaultRoot, filePath),
    title: nextTitle,
  };
}
