import { NextResponse } from "next/server";
import fs from "fs/promises";
import { ensureContextFile } from "@/lib/context-files/storage";

type MetaUpsertBody = {
  projectId?: string;
  cardId?: string;
  contextFileId?: string;
  order?: string[];
};

function isValidOrder(order: unknown): order is string[] {
  return (
    Array.isArray(order) &&
    order.every((entry) => typeof entry === "string" && entry.trim().length > 0)
  );
}

function buildOrderYaml(order: string[], indent: string) {
  const normalizedIndent = indent ?? "  ";
  const lines = [`${normalizedIndent}order:`];
  order.forEach((symbolName) => {
    lines.push(`${normalizedIndent}  - ${symbolName}`);
  });
  return lines.join("\n");
}

function upsertFrontmatterOrder(
  raw: string,
  order: string[]
): { content: string; updated: boolean } {
  if (!order.length) {
    if (!raw.includes("obsiflow:") && !raw.includes("obsiflow\n")) {
      return { content: raw, updated: false };
    }
  }
  const separator = "---";
  if (!raw.trim().startsWith(separator)) {
    const newFrontmatter = [
      "---",
      "obsiflow:",
      "  comments:",
      buildOrderYaml(order, "    "),
      "---",
      raw.trim(),
      "",
    ].join("\n");
    return { content: newFrontmatter, updated: true };
  }
  const firstEnd = raw.indexOf(separator, raw.indexOf(separator) + separator.length);
  if (firstEnd === -1) {
    return { content: raw, updated: false };
  }
  const frontmatterContent = raw.slice(
    raw.indexOf(separator) + separator.length,
    firstEnd
  );
  const body = raw.slice(firstEnd + separator.length);
  const lines = frontmatterContent.split(/\r?\n/);
  let obsiflowStart = lines.findIndex((line) =>
    line.trim().toLowerCase().startsWith("obsiflow")
  );
  const frontmatterLines = [...lines];
  if (obsiflowStart === -1) {
    frontmatterLines.push("obsiflow:", "  comments:");
    frontmatterLines.push(buildOrderYaml(order, "    "));
  } else {
    const commentsStart = frontmatterLines.findIndex(
      (line, index) =>
        index > obsiflowStart &&
        line.trim().toLowerCase().startsWith("comments")
    );
    if (commentsStart === -1) {
      frontmatterLines.splice(obsiflowStart + 1, 0, "  comments:");
      frontmatterLines.splice(obsiflowStart + 2, 0, buildOrderYaml(order, "    "));
    } else {
      let nextSection = frontmatterLines.length;
      for (let index = commentsStart + 1; index < frontmatterLines.length; index += 1) {
        const trimmed = frontmatterLines[index].trim();
        if (!trimmed) continue;
        if (!trimmed.startsWith("-") && !trimmed.startsWith("order") && !trimmed.startsWith("#")) {
          nextSection = index;
          break;
        }
      }
      frontmatterLines.splice(
        commentsStart + 1,
        nextSection - (commentsStart + 1),
        buildOrderYaml(order, "    ")
      );
    }
  }
  const newFrontmatter = `---\n${frontmatterLines.join(
    "\n"
  )}\n---\n${body}`.trimEnd();
  return { content: `${newFrontmatter}\n`, updated: true };
}

export async function POST(request: Request) {
  try {
    const body: MetaUpsertBody = await request.json().catch(() => ({}));
    const projectId = typeof body.projectId === "string" ? body.projectId.trim() : "";
    const cardId = typeof body.cardId === "string" ? body.cardId.trim() : "";
    const contextFileId =
      typeof body.contextFileId === "string" ? body.contextFileId.trim() : "";
    const order = isValidOrder(body.order) ? body.order : [];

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
    const existing = await fs.readFile(filePath, "utf8").catch(() => "");
    const result = upsertFrontmatterOrder(existing, order);
    if (result.updated) {
      await fs.writeFile(filePath, result.content, "utf8");
    }

    return NextResponse.json({
      ok: true,
      updated: result.updated,
    });
  } catch (error) {
    console.error("[obsiflow/context-files/meta/upsert]", error);
    const message =
      error instanceof Error
        ? error.message
        : "Impossible de mettre à jour les métadonnées.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
