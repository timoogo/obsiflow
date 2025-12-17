import { NextResponse } from "next/server";
import { readContextFileCommentBlock } from "@/lib/context-files/comments";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const projectId = url.searchParams.get("projectId")?.trim() ?? "";
    const cardId = url.searchParams.get("cardId")?.trim() ?? "";
    const contextFileId = url.searchParams.get("contextFileId")?.trim() ?? "";
    const symbolName = url.searchParams.get("symbolName")?.trim() ?? "";

    if (!projectId || !cardId || !contextFileId || !symbolName) {
      return NextResponse.json(
        {
          error:
            "projectId, cardId, contextFileId et symbolName sont requis.",
        },
        { status: 400 }
      );
    }

    const { block } = await readContextFileCommentBlock(
      projectId,
      cardId,
      contextFileId,
      symbolName
    );

    return NextResponse.json({
      ok: true,
      exists: block.exists,
      content: block.content ?? "",
      location: block.location,
    });
  } catch (error) {
    console.error("[obsiflow/context-files/comment]", error);
    const message =
      error instanceof Error
        ? error.message
        : "Impossible de récupérer le commentaire.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
