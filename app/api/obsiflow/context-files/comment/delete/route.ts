import { NextResponse } from "next/server";
import { deleteContextFileComment } from "@/lib/context-files/comments";

type DeleteCommentRequest = {
  projectId?: string;
  cardId?: string;
  contextFileId?: string;
  symbolName?: string;
};

export async function POST(request: Request) {
  try {
    const body: DeleteCommentRequest = await request.json().catch(() => ({}));
    const projectId = typeof body.projectId === "string" ? body.projectId.trim() : "";
    const cardId = typeof body.cardId === "string" ? body.cardId.trim() : "";
    const contextFileId =
      typeof body.contextFileId === "string" ? body.contextFileId.trim() : "";
    const symbolName =
      typeof body.symbolName === "string" ? body.symbolName.trim() : "";

    if (!projectId || !cardId || !contextFileId || !symbolName) {
      return NextResponse.json(
        {
          error: "projectId, cardId, contextFileId et symbolName sont requis.",
        },
        { status: 400 }
      );
    }

    const result = await deleteContextFileComment(
      projectId,
      cardId,
      contextFileId,
      symbolName
    );

    return NextResponse.json({ ok: true, removed: result.removed });
  } catch (error) {
    console.error("[obsiflow/context-files/comment/delete]", error);
    const message =
      error instanceof Error
        ? error.message
        : "Impossible de supprimer le commentaire.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
