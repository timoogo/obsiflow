import { NextResponse } from "next/server";
import { descriptorFromPayload } from "@/lib/obsiflow/board.identity";
import { updateCardContent } from "@/lib/obsiflow/board.service";

export async function POST(request: Request) {
  try {
    const { projectId, branch, mode, slug, path, title, content, metadata } =
      await request.json();
    if (!projectId || !branch || !path) {
      return NextResponse.json(
        { success: false, error: "Missing projectId, branch or path" },
        { status: 400 }
      );
    }
    const descriptor = descriptorFromPayload({
      projectId,
      branch,
      mode,
      slug,
    });
    await updateCardContent(descriptor, {
      cardPath: path,
      title,
      content,
      metadata,
    });
    return NextResponse.json({ success: true });
  } catch (e: any) {
    console.error("Failed to update card:", e);
    return NextResponse.json(
      { success: false, error: e.message },
      { status: 500 }
    );
  }
}
