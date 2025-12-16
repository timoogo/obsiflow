import fs from "fs/promises";
import path from "path";
import matter from "gray-matter";
import { getCardTemplate, getAddonTemplate } from "./templates";
import workspaces from "@/workspaces.json";
import crypto from "crypto";

// Helper to get project base path
export function getProjectAbsPath(projectId: string): string {
  const workspace = workspaces.find(
    (ws) =>
      ws.id === projectId ||
      ws.label === projectId ||
      // au cas où tu ajoutes plus tard un champ projectId
      (ws as any).projectId === projectId
  );

  if (!workspace) {
    throw new Error(`Workspace not found for project '${projectId}'`);
  }

  // settingsPath peut être absolu (c'est ton cas) ou relatif
  const settingsAbsPath = path.isAbsolute(workspace.settingsPath)
    ? workspace.settingsPath
    : path.join(process.cwd(), workspace.settingsPath);

  // Le projet = le dossier qui contient _global_settings.md
  const projectRoot = path.dirname(settingsAbsPath);

  return projectRoot;
}


/**
 * Resolves the absolute path of a card from its project-relative path.
 * @param projectId - The ID of the project.
 * @param relativeCardPath - e.g., "todo/task-abc.md" or "_invalid/bug-def.md"
 * @returns The full, absolute path to the card file.
 */
function getAbsCardPath(projectId: string, relativeCardPath: string): string {
  const projectAbsPath = getProjectAbsPath(projectId);
  return path.join(projectAbsPath, relativeCardPath);
}

// Helper to update _sys fields
function updateSysFields(data: any, columnId?: string) {
  if (!data._sys) {
    data._sys = {
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
    };
  }
  data._sys.updatedAt = new Date().toISOString();
  data._sys.lastEditor = {
    source: "ui",
    at: new Date().toISOString(),
  };
  if (columnId) {
    data._sys.lastColumn = columnId;
  }
}

/**
 * Renames a card file on the filesystem.
 * @param projectId - The ID of the project.
 * @param relativeCardPath - The current relative path of the card.
 * @param newName - The new name for the card, without extension.
 */
function sanitizeFilename(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
}

export async function renameCardFile(
  projectId: string,
  relativeCardPath: string,
  newName?: string | null
): Promise<void> {
  const absPath = getAbsCardPath(projectId, relativeCardPath);
  const dir = path.dirname(absPath);
  const fileExtension = path.extname(absPath);
  let targetName = newName?.trim();

  if (!targetName) {
    const fileContent = await fs.readFile(absPath, "utf-8");
    const { data } = matter(fileContent);
    const titleCandidate =
      (typeof data?.title === "string" && data.title.trim()) ||
      (typeof data?.name === "string" && data.name.trim()) ||
      null;
    targetName =
      titleCandidate ??
      path.basename(absPath, fileExtension) ??
      crypto.randomUUID();
  }

  let sanitized = sanitizeFilename(targetName);
  if (!sanitized) {
    sanitized = path.basename(absPath, fileExtension);
  }

  const newPath = path.join(dir, `${sanitized}${fileExtension}`);
  if (newPath === absPath) {
    return;
  }

  await fs.rename(absPath, newPath);
}

/**
 * Moves a card file to a different column directory.
 * @param projectId - The ID of the project.
 * @param relativeCardPath - The current relative path of the card.
 * @param targetColumnId - The ID of the destination column.
 */
