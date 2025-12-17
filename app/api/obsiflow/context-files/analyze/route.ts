import { NextResponse } from "next/server";
import path from "path";
import fs from "fs/promises";
import { ensureContextFile } from "@/lib/context-files/storage";
import {
  extractTopLevelSymbols,
  updateContextFileEmbed,
} from "@/lib/context-files/analyzer";
import { getRepoRootPath } from "@/lib/workspaces/registry";
const ALLOWED_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".jsx"]);

type AnalyzeRequestBody = {
  projectId?: string;
  cardId?: string;
  contextFileId?: string;
  path?: string;
};

type AnalyzeResponsePayload = {
  ok?: boolean;
  created?: boolean;
  updated?: boolean;
  stats?: {
    functionsFound: number;
    constantsFound: number;
    functionsAdded: number;
    constantsAdded: number;
  };
  symbols?: {
    functions: { name: string; documented?: boolean }[];
    constants: { name: string; documented?: boolean }[];
  };
  error?: string;
};

function resolveRepoFilePath(repoRoot: string, requestedPath: string) {
  let normalized = requestedPath.trim();
  if (normalized.startsWith("@/")) {
    normalized = normalized.slice(2);
  } else if (normalized.startsWith("@")) {
    normalized = normalized.slice(1);
  }
  normalized = normalized.replace(/^[/\\]+/, "");
  if (!normalized) {
    throw new Error("Le chemin du fichier est requis.");
  }
  const absolutePath = path.resolve(repoRoot, normalized);
  const relative = path.relative(repoRoot, absolutePath);
  if (
    relative.startsWith("..") ||
    path.isAbsolute(relative)
  ) {
    throw new Error("Chemin de fichier invalide.");
  }
  return absolutePath;
}

type DocumentedSymbols = {
  functions: Set<string>;
  constants: Set<string>;
};

async function readDocumentedSymbols(filePath: string): Promise<DocumentedSymbols> {
  try {
    const raw = await fs.readFile(filePath, "utf8");
    const normalized = raw.replace(/\r\n/g, "\n");
    const lines = normalized.split("\n");
    const documented: DocumentedSymbols = {
      functions: new Set<string>(),
      constants: new Set<string>(),
    };
    let currentSection: "functions" | "constants" | null = null;
    for (const line of lines) {
      const trimmed = line.trim();
      const lower = trimmed.toLowerCase();
      if (lower === "## functions") {
        currentSection = "functions";
        continue;
      }
      if (lower === "## constants") {
        currentSection = "constants";
        continue;
      }
      if (trimmed.startsWith("## ")) {
        currentSection = null;
        continue;
      }
      if (!currentSection) {
        continue;
      }
      const headingMatch = trimmed.match(/^###\s+(.+?)\s*$/);
      if (headingMatch) {
        documented[currentSection].add(headingMatch[1]);
      }
    }
    return documented;
  } catch {
    return {
      functions: new Set<string>(),
      constants: new Set<string>(),
    };
  }
}

export async function POST(request: Request) {
  try {
    const body: AnalyzeRequestBody = await request.json().catch(() => ({}));
    const projectId = typeof body.projectId === "string" ? body.projectId.trim() : "";
    const cardId = typeof body.cardId === "string" ? body.cardId.trim() : "";
    const contextFileId =
      typeof body.contextFileId === "string" ? body.contextFileId.trim() : "";
    const requestedPath = typeof body.path === "string" ? body.path.trim() : "";

    if (!projectId || !cardId || !contextFileId || !requestedPath) {
      return NextResponse.json(
        { error: "projectId, cardId, contextFileId et path sont requis." },
        { status: 400 }
      );
    }

    let repoRoot: string;
    try {
      repoRoot = getRepoRootPath(projectId);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Impossible de résoudre le repo du projet.";
      return NextResponse.json({ error: message }, { status: 400 });
    }

    let sourcePath: string;
    try {
      sourcePath = resolveRepoFilePath(repoRoot, requestedPath);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Chemin de fichier invalide.";
      return NextResponse.json({ error: message }, { status: 400 });
    }

    const extension = path.extname(sourcePath).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(extension)) {
      return NextResponse.json(
        { error: "Ce type de fichier n'est pas pris en charge." },
        { status: 400 }
      );
    }

    let sourceContent: string;
    try {
      sourceContent = await fs.readFile(sourcePath, "utf8");
    } catch (error) {
      const code = (error as NodeJS.ErrnoException)?.code;
      if (code === "ENOENT") {
        return NextResponse.json(
          { error: "Fichier repo introuvable." },
          { status: 404 }
        );
      }
      throw error;
    }

    const ensureResult = await ensureContextFile(
      projectId,
      cardId,
      contextFileId
    );

    const symbols = extractTopLevelSymbols(sourceContent, sourcePath);
    const updateResult = await updateContextFileEmbed(
      ensureResult.filePath,
      symbols
    );
    const documentedSymbols = await readDocumentedSymbols(ensureResult.filePath);

    const payload: AnalyzeResponsePayload = {
      ok: true,
      created: ensureResult.created,
      updated: updateResult.updated,
      stats: {
        functionsFound: symbols.functions.length,
        constantsFound: symbols.constants.length,
        functionsAdded: updateResult.stats.functionsAdded,
        constantsAdded: updateResult.stats.constantsAdded,
      },
      symbols: {
        functions: symbols.functions.map((name) => ({
          name,
          documented: documentedSymbols.functions.has(name),
        })),
        constants: symbols.constants.map((name) => ({
          name,
          documented: documentedSymbols.constants.has(name),
        })),
      },
    };

    return NextResponse.json(payload);
  } catch (error) {
    console.error("[obsiflow/context-files/analyze]", error);
    const message =
      error instanceof Error
        ? error.message
        : "Impossible d'analyser le ContextFile.";
    return NextResponse.json(
      { error: message },
      {
        status: 500,
      }
    );
  }
}
