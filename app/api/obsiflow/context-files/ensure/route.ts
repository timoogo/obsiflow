import { NextResponse } from "next/server";
import { ensureContextFile } from "@/lib/context-files/storage";

type EnsureRequestBody = {
  projectId?: string;
  cardId?: string;
  contextFileId?: string;
};

export async function POST(request: Request) {
  try {
    const body: EnsureRequestBody = await request.json().catch(() => ({}));
    const projectId = typeof body.projectId === "string" ? body.projectId.trim() : "";
    const cardId = typeof body.cardId === "string" ? body.cardId.trim() : "";
    const contextFileId =
      typeof body.contextFileId === "string" ? body.contextFileId.trim() : "";

    if (!projectId || !cardId || !contextFileId) {
      return NextResponse.json(
        { error: "projectId, cardId et contextFileId sont requis." },
        { status: 400 }
      );
    }

    const result = await ensureContextFile(projectId, cardId, contextFileId);
    return NextResponse.json({ ok: true, created: result.created });
  } catch (error) {
    console.error("[obsiflow/context-files/ensure]", error);
    const message =
      error instanceof Error
        ? error.message
        : "Impossible de préparer le ContextFile.";
    return NextResponse.json(
      { error: message },
      {
        status: 500,
      }
    );
  }
}
