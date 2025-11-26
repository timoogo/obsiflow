import { NextResponse } from "next/server";
import { renameCardFile } from "@/lib/vault/card-actions";

export async function PUT(request: Request) {
  try {
    const { cardPath, newName } = await request.json();
    if (!cardPath || !newName) {
      return NextResponse.json(
        { success: false, error: "Missing cardPath or newName" },
        { status: 400 }
      );
    }
    // Basic validation for new name
    if (!/^[a-z0-9-]+$/i.test(newName)) {
        return NextResponse.json(
            { success: false, error: "Invalid new name format." },
            { status: 400 }
        );
    }
    await renameCardFile(cardPath, newName);
    return NextResponse.json({ success: true });
  } catch (e: any) {
    console.error("Failed to rename card:", e);
    return NextResponse.json(
      { success: false, error: e.message },
      { status: 500 }
    );
  }
}