export async function moveCardFile(
  projectId: string,
  relativeCardPath: string,
  targetColumnId: string
): Promise<void> {
  // Chemin absolu actuel du fichier
  const absPath = getAbsCardPath(projectId, relativeCardPath);
  const projectAbsPath = getProjectAbsPath(projectId);

  // Chemin du répertoire actuel, relatif au projet
  const currentDirAbs = path.dirname(absPath);
  const currentDirRelative = path.relative(projectAbsPath, currentDirAbs);
  // ex: "branches/feat__harmonisation-site-v1/isolated/default/todo"

  const segments = currentDirRelative.split(path.sep);
  const branchRootSegments = segments.slice(0, -1);
  if (
    branchRootSegments.length > 0 &&
    branchRootSegments[branchRootSegments.length - 1] === "_extras"
  ) {
    branchRootSegments.pop();
  }
  const branchRootRelative = branchRootSegments.join(path.sep); // sans la colonne
  // ex: "branches/feat__harmonisation-site-v1/isolated/default"

  const isCoreColumn = ["todo", "doing", "done"].includes(targetColumnId);
  const targetColumnDirName = isCoreColumn
    ? targetColumnId
    : path.join("_extras", targetColumnId);

  // Nouveau dossier (même branche, autre colonne)
  const targetDirRelative = branchRootRelative
    ? path.join(branchRootRelative, targetColumnDirName)
    : targetColumnDirName;
  const targetAbsDir = path.join(projectAbsPath, targetDirRelative);

  const newPath = path.join(targetAbsDir, path.basename(absPath));

  // Met à jour _sys avant de bouger le fichier
  const fileContent = await fs.readFile(absPath, "utf-8");
  const { data, content } = matter(fileContent);
  updateSysFields(data, targetColumnId);
  const newFileContent = matter.stringify(content, data);
  await fs.writeFile(absPath, newFileContent);

  // Crée le dossier de destination
  await fs.mkdir(targetAbsDir, { recursive: true });

  // Déplace le fichier
  await fs.rename(absPath, newPath);
}


/**
 * Restores an invalid card to its original column.
 * @param projectId - The ID of the project.
 * @param invalidCardPath - The relative path of the card in the _invalid directory.
 */
export async function restoreInvalidCardFile(
  projectId: string,
  invalidCardPath: string
): Promise<void> {
  const absPath = getAbsCardPath(projectId, invalidCardPath);
  const fileContent = await fs.readFile(absPath, "utf-8");
  const { data } = matter(fileContent);

  if (!data._trace?.from) {
    throw new Error("Card does not have a '_trace.from' path to restore to.");
  }

  const destinationPath = getAbsCardPath(projectId, data._trace.from);
  await fs.mkdir(path.dirname(destinationPath), { recursive: true });
  await fs.rename(absPath, destinationPath);
}

/**
 * Permanently deletes a card file.
 * @param projectId - The ID of the project.
 * @param relativeCardPath - The relative path of the card to delete.
 */
export async function deleteCardFile(
  projectId: string,
  relativeCardPath: string
): Promise<void> {
  const absPath = getAbsCardPath(projectId, relativeCardPath);
  await fs.unlink(absPath);
}

/**
 * Creates a new card file.
 * @param projectId - The ID of the project.
 * @param columnId - The ID of the column where the card will be created.
 * @param type - The type of the card (e.g., "task", "bug").
 * @param title - Optional initial title for the card.
 * @param content - Optional initial content for the card.
 */
export type CreatedCardInfo = {
  cardId: string;
  path: string;
  columnId: string;
};

export async function createCard(
  projectId: string,
  columnId: string,
  type: string,
  title?: string,
  content?: string,
  metadata?: Record<string, unknown>,
  options?: { columnAbsolutePath?: string },
): Promise<CreatedCardInfo> {
  const projectAbsPath = getProjectAbsPath(projectId);

  // Resolve column directory path
  let columnAbsPath = options?.columnAbsolutePath;
  if (!columnAbsPath) {
    const isCoreColumn = ["todo", "doing", "done"].includes(columnId);
    const columnDirRelative = isCoreColumn
      ? columnId
      : path.join("_extras", columnId);
    columnAbsPath = path.join(projectAbsPath, columnDirRelative);
  }

  // Ensure column directory exists
  await fs.mkdir(columnAbsPath, { recursive: true });

  // Get template content
  const templateContent = await getCardTemplate(type, projectAbsPath);
  const { data: templateData, content: templateBody } = matter(templateContent);
  const initialData = {
    ...templateData,
    ...(metadata ?? {}),
  };

  // Inject provided title and content
  initialData.type = type; // Ensure type is correct even if template overrides
  if (title) initialData.title = title;
  
  const finalContent = content ?? templateBody; // Use provided content, else template body

  // Generate sys fields
  updateSysFields(initialData, columnId);
  initialData._sys.id = crypto.randomUUID(); // Explicitly set for new card

  // Generate file name: <type>-<shortid>.md
  const shortId = initialData._sys.id.substring(0, 8);
  const fileName = `${type}-${shortId}.md`;
  const newCardAbsPath = path.join(columnAbsPath, fileName);

  // Write the new card file
  const fileContent = matter.stringify(finalContent, initialData);
  await fs.writeFile(newCardAbsPath, fileContent);

  const relativePath = path.relative(projectAbsPath, newCardAbsPath);

  return {
    cardId: initialData._sys.id,
    path: relativePath,
    columnId,
  };
}

