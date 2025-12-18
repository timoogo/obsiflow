import { NextResponse } from "next/server";
import fs from "fs/promises";
import { ensureContextFile } from "@/lib/context-files/storage";

type ContextFileMetaResponse = {
  ok: boolean;
  meta: {
    order: string[];
  };
};

function parseFrontmatter(raw: string) {
  const trimmed = raw.trim();
  if (!trimmed.startsWith("---")) {
    return { frontmatter: "", body: raw };
  }
  const endIndex = trimmed.indexOf("\n---", 3);
  if (endIndex === -1) {
    return { frontmatter: "", body: raw };
  }
  const fmContent = trimmed.slice(3, endIndex + 1).trim();
  const bodyStart = raw.indexOf("---", raw.indexOf("---") + 3);
  const body = raw.slice(bodyStart + 3);
  return { frontmatter: fmContent, body };
}

function extractOrderFromFrontmatter(content: string): string[] {
  if (!content.trim()) {
    return [];
  }
  const lines = content.split(/\r?\n/);
  const order: string[] = [];
  let withinOrder = false;
  let orderIndent = "";
  for (const line of lines) {
    const trimmed = line.trim();
    if (!withinOrder) {
      if (trimmed === "obsiflow:" || trimmed.startsWith("obsiflow:")) {
        continue;
      }
      if (trimmed === "comments:" || trimmed.startsWith("comments:")) {
        continue;
      }
      const orderMatch = line.match(/^(\s*)order:\s*\[/);
      if (orderMatch) {
        withinOrder = true;
        orderIndent = orderMatch[1] ?? "";
        const inline = line.slice(line.indexOf("[") + 1);
        const closingIndex = inline.indexOf("]");
        if (closingIndex !== -1) {
          const values = inline
            .slice(0, closingIndex)
            .split(",")
            .map((value) => value.trim().replace(/^:+/, "").replace(/^['"]|['"]$/g, ""))
            .filter(Boolean);
          order.push(...values);
          withinOrder = false;
        }
        continue;
      }
      continue;
    }
    if (line.startsWith(orderIndent) && line.trim().startsWith("-")) {
      const name = line
        .slice(line.indexOf("-") + 1)
        .trim()
        .replace(/^['"]|['"]$/g, "");
      if (name) {
        order.push(name);
      }
      continue;
    }
    if (line.trim() === "" || /^\s+#/.test(line)) {
      continue;
    }
    withinOrder = false;
  }
  return order;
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
    const { frontmatter } = parseFrontmatter(rawContent);
    const order = extractOrderFromFrontmatter(frontmatter);

    const response: ContextFileMetaResponse = {
      ok: true,
      meta: {
        order,
      },
    };
    return NextResponse.json(response);
  } catch (error) {
    console.error("[obsiflow/context-files/meta]", error);
    const message =
      error instanceof Error
        ? error.message
        : "Impossible de récupérer les métadonnées.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
