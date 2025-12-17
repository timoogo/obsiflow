import fs from "fs/promises";
import { ensureContextFile } from "@/lib/context-files/storage";

export type CommentBlockLocation =
  | "comments"
  | "functions"
  | "constants"
  | "none";

type SectionKey = Exclude<CommentBlockLocation, "none">;

const SECTION_HEADINGS: Record<SectionKey, string> = {
  comments: "## comments",
  functions: "## functions",
  constants: "## constants",
};

type NormalizedContent = {
  lines: string[];
  newline: "\n" | "\r\n";
};

function normalizeNewlines(content: string): NormalizedContent {
  if (!content) {
    return { lines: [], newline: "\n" };
  }
  if (content.includes("\r\n")) {
    return { lines: content.replace(/\r\n/g, "\n").split("\n"), newline: "\r\n" };
  }
  return { lines: content.split("\n"), newline: "\n" };
}

function restoreNewlineStyle(content: string, newline: "\n" | "\r\n") {
  if (newline === "\n") {
    return content;
  }
  return content.replace(/\n/g, "\r\n");
}

function ensureTrailingNewline(value: string) {
  if (!value) {
    return "";
  }
  return value.endsWith("\n") ? value : `${value}\n`;
}

type SectionBounds = {
  key: SectionKey;
  headingIndex: number;
  start: number;
  end: number;
};

function findSectionBounds(
  lines: string[],
  key: SectionKey
): SectionBounds | null {
  const heading = SECTION_HEADINGS[key];
  const normalizedHeading = heading.toLowerCase();
  for (let index = 0; index < lines.length; index += 1) {
    if (lines[index].trim().toLowerCase() !== normalizedHeading) {
      continue;
    }
    let end = lines.length;
    for (let cursor = index + 1; cursor < lines.length; cursor += 1) {
      const candidate = lines[cursor].trimStart();
      if (candidate.startsWith("## ")) {
        end = cursor;
        break;
      }
    }
    return {
      key,
      headingIndex: index,
      start: index + 1,
      end,
    };
  }
  return null;
}

function ensureCommentsSection(lines: string[]) {
  const existing = findSectionBounds(lines, "comments");
  if (existing) {
    return existing;
  }
  if (lines.length > 0 && lines[lines.length - 1].trim() !== "") {
    lines.push("");
  }
  const headingIndex = lines.length;
  lines.push("## Comments", "");
  return {
    key: "comments" as const,
    headingIndex,
    start: headingIndex + 1,
    end: headingIndex + 1,
  };
}

function findBlockRangeInSection(
  lines: string[],
  symbolName: string,
  section: SectionBounds
): { start: number; end: number } | null {
  const targetHeading = `### ${symbolName}`.trim();
  for (let index = section.start; index < section.end; index += 1) {
    if (lines[index].trim() !== targetHeading) {
      continue;
    }
    let end = section.end;
    for (let cursor = index + 1; cursor < section.end; cursor += 1) {
      if (lines[cursor].trim().startsWith("### ")) {
        end = cursor;
        break;
      }
    }
    return { start: index, end };
  }
  return null;
}

function buildBlockLines(symbolName: string, content: string): string[] {
  const normalizedContent = content.replace(/\r\n/g, "\n");
  const payloadLines =
    normalizedContent.length > 0 ? normalizedContent.split("\n") : [];
  const lines = [`### ${symbolName}`];
  lines.push(...payloadLines);
  lines.push("");
  return lines;
}

function searchBlock(
  lines: string[],
  symbolName: string
): {
  location: CommentBlockLocation;
  blockRange: { start: number; end: number } | null;
  section: SectionBounds | null;
} {
  const order: SectionKey[] = ["comments", "functions", "constants"];
  for (const key of order) {
    const section = findSectionBounds(lines, key);
    if (!section) continue;
    const blockRange = findBlockRangeInSection(lines, symbolName, section);
    if (blockRange) {
      return { location: key, blockRange, section };
    }
  }
  return { location: "none", blockRange: null, section: null };
}

function removeBlockFromSection(
  lines: string[],
  symbolName: string,
  key: SectionKey
): boolean {
  const section = findSectionBounds(lines, key);
  if (!section) {
    return false;
  }
  const blockRange = findBlockRangeInSection(lines, symbolName, section);
  if (!blockRange) {
    return false;
  }
  lines.splice(blockRange.start, blockRange.end - blockRange.start);
  return true;
}

