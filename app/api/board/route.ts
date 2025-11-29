import { NextResponse } from "next/server";
import {
  getProjectSettings,
  loadBoard,
  resolveDefaultProjectId,
} from "@/lib/server/board";
import { resolveBoardFromUrl } from "@/lib/server/board/board-filesystem";

type ProjectSettings = Awaited<ReturnType<typeof getProjectSettings>> & {
  workspaceRoot?: string;
};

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
    const fallbackProjectId = resolveDefaultProjectId();
    let resolvedProjectId = projectId;
    let settings: ProjectSettings;

    try {
      settings = await getProjectSettings(resolvedProjectId);
    } catch (projectError) {
      console.warn(
        "[api/board] Invalid projectId, fallback to default.",
        projectError
      );
      resolvedProjectId = fallbackProjectId;
      settings = await getProjectSettings(resolvedProjectId);
    }

    const workspaceRoot =
      settings.workspaceRoot ?? settings.projectRoot ?? settings.repoPath;

    if (!workspaceRoot) {
      throw new Error(
        `Unable to determine workspace root for project '${resolvedProjectId}'`
      );
    }

    const boardDescriptor = resolveBoardFromUrl(workspaceRoot, {
      branchName,
      mode: "branch",
    });
    const board = await loadBoard(boardDescriptor);

    return NextResponse.json(board);
  } catch (error) {
    console.error("[api/board] Failed to load board:", error);
    const message =
      error instanceof Error ? error.message : "Failed to load board";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
