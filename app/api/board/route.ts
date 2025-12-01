import { NextResponse } from "next/server";
import { descriptorFromQuery } from "@/lib/obsiflow/board.identity";
import { loadBoard as loadBoardService } from "@/lib/obsiflow/board.service";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);

  try {
    const descriptor = descriptorFromQuery(searchParams);
    const board = await loadBoardService(descriptor);
    return NextResponse.json(board);
  } catch (error) {
    console.error("[api/board] Failed to load board:", error);
    const message =
      error instanceof Error ? error.message : "Failed to load board";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
