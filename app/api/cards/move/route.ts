import { NextResponse } from "next/server";
import { moveCardFile } from "@/lib/vault/card-actions";

export async function POST(request: Request) {
  try {
    const { projectId, cardPath, targetColumnId } = await request.json();
    if (!projectId || !cardPath || !targetColumnId) {
      return NextResponse.json(
        { success: false, error: "Missing projectId, cardPath or targetColumnId" },
        { status: 400 }
      );
    }
    await moveCardFile(projectId, cardPath, targetColumnId);
    return NextResponse.json({ success: true });
  } catch (e: any) {
    console.error("Failed to move card:", e);
    return NextResponse.json(
      { success: false, error: e.message },
      { status: 500 }
    );
  }
}
