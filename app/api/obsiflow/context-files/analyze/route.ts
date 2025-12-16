import { NextResponse } from "next/server";
import path from "path";
import fs from "fs/promises";
import { ensureContextFile } from "@/lib/context-files/storage";
import {
  extractTopLevelSymbols,
  updateContextFileEmbed,
} from "@/lib/context-files/analyzer";

const WORKSPACE_ROOT = path.resolve(process.cwd());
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
  error?: string;
};

function resolveWorkspaceFilePath(requestedPath: string) {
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
  const absolutePath = path.resolve(WORKSPACE_ROOT, normalized);
  const relative = path.relative(WORKSPACE_ROOT, absolutePath);
  if (
    relative.startsWith("..") ||
    path.isAbsolute(relative)
  ) {
    throw new Error("Chemin de fichier invalide.");
  }
  return absolutePath;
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

    let sourcePath: string;
    try {
      sourcePath = resolveWorkspaceFilePath(requestedPath);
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
          { error: "Fichier source introuvable." },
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
