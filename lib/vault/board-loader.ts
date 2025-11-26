import fs from "fs/promises";
import path from "path";
import matter from "gray-matter";
import { BoardDTO, BoardColumnId, CardId, InvalidCard } from "./types";
import workspaces from "@/workspaces.json";

interface GlobalSettings {
  projectId: string;
  projectName: string;
  columnsOrder: BoardColumnId[];
}

/**
 * Parses a markdown file with YAML frontmatter.
 * Catches parsing errors.
 */
function safelyParseFrontmatter(
  fileContent: string,
  filePath: string
): { data: any; content: string; error?: string } {
  try {
    const parsed = matter(fileContent);
    return { ...parsed, error: undefined };
  } catch (e: any) {
    console.error(
      `[BoardLoader] YAML parsing error in ${filePath}: ${e.message}`
    );
    return { data: {}, content: fileContent, error: e.message };
  }
}

/**
 * Strip TOUS les blocs de frontmatter `--- ... ---` du fichier,
 * même si plusieurs se succèdent.
 */
function stripAllFrontmatter(raw: string): string {
  const lines = raw.split(/\r?\n/);
  let inYaml = false;
  const body: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed === "---") {
      inYaml = !inYaml;
      continue; // on ne garde jamais les lignes `---`
    }
    if (!inYaml) {
      body.push(line);
    }
  }

  return body.join("\n").trim();
}

/**
 * Validates a card's parsed data.
 */
function validateCardData(data: any): { isValid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!data || Object.keys(data).length === 0) {
    errors.push("empty frontmatter");
  }
  if (!data.type) {
    errors.push("missing type");
  }
  return { isValid: errors.length === 0, errors };
}

/**
 * Extracts the card ID (short UUID) from its filename.
 */
function getCardIdFromFileName(fileName: string): CardId | null {
  const match = fileName.match(/^(?:[a-z]+)-([a-z0-9]+)\.md$/);
  return match ? match[1] : null;
}

/**
 * Handles an invalid card by moving it to the _invalid folder and annotating it.
 * Important: on nettoie TOUT l'ancien frontmatter avant de réécrire le fichier,
 * pour éviter d'empiler plusieurs blocs `---`.
 */
async function handleInvalidCard(
  originalPath: string,
  projectPath: string,
  rawContent: string,
  reasons: string[]
): Promise<InvalidCard> {
  const fileName = path.basename(originalPath);
  const invalidPath = path.join(projectPath, "_invalid", fileName);
  const relativeOriginalPath = path.relative(projectPath, originalPath);

  const trace = {
    from: relativeOriginalPath,
    date: new Date().toISOString(),
    reason: reasons,
  };

  const newFrontmatter = `--- 
_trace:
  from: "${trace.from}"
  date: "${trace.date}"
  reason:
${reasons.map((r) => `    - "${r}"`).join("\n")}
_corrected: false
---
`;

  // On essaie de parser l'ancien contenu pour récupérer le YAML initial (si possible),
  // mais on NE s'en sert plus pour le body.
  const parsedOld = safelyParseFrontmatter(rawContent, originalPath);

  // On vire tous les blocs `--- ... ---` pour repartir d'un body propre
  const cleanedBody = stripAllFrontmatter(rawContent);

  // On reconstruit un fichier propre : UN SEUL frontmatter + body nettoyé
  const newContent = `${newFrontmatter}\n${cleanedBody ? `${cleanedBody}\n` : ""}`;

  await fs.writeFile(invalidPath, newContent);
  await fs.unlink(originalPath);
  console.log(
    `[BoardLoader] Moved invalid card ${fileName} to _invalid folder.`
  );

  return {
    path: path.relative(projectPath, invalidPath),
    trace,
    // best effort: si on avait réussi à parser avant l'invalidation (cas YAML OK mais missing type)
    rawYaml: parsedOld.error ? undefined : parsedOld.data,
  };
}

export async function getBoardFromFs(projectId: string): Promise<BoardDTO> {
  const exampleWorkspace = workspaces.find((ws) => ws.name === "Example");
  if (!exampleWorkspace) throw new Error("Workspace 'Example' not found");

  const projectPath = path.join(process.cwd(), exampleWorkspace.path, projectId);
  const globalSettingsPath = path.join(projectPath, "_global_settings.md");
  const invalidDirPath = path.join(projectPath, "_invalid");

  await fs.mkdir(invalidDirPath, { recursive: true });

  const globalSettingsFile = matter(await fs.readFile(globalSettingsPath, "utf8"));
  const settings = globalSettingsFile.data as GlobalSettings;

  const board: BoardDTO = {
    workspace: "Example",
    projectId: settings.projectId,
    projectName: settings.projectName,
    columnsOrder: settings.columnsOrder,
    columns: {},
    cards: {},
    invalidCards: [],
  };

  for (const columnId of settings.columnsOrder) {
    const isCoreColumn = ["todo", "doing", "done"].includes(columnId);
    const columnDir = isCoreColumn
      ? path.join(projectPath, columnId)
      : path.join(projectPath, "_extras", columnId);

    try {
      const columnSettingsPath = path.join(columnDir, "_settings.md");
      const columnSettingsFile = matter(
        await fs.readFile(columnSettingsPath, "utf8")
      );

      board.columns[columnId] = {
        id: columnId,
        path: path.relative(projectPath, columnDir),
        kind: isCoreColumn ? "core" : "custom",
        settings: columnSettingsFile.data,
        cardIds: [],
      };

      const files = await fs.readdir(columnDir);
      for (const fileName of files) {
        if (!fileName.endsWith(".md") || fileName.startsWith("_")) continue;

        const cardPath = path.join(columnDir, fileName);
        const rawContent = await fs.readFile(cardPath, "utf8");

        const { data, content, error: parsingError } = safelyParseFrontmatter(
          rawContent,
          cardPath
        );
        const { isValid, errors: validationErrors } = validateCardData(data);

        if (parsingError || !isValid) {
          const reasons = [
            ...(parsingError ? ["invalid yaml"] : []),
            ...validationErrors,
          ];
          const invalidCard = await handleInvalidCard(
            cardPath,
            projectPath,
            rawContent,
            reasons
          );
          board.invalidCards.push(invalidCard);
          continue;
        }

        const cardId = getCardIdFromFileName(fileName);
        if (!cardId) continue;

        const { _sys, ...yaml } = data;

        board.cards[cardId] = {
          id: cardId,
          columnId,
          path: path.relative(projectPath, cardPath),
          yaml,
          sys: _sys,
          content: content.trim(),
        };

        board.columns[columnId].cardIds.push(cardId);
      }
    } catch (e) {
      console.error(
        `[BoardLoader] Failed to load column '${columnId}':`,
        e
      );
      board.columnsOrder = board.columnsOrder.filter((id) => id !== columnId);
    }
  }

  // Lecture des cartes déjà présentes dans _invalid/
  const invalidFiles = await fs.readdir(invalidDirPath);
  for (const fileName of invalidFiles) {
    const invalidPath = path.join(invalidDirPath, fileName);

    if (board.invalidCards.some((c) => c.path.endsWith(fileName))) continue;

    const rawContent = await fs.readFile(invalidPath, "utf8");
    const { data } = safelyParseFrontmatter(rawContent, invalidPath);

    board.invalidCards.push({
      path: path.relative(projectPath, invalidPath),
      trace: data._trace,
      rawYaml: data,
    });
  }

  return board;
}