/**
 * Updates an existing card file's title and/or content.
 * @param projectId - The ID of the project.
 * @param relativeCardPath - The relative path of the card to update.
 * @param title - Optional new title for the card.
 * @param content - Optional new content for the card.
 */
export async function updateCard(
  projectId: string,
  relativeCardPath: string,
  title?: string,
  content?: string,
  metadata?: Record<string, unknown>,
): Promise<void> {
  const absPath = getAbsCardPath(projectId, relativeCardPath);

  const fileContent = await fs.readFile(absPath, "utf-8");
  const { data, content: existingContent } = matter(fileContent);

  const nextData = {
    ...data,
    ...(metadata ?? {}),
  };

  if (title !== undefined) {
    nextData.title = title;
  }
  const finalContent = content !== undefined ? content : existingContent;

  updateSysFields(nextData); // Update updatedAt and lastEditor

  const newFileContent = matter.stringify(finalContent, nextData);
  await fs.writeFile(absPath, newFileContent);
}

/**
 * Appends an addon template to an existing card's content.
 * @param projectId - The ID of the project.
 * @param relativeCardPath - The relative path of the card to update.
 * @param addonName - The name of the addon to append.
 */
export async function addAddonToCard(
  projectId: string,
  relativeCardPath: string,
  addonName: string
): Promise<void> {
  const absPath = getAbsCardPath(projectId, relativeCardPath);
  const projectAbsPath = getProjectAbsPath(projectId);

  const fileContent = await fs.readFile(absPath, "utf-8");
  const { data, content: existingContent } = matter(fileContent);

  const addonTemplateContent = await getAddonTemplate(
    addonName,
    projectAbsPath
  );

  const newContent = `${existingContent.trim()}

${addonTemplateContent.trim()}
`;

  updateSysFields(data); // Update updatedAt and lastEditor

  const newFileContent = matter.stringify(newContent, data);
  await fs.writeFile(absPath, newFileContent);
}

/**
 * Removes an addon's content from an existing card.
 * @param projectId - The ID of the project.
 * @param relativeCardPath - The relative path of the card to update.
 * @param addonName - The name of the addon to remove.
 */
export async function removeAddonFromCard(
  projectId: string,
  relativeCardPath: string,
  addonName: string
): Promise<void> {
  const absPath = getAbsCardPath(projectId, relativeCardPath);

  const fileContent = await fs.readFile(absPath, "utf-8");
  const { data, content: existingContent } = matter(fileContent);

  let newContent = existingContent;

  switch (addonName) {
    case "meeting-notes":
      newContent = newContent.replace(/\n*## Notes de réunion\n[\s\S]*?(?=\n## |\n# |$)/, "").trim();
      break;
    case "checklist":
      newContent = newContent.replace(/\n*## Checklist\n[\s\S]*?(?=\n## |\n# |$)/, "").trim();
      break;
    case "meta-dates":
        // This is a placeholder, as the actual template for "meta-dates" would define its header.
        // Based on lib/vault/templates.ts, the fallback is just "## name"
      newContent = newContent.replace(/\n*## Dates \(Meta\)\n[\s\S]*?(?=\n## |\n# |$)/, "").trim();
      break;
    default:
      throw new Error(`Unknown addon: ${addonName}`);
  }

  updateSysFields(data); // Update updatedAt and lastEditor

  const newFileContent = matter.stringify(newContent, data);
  await fs.writeFile(absPath, newFileContent);
}
