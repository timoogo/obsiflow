import { NextResponse } from "next/server";
import { descriptorFromPayload } from "@/lib/obsiflow/board.identity";
import { deleteCard } from "@/lib/obsiflow/board.service";

export async function POST(request: Request) {
  try {
    const { projectId, branch, mode, slug, cardPath } = await request.json();
    if (!projectId || !branch || !cardPath) {
      return NextResponse.json(
        { success: false, error: "Missing projectId, branch or cardPath" },
        { status: 400 }
      );
    }
    const descriptor = descriptorFromPayload({
      projectId,
      branch,
      mode,
      slug,
    });
    await deleteCard(descriptor, { cardPath });
    return NextResponse.json({ success: true });
  } catch (e: any) {
    console.error("Failed to delete card:", e);
    return NextResponse.json(
      { success: false, error: e.message },
      { status: 500 }
    );
  }
}
