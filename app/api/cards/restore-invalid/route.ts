import { NextResponse } from "next/server";
import { restoreInvalidCardFile } from "@/lib/vault/card-actions";

export async function POST(request: Request) {
  try {
    const { cardPath } = await request.json();
    if (!cardPath) {
      return NextResponse.json(
        { success: false, error: "Missing cardPath" },
        { status: 400 }
      );
    }
    await restoreInvalidCardFile(cardPath);
    return NextResponse.json({ success: true });
  } catch (e: any) {
    console.error("Failed to restore invalid card:", e);
    return NextResponse.json(
      { success: false, error: e.message },
      { status: 500 }
    );
  }
}
