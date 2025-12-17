import { NextResponse } from "next/server";
import fs from "fs/promises";
import { ensureContextFile } from "@/lib/context-files/storage";

type SymbolEntry = {
  name: string;
};

type ParsedSymbols = {
  functions: SymbolEntry[];
  constants: SymbolEntry[];
};

function parseSymbolsFromContent(content: string): ParsedSymbols {
  if (!content) {
    return { functions: [], constants: [] };
  }

  const normalized = content.replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");
  const seen = {
    functions: new Set<string>(),
    constants: new Set<string>(),
  };
  const buckets: ParsedSymbols = { functions: [], constants: [] };

  type Section = "functions" | "constants" | null;
  let currentSection: Section = null;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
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

    const match = trimmed.match(/^###\s+(.+?)\s*$/);
    if (!match) {
      continue;
    }

    const name = match[1].trim();
    if (!name) {
      continue;
    }

    const bucket = currentSection === "functions" ? "functions" : "constants";
    if (seen[bucket].has(name)) {
      continue;
    }
    seen[bucket].add(name);
    buckets[bucket].push({ name });
  }

  return buckets;
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const projectId = url.searchParams.get("projectId")?.trim() ?? "";
    const cardId = url.searchParams.get("cardId")?.trim() ?? "";
    const contextFileId =
      url.searchParams.get("contextFileId")?.trim() ?? "";

    if (!projectId || !cardId || !contextFileId) {
      return NextResponse.json(
        {
          error: "projectId, cardId et contextFileId sont requis.",
        },
        { status: 400 }
      );
    }

    const { filePath } = await ensureContextFile(
      projectId,
      cardId,
      contextFileId
    );

    const rawContent = await fs.readFile(filePath, "utf8").catch(() => "");
    const symbols = parseSymbolsFromContent(rawContent);

    return NextResponse.json({
      ok: true,
      symbols,
    });
  } catch (error) {
    console.error("[obsiflow/context-files/symbols]", error);
    const message =
      error instanceof Error
        ? error.message
        : "Impossible de récupérer les symboles.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
