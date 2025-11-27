import { NextResponse } from "next/server";
import {
  buildBranchContext,
  loadBoardForBranch,
} from "@/lib/server/board";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get("projectId");
  const branchName = searchParams.get("branch");

  if (!projectId || !branchName) {
    return NextResponse.json(
      { error: "projectId and branch are required" },
      { status: 400 }
    );
  }

  try {
    const context = await buildBranchContext(projectId, branchName);
    const board = await loadBoardForBranch(context);
    return NextResponse.json(board);
  } catch (error) {
    console.error("[api/board] Failed to load board:", error);
    return NextResponse.json(
      { error: "Failed to load board" },
      { status: 500 }
    );
  }
}
