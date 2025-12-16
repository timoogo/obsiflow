import fs from "fs/promises";
import path from "path";
import { getProjectAbsPath } from "@/lib/vault/card-actions";

export type ContextFilePathInfo = {
  projectRoot: string;
  embedsRoot: string;
  cardEmbedDir: string;
  fileName: string;
  filePath: string;
};

export type EnsureContextFileResult = ContextFilePathInfo & {
  created: boolean;
};

const EMBEDS_DIR_NAME = "_embeds";

function buildSkeletonContent(fileName: string) {
  return `# ${fileName}

## functions

## constants
`;
}

function sanitizeContextFileId(contextFileId: string) {
  if (!contextFileId || typeof contextFileId !== "string") {
    throw new Error("Invalid contextFileId");
  }
  const trimmed = contextFileId.trim();
  if (!trimmed) {
    throw new Error("Invalid contextFileId");
  }
  if (trimmed.includes("/") || trimmed.includes("\\")) {
    throw new Error("contextFileId cannot contain path separators");
  }
  return trimmed;
}

function normalizeCardId(cardId: string) {
  if (!cardId || typeof cardId !== "string") {
    throw new Error("cardId is required");
  }
  const trimmed = cardId.trim();
  if (!trimmed) {
    throw new Error("cardId is required");
  }
  return trimmed.replace(/^[/\\]+/, "");
}

function resolveWithin(baseDir: string, relativePath: string) {
  const normalizedBase = path.resolve(baseDir);
  const target = path.resolve(normalizedBase, relativePath);
  const relative = path.relative(normalizedBase, target);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error("Resolved path escapes embeds directory");
  }
  return target;
}

export function getContextFilePathInfo(
  projectId: string,
  cardId: string,
  contextFileId: string
): ContextFilePathInfo {
  if (!projectId || typeof projectId !== "string") {
    throw new Error("projectId is required");
  }

  const projectRoot = getProjectAbsPath(projectId);
  const embedsRoot = path.join(projectRoot, EMBEDS_DIR_NAME);
  const normalizedCardId = normalizeCardId(cardId);
  const contextId = sanitizeContextFileId(contextFileId);
  const cardEmbedDir = resolveWithin(embedsRoot, normalizedCardId);
  const fileName = `${contextId}.md`;
  const filePath = path.join(cardEmbedDir, fileName);

  return {
    projectRoot,
    embedsRoot,
    cardEmbedDir,
    fileName,
    filePath,
  };
}

export async function ensureContextFile(
  projectId: string,
  cardId: string,
  contextFileId: string
): Promise<EnsureContextFileResult> {
  const info = getContextFilePathInfo(projectId, cardId, contextFileId);
  await fs.mkdir(info.cardEmbedDir, { recursive: true });

  try {
    await fs.writeFile(info.filePath, buildSkeletonContent(info.fileName), {
      encoding: "utf8",
      flag: "wx",
    });
    return { ...info, created: true };
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code === "EEXIST") {
      return { ...info, created: false };
    }
    throw error;
  }
}
