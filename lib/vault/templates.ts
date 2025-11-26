import fs from "fs/promises";
import path from "path";

const TEMPLATES_DIR_NAME = "_templates";
const CARDS_SUBDIR = "cards";
const ADDONS_SUBDIR = "addons";

/**
 * Attempts to read a file, returning its content or null if not found.
 * @param filePath The absolute path to the file.
 * @returns The file content as a string, or null.
 */
async function tryReadFile(filePath: string): Promise<string | null> {
  try {
    return await fs.readFile(filePath, "utf-8");
  } catch (error: any) {
    if (error.code === "ENOENT") {
      return null; // File not found is an expected case.
    }
    // For other errors, re-throw.
    throw error;
  }
}

/**
 * Retrieves the template content for a specific card type.
 *
 * It follows this fallback order:
 * 1. Project-specific template: /projets/<project>/_templates/cards/<type>.md
 * 2. Global template: /projets/_templates/cards/<type>.md
 * 3. A minimal, code-generated template.
 *
 * @param type - The type of card (e.g., "task", "bug").
 * @param projectPath - The absolute path to the project directory (e.g., /path/to/projets/mon-projet).
 * @returns A promise that resolves to the template content string.
 */
export async function getCardTemplate(
  type: string,
  projectPath: string
): Promise<string> {
  const fileName = `${type}.md`;
  
  // 1. Check for project-specific template
  const projectTemplatePath = path.join(
    projectPath,
    TEMPLATES_DIR_NAME,
    CARDS_SUBDIR,
    fileName
  );
  let content = await tryReadFile(projectTemplatePath);
  if (content !== null) {
    console.log(`[Templates] Using project template for card type: ${type}`);
    return content;
  }

  // 2. Check for global template (one level up from projectPath)
  const globalTemplatePath = path.join(
    projectPath,
    "..",
    TEMPLATES_DIR_NAME,
    CARDS_SUBDIR,
    fileName
  );
  content = await tryReadFile(globalTemplatePath);
  if (content !== null) {
    console.log(`[Templates] Using global template for card type: ${type}`);
    return content;
  }
  
  // 3. Fallback to minimal generated template
  console.log(`[Templates] No template found for card type '${type}', using minimal fallback.`);
  return `--- 
type: ${type}
title: ""
---

`;
}

/**
 * Retrieves the template content for a specific addon.
 *
 * It follows this fallback order:
 * 1. Project-specific addon: /projets/<project>/_templates/addons/<name>.md
 * 2. Global addon: /projets/_templates/addons/<name>.md
 * 3. A minimal, code-generated addon snippet based on the name.
 *
 * @param name - The name of the addon (e.g., "checklist").
 * @param projectPath - The absolute path to the project directory (e.g., /path/to/projets/mon-projet).
 * @returns A promise that resolves to the addon content string.
 */
export async function getAddonTemplate(
  name: string,
  projectPath: string
): Promise<string> {
  const fileName = `${name}.md`;
  
  // 1. Check for project-specific addon
  const projectAddonPath = path.join(
    projectPath,
    TEMPLATES_DIR_NAME,
    ADDONS_SUBDIR,
    fileName
  );
  let content = await tryReadFile(projectAddonPath);
  if (content !== null) {
    console.log(`[Templates] Using project addon for: ${name}`);
    return content;
  }

  // 2. Check for global addon
  const globalAddonPath = path.join(
    projectPath,
    "..",
    TEMPLATES_DIR_NAME,
    ADDONS_SUBDIR,
    fileName
  );
  content = await tryReadFile(globalAddonPath);
  if (content !== null) {
    console.log(`[Templates] Using global addon for: ${name}`);
    return content;
  }

  // 3. Fallback to generated snippet
  console.log(`[Templates] No template found for addon '${name}', using minimal fallback.`);
  switch (name) {
    case "checklist":
      return `## Checklist\n- [ ] Item 1\n- [ ] Item 2`;
    case "meeting-notes":
      return `## Notes de réunion\n**Date:** ${new Date().toLocaleDateString()}\n**Participants:** \n\n### Points discutés\n- ...`;
    default:
      return `## ${name}`;
  }
}
