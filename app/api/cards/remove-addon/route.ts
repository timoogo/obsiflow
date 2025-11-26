import { NextResponse } from "next/server";
import { removeAddonFromCard } from "@/lib/vault/card-actions";

export async function POST(request: Request) {
  try {
    const { projectId, path, addon } = await request.json();
    if (!projectId || !path || !addon) {
      return NextResponse.json(
        { success: false, error: "Missing projectId, path, or addon" },
        { status: 400 }
      );
    }
    await removeAddonFromCard(projectId, path, addon);
    return NextResponse.json({ success: true });
  } catch (e: any) {
    console.error("Failed to remove addon from card:", e);
    return NextResponse.json(
      { success: false, error: e.message },
      { status: 500 }
    );
  }
}
