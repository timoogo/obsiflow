import { NextResponse } from "next/server";
import { updateCard } from "@/lib/vault/card-actions";

export async function POST(request: Request) {
  try {
    const { projectId, path, title, content, metadata } = await request.json();
    if (!projectId || !path) {
      return NextResponse.json(
        { success: false, error: "Missing projectId or path" },
        { status: 400 },
      );
    }
    await updateCard(projectId, path, title, content, metadata);
    return NextResponse.json({ success: true });
  } catch (e: any) {
    console.error("Failed to update card:", e);
    return NextResponse.json(
      { success: false, error: e.message },
      { status: 500 },
    );
  }
}
