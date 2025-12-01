import { NextResponse } from "next/server";
import { descriptorFromPayload } from "@/lib/obsiflow/board.identity";
import { moveCard } from "@/lib/obsiflow/board.service";

export async function POST(request: Request) {
  try {
    const {
      projectId,
      branch,
      mode,
      slug,
      cardPath,
      targetColumnId,
    } = await request.json();
    if (!projectId || !branch || !cardPath || !targetColumnId) {
      return NextResponse.json(
        {
          success: false,
          error: "Missing projectId, branch, cardPath or targetColumnId",
        },
        { status: 400 }
      );
    }
    const descriptor = descriptorFromPayload({
      projectId,
      branch,
      mode,
      slug,
    });
    await moveCard(descriptor, { cardPath, targetColumnId });
    return NextResponse.json({ success: true });
  } catch (e: any) {
    console.error("Failed to move card:", e);
    return NextResponse.json(
      { success: false, error: e.message },
      { status: 500 }
    );
  }
}