function removeLegacyBlocks(
  lines: string[],
  symbolName: string
): SectionKey | undefined {
  let migratedFrom: SectionKey | undefined;
  (["functions", "constants"] satisfies SectionKey[]).forEach((key) => {
    if (removeBlockFromSection(lines, symbolName, key)) {
      migratedFrom = key;
    }
  });
  return migratedFrom;
}

function normalizeExcessNewlines(value: string) {
  return ensureTrailingNewline(value.replace(/\n{3,}/g, "\n\n"));
}

export function extractCommentBlock(
  rawContent: string,
  symbolName: string
): { exists: boolean; content: string; location: CommentBlockLocation } {
  const { lines } = normalizeNewlines(rawContent);
  if (!lines.length) {
    return { exists: false, content: "", location: "none" };
  }
  const result = searchBlock(lines, symbolName);
  if (!result.blockRange) {
    return { exists: false, content: "", location: "none" };
  }
  const blockLines = lines.slice(
    result.blockRange.start + 1,
    result.blockRange.end
  );
  const joined = blockLines.join("\n").replace(/\s+$/, "");
  return {
    exists: true,
    content: joined,
    location: result.location,
  };
}

export function upsertCommentBlock(
  rawContent: string,
  symbolName: string,
  newContent: string
): { content: string; updated: boolean; migratedFrom?: SectionKey } {
  const { lines, newline } = normalizeNewlines(rawContent);
  const normalizedNewContent = newContent.replace(/\r\n/g, "\n");
  const searchResult = searchBlock(lines, symbolName);
  const migratedFrom = removeLegacyBlocks(lines, symbolName);
  let updated = Boolean(migratedFrom);

  const commentsSection = ensureCommentsSection(lines);
  const updatedCommentsSection = findSectionBounds(lines, "comments");
  const targetSection = updatedCommentsSection ?? commentsSection;
  const existingBlockRange = findBlockRangeInSection(
    lines,
    symbolName,
    targetSection
  );
  const blockLines = buildBlockLines(symbolName, normalizedNewContent);

  if (existingBlockRange) {
    const existingBlock = lines.slice(
      existingBlockRange.start,
      existingBlockRange.end
    );
    const isSame =
      existingBlock.length === blockLines.length &&
      existingBlock.every((line, index) => line === blockLines[index]);
    if (!isSame) {
      lines.splice(
        existingBlockRange.start,
        existingBlockRange.end - existingBlockRange.start,
        ...blockLines
      );
      updated = true;
    }
  } else {
    lines.splice(targetSection.end, 0, ...blockLines);
    updated = true;
  }

  if (!updated) {
    return { content: rawContent, updated: false };
  }

  const joined = normalizeExcessNewlines(lines.join("\n"));
  const finalContent = restoreNewlineStyle(joined, newline);
  return {
    content: finalContent,
    updated: true,
    migratedFrom,
  };
}

export async function readContextFileCommentBlock(
  projectId: string,
  cardId: string,
  contextFileId: string,
  symbolName: string
) {
  const { filePath } = await ensureContextFile(projectId, cardId, contextFileId);
  const rawContent = await fs.readFile(filePath, "utf8").catch(() => "");
  const block = extractCommentBlock(rawContent, symbolName);
  return {
    filePath,
    block,
    rawContent,
  };
}

export async function writeContextFileCommentBlock(
  projectId: string,
  cardId: string,
  contextFileId: string,
  symbolName: string,
  content: string
) {
  const { filePath } = await ensureContextFile(projectId, cardId, contextFileId);
  const original = await fs.readFile(filePath, "utf8").catch(() => "");
  const { content: nextContent, updated, migratedFrom } = upsertCommentBlock(
    original,
    symbolName,
    content
  );
  if (updated) {
    await fs.writeFile(filePath, nextContent, "utf8");
  }
  return {
    filePath,
    nextContent,
    updated,
    migratedFrom,
  };
}

export async function deleteContextFileComment(
  projectId: string,
  cardId: string,
  contextFileId: string,
  symbolName: string
) {
  const { filePath } = await ensureContextFile(projectId, cardId, contextFileId);
  const original = await fs.readFile(filePath, "utf8").catch(() => "");
  const { lines, newline } = normalizeNewlines(original);
  let removed = false;
  (["comments", "functions", "constants"] satisfies SectionKey[]).forEach(
    (key) => {
      if (removeBlockFromSection(lines, symbolName, key)) {
        removed = true;
      }
    }
  );
  if (!removed) {
    return { filePath, removed: false };
  }
  const joined = normalizeExcessNewlines(lines.join("\n"));
  const finalContent = restoreNewlineStyle(joined, newline);
  await fs.writeFile(filePath, finalContent, "utf8");
  return { filePath, removed: true };
}
