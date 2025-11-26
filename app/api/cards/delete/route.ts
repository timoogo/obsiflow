import { NextResponse } from "next/server";
import { deleteCardFile } from "@/lib/vault/card-actions";

export async function POST(request: Request) {
  try {
    const { projectId, cardPath } = await request.json();
    if (!projectId || !cardPath) {
      return NextResponse.json(
        { success: false, error: "Missing projectId or cardPath" },
        { status: 400 }
      );
    }
    await deleteCardFile(projectId, cardPath);
    return NextResponse.json({ success: true });
  } catch (e: any) {
    console.error("Failed to delete card:", e);
    return NextResponse.json(
      { success: false, error: e.message },
      { status: 500 }
    );
  }
}
