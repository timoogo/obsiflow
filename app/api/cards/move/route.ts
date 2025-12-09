import { NextResponse } from "next/server";
import { descriptorFromPayload } from "@/lib/obsiflow/board.identity";
import { moveCard } from "@/lib/obsiflow/board.service";
import { logToExternal } from "@/lib/logging/external-logger";

export async function POST(request: Request) {
  let contextCardPath: string | undefined;
  let contextTargetColumnId: string | undefined;
  try {
    const {
      projectId,
      branch,
      mode,
      slug,
      cardPath,
      targetColumnId,
      toIndex,
    } = await request.json();
    contextCardPath = typeof cardPath === "string" ? cardPath : undefined;
    contextTargetColumnId =
      typeof targetColumnId === "string" ? targetColumnId : undefined;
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
    logToExternal(
      "MOVE_CARD",
      "DEBUG",
      `Received move request for ${contextCardPath ?? "unknown"} -> ${contextTargetColumnId ?? "unknown"}`
    );
    const normalizedIndex =
      typeof toIndex === "number" && Number.isFinite(toIndex)
        ? toIndex
        : undefined;
    await moveCard(descriptor, {
      cardPath,
      targetColumnId,
      toIndex: normalizedIndex,
    });
    return NextResponse.json({ success: true });
  } catch (e: any) {
    console.error("Failed to move card:", e);
    const errorMessage = e instanceof Error ? e.message : "Unknown error";
    logToExternal(
      "MOVE_CARD",
      "ERROR",
      `Failed to move card request for ${contextCardPath ?? "unknown"} -> ${contextTargetColumnId ?? "unknown"}: ${errorMessage}`
    );
    return NextResponse.json(
      { success: false, error: errorMessage },
      { status: 500 }
    );
  }
}
