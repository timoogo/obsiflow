import { getBoardCardsFromVault } from "@/lib/server/command/board-cards";

type RouteParams = {
  params: Promise<{
    boardId?: string;
  }>;
};

export async function GET(request: Request, context: RouteParams) {
  const { boardId } = await context.params;
  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get("projectId");

  if (!boardId) {
    return Response.json(
      { error: "Paramètre boardId manquant." },
      { status: 400 }
    );
  }

  if (!projectId) {
    return Response.json(
      { error: "Paramètre projectId manquant." },
      { status: 400 }
    );
  }

  try {
    const cards = await getBoardCardsFromVault(projectId, boardId);

    // temporaire pour vérifier que ça remonte bien
    console.log("[GET /api/boards/[boardId]/cards] cards:", {
      boardId,
      count: cards.length,
    });

    return Response.json(cards, { status: 200 });
  } catch (error) {
    console.error("[CommandCenter] Failed to load board cards", {
      boardId,
      error,
    });
    return Response.json(
      { error: "Impossible de charger les cards pour ce board." },
      { status: 500 }
    );
  }
}
