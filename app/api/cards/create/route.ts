import { NextResponse } from "next/server";
import { createCard } from "@/lib/vault/card-actions";

export async function POST(request: Request) {
  try {
    const { projectId, columnId, type, title, content } = await request.json();
    if (!projectId || !columnId || !type) {
      return NextResponse.json(
        { success: false, error: "Missing projectId, columnId, or type" },
        { status: 400 }
      );
    }
    await createCard(projectId, columnId, type, title, content);
    return NextResponse.json({ success: true });
  } catch (e: any) {
    console.error("Failed to create card:", e);
    return NextResponse.json(
      { success: false, error: e.message },
      { status: 500 }
    );
  }
}
