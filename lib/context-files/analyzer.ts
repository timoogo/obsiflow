import fs from "fs/promises";
import path from "path";
import ts from "typescript";

export type ExtractedSymbols = {
  functions: string[];
  constants: string[];
};

export type EmbedUpdateResult = {
  updated: boolean;
  stats: {
    functionsAdded: number;
    constantsAdded: number;
  };
};

const SECTION_FUNCTIONS = "functions";
const SECTION_CONSTANTS = "constants";

function resolveScriptKind(filePath: string): ts.ScriptKind {
  const extension = path.extname(filePath).toLowerCase();
  switch (extension) {
    case ".ts":
      return ts.ScriptKind.TS;
    case ".tsx":
      return ts.ScriptKind.TSX;
    case ".jsx":
      return ts.ScriptKind.JSX;
    case ".js":
    default:
      return ts.ScriptKind.JS;
  }
}

function collectIdentifiers(name: ts.BindingName): string[] {
  if (ts.isIdentifier(name)) {
    return [name.text];
  }
  return [];
}

function unwrapExpression(expression: ts.Expression): ts.Expression {
  if (
    ts.isAsExpression(expression) ||
    ts.isTypeAssertionExpression(expression) ||
    ts.isSatisfiesExpression?.(expression)
  ) {
    return unwrapExpression(expression.expression);
  }
  if (ts.isParenthesizedExpression(expression)) {
    return unwrapExpression(expression.expression);
  }
  return expression;
}

export function extractTopLevelSymbols(
  sourceText: string,
  filePath: string
): ExtractedSymbols {
  const sourceFile = ts.createSourceFile(
    filePath,
    sourceText,
    ts.ScriptTarget.Latest,
    true,
    resolveScriptKind(filePath)
  );

  const functions: string[] = [];
  const constants: string[] = [];
  const seenFunctions = new Set<string>();
  const seenConstants = new Set<string>();

  for (const statement of sourceFile.statements) {
    if (ts.isFunctionDeclaration(statement) && statement.name) {
      const name = statement.name.text;
      if (!seenFunctions.has(name)) {
        seenFunctions.add(name);
        functions.push(name);
      }
      continue;
    }

    if (ts.isVariableStatement(statement)) {
      const isConst =
        (ts.getCombinedNodeFlags(statement.declarationList) &
          ts.NodeFlags.Const) ===
        ts.NodeFlags.Const;
      if (!isConst) {
        continue;
      }
      for (const declaration of statement.declarationList.declarations) {
        const identifiers = collectIdentifiers(declaration.name);
        if (!identifiers.length) {
          continue;
        }
        const initializer = declaration.initializer
          ? unwrapExpression(declaration.initializer)
          : null;
        const treatAsFunction =
          initializer &&
          (ts.isArrowFunction(initializer) ||
            ts.isFunctionExpression(initializer));

        identifiers.forEach((identifier) => {
          if (treatAsFunction) {
            if (!seenFunctions.has(identifier)) {
              seenFunctions.add(identifier);
              functions.push(identifier);
            }
          } else {
            if (!seenConstants.has(identifier)) {
              seenConstants.add(identifier);
              constants.push(identifier);
            }
          }
        });
      }
    }
  }

  return { functions, constants };
}

function ensureSection(lines: string[], heading: string) {
  const normalizedHeading = `## ${heading}`;
  const targetLower = normalizedHeading.toLowerCase();
  const alreadyPresent = lines.some(
    (line) => line.trim().toLowerCase() === targetLower
  );
  if (alreadyPresent) {
    return false;
  }
  if (lines.length > 0 && lines[lines.length - 1].trim() !== "") {
    lines.push("");
  }
  lines.push(normalizedHeading, "");
  return true;
}

type SectionBounds = {
  headingLine: number;
  contentStart: number;
  end: number;
};

function findSectionBounds(lines: string[], heading: string): SectionBounds | null {
  const target = `## ${heading}`;
  const targetLower = target.toLowerCase();
  for (let index = 0; index < lines.length; index += 1) {
    if (lines[index].trim().toLowerCase() !== targetLower) {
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
      headingLine: index,
      contentStart: index + 1,
      end,
    };
  }
  return null;
}

function appendEntriesToSection(
  lines: string[],
  heading: string,
  entries: string[]
) {
  if (!entries.length) {
    return 0;
  }
  const bounds = findSectionBounds(lines, heading);
  if (!bounds) {
    return 0;
  }
  const existing = new Set<string>();
  for (
    let index = bounds.contentStart;
    index < bounds.end;
    index += 1
  ) {
    const line = lines[index];
    const match = line.match(/^###\s+(.+?)\s*$/);
    if (match) {
      existing.add(match[1]);
    }
  }
  const additions = entries.filter((entry) => !existing.has(entry));
  if (!additions.length) {
    return 0;
  }
  const payload = additions.flatMap((entry) => [`### ${entry}`, ""]);
  lines.splice(bounds.end, 0, ...payload);
  return additions.length;
}

function normalizeNewlines(content: string) {
  if (!content) {
    return { normalized: "", newline: "\n" };
  }
  if (content.includes("\r\n")) {
    return { normalized: content.replace(/\r\n/g, "\n"), newline: "\r\n" };
  }
  return { normalized: content, newline: "\n" };
}

function restoreNewlineStyle(content: string, newline: string) {
  if (newline === "\n") {
    return content;
  }
  return content.replace(/\n/g, "\r\n");
}

function ensureTrailingNewline(content: string) {
  if (!content) {
    return "";
  }
  return content.endsWith("\n") ? content : `${content}\n`;
}

export async function updateContextFileEmbed(
  filePath: string,
  symbols: ExtractedSymbols
): Promise<EmbedUpdateResult> {
  const original = await fs.readFile(filePath, "utf8").catch(() => "");
  const { normalized, newline } = normalizeNewlines(original);
  const lines =
    normalized.length > 0 ? normalized.split("\n") : [];

  const sectionCreatedFunctions = ensureSection(lines, SECTION_FUNCTIONS);
  const sectionCreatedConstants = ensureSection(lines, SECTION_CONSTANTS);

  const functionsAdded = appendEntriesToSection(
    lines,
    SECTION_FUNCTIONS,
    symbols.functions
  );
  const constantsAdded = appendEntriesToSection(
    lines,
    SECTION_CONSTANTS,
    symbols.constants
  );

  const hasChanges =
    sectionCreatedFunctions ||
    sectionCreatedConstants ||
    functionsAdded > 0 ||
    constantsAdded > 0;

  if (!hasChanges) {
    return {
      updated: false,
      stats: {
        functionsAdded: 0,
        constantsAdded: 0,
      },
    };
  }

  const joined = lines.join("\n");
  const finalNormalized = ensureTrailingNewline(joined);
  const finalContent = restoreNewlineStyle(finalNormalized, newline);
  await fs.writeFile(filePath, finalContent, "utf8");

  return {
    updated: true,
    stats: {
      functionsAdded,
      constantsAdded,
    },
  };
}
