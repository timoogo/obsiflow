import { NextResponse } from "next/server";
import { descriptorFromPayload } from "@/lib/obsiflow/board.identity";
import { createCardInColumn } from "@/lib/obsiflow/board.service";

export async function POST(request: Request) {
  try {
    const {
      projectId,
      branch,
      mode,
      slug,
      columnId,
      type,
      title,
      content,
      metadata,
    } = await request.json();
    if (!projectId || !branch || !columnId || !type) {
      return NextResponse.json(
        {
          success: false,
          error: "Missing projectId, branch, columnId, or type",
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
    await createCardInColumn(descriptor, {
      columnId,
      type,
      title,
      content,
      metadata,
    });
    return NextResponse.json({ success: true });
  } catch (e: any) {
    console.error("Failed to create card:", e);
    return NextResponse.json(
      { success: false, error: e.message },
      { status: 500 }
    );
  }
}
