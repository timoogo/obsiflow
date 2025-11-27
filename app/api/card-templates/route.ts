import { NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";

const templatesDir = path.join(process.cwd(), "data");
const templatesFile = path.join(templatesDir, "card-templates.json");

async function readTemplates() {
  try {
    const raw = await fs.readFile(templatesFile, "utf-8");
    return JSON.parse(raw) as unknown[];
  } catch (error) {
    return [];
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { templateName, projectId, boardId, cardId, modules, content } = body ?? {};

    if (!templateName || !projectId || !cardId || !modules || !content) {
      return NextResponse.json(
        { success: false, error: "Paramètres manquants pour enregistrer le template." },
        { status: 400 },
      );
    }

    await fs.mkdir(templatesDir, { recursive: true });
    const templates = await readTemplates();
    const entry = {
      id: `${cardId}-${Date.now()}`,
      templateName,
      projectId,
      boardId: boardId ?? null,
      modules,
      content,
      createdAt: new Date().toISOString(),
    };
    templates.push(entry);
    await fs.writeFile(templatesFile, JSON.stringify(templates, null, 2), "utf-8");

    return NextResponse.json({ success: true, templateId: entry.id });
  } catch (error) {
    console.error("[CardTemplates] Failed to save template", error);
    return NextResponse.json(
      { success: false, error: "Impossible d’enregistrer le template." },
      { status: 500 },
    );
  }
}
