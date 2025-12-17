import { NextResponse } from "next/server";
import { writeContextFileCommentBlock } from "@/lib/context-files/comments";

type UpsertCommentRequest = {
  projectId?: string;
  cardId?: string;
  contextFileId?: string;
  symbolName?: string;
  content?: string;
};

export async function POST(request: Request) {
  try {
    const body: UpsertCommentRequest = await request.json().catch(() => ({}));
    const projectId = typeof body.projectId === "string" ? body.projectId.trim() : "";
    const cardId = typeof body.cardId === "string" ? body.cardId.trim() : "";
    const contextFileId =
      typeof body.contextFileId === "string" ? body.contextFileId.trim() : "";
    const symbolName =
      typeof body.symbolName === "string" ? body.symbolName.trim() : "";
    const content =
      typeof body.content === "string" ? body.content : "";

    if (!projectId || !cardId || !contextFileId || !symbolName) {
      return NextResponse.json(
        {
          error:
            "projectId, cardId, contextFileId et symbolName sont requis.",
        },
        { status: 400 }
      );
    }

    const result = await writeContextFileCommentBlock(
      projectId,
      cardId,
      contextFileId,
      symbolName,
      content
    );

    return NextResponse.json({
      ok: true,
      updated: result.updated,
      migratedFrom: result.migratedFrom,
    });
  } catch (error) {
    console.error("[obsiflow/context-files/comment/upsert]", error);
    const message =
      error instanceof Error
        ? error.message
        : "Impossible d'enregistrer le commentaire.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
