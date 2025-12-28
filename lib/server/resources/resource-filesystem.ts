import fs from "fs/promises";
import path from "path";

import { getVaultRootPath } from "@/lib/workspaces/registry";
import { readMarkdown } from "@/lib/server/board";
import type {
  ListedResource,
  ResourceRegistryEntry,
  ResourceFrontmatter,
} from "@/lib/resources/resources.registry";

const MARKDOWN_EXTENSION = ".md";

function resolveResourceTitle(
  frontmatter: ResourceFrontmatter,
  fallback: string
): string {
  const candidate =
    (typeof frontmatter.title === "string" && frontmatter.title.trim()) ||
    (typeof frontmatter.name === "string" && frontmatter.name.trim()) ||
    (typeof frontmatter.label === "string" && frontmatter.label.trim());
  return candidate ?? fallback;
}

function isResourceFile(fileName: string, typeKey: string): boolean {
  if (!fileName.endsWith(MARKDOWN_EXTENSION)) return false;
  const base = fileName.slice(0, -MARKDOWN_EXTENSION.length);
  return base.startsWith(`${typeKey}_`);
}

export async function listResourcesForEntry(
  projectId: string,
  entry: ResourceRegistryEntry
): Promise<ListedResource[]> {
  const vaultRoot = getVaultRootPath(projectId);
  const folderPath = path.join(vaultRoot, entry.vaultFolder);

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

  const resources = await Promise.all(
    dirEntries
      .filter((entry) => entry.isFile())
      .map(async (dirent) => {
        if (!isResourceFile(dirent.name, entry.typeKey)) return null;
        const filePath = path.join(folderPath, dirent.name);
        const { frontmatter } = await readMarkdown(filePath);
        const id = path.basename(dirent.name, MARKDOWN_EXTENSION);
        return {
          id,
          title: resolveResourceTitle(frontmatter, id),
          frontmatter,
          relativePath: path.relative(vaultRoot, filePath),
        } satisfies ListedResource;
      })
  );

  return resources
    .filter((item): item is ListedResource => Boolean(item))
    .sort((a, b) => a.title.localeCompare(b.title));
}
