import BoardPageClient from "./BoardClient";
import workspaces from "@/workspaces.json";
import {
  buildBranchContext,
  getProjectSettings,
  listBranches,
  loadBoardForBranch,
} from "@/lib/server/board";
import type { BoardWithContext } from "@/lib/server/board/types";

function resolveDefaultProjectId(): string {
  const workspace = workspaces[0];
  if (!workspace) {
    throw new Error("No workspace defined in workspaces.json");
  }
  return (
    (workspace as { id?: string; projectId?: string }).id ??
    (workspace as { projectId?: string }).projectId ??
    workspace.label ??
    "default"
  );
}

const PROJECT_ID = resolveDefaultProjectId();

export default async function BoardPage() {
  const { defaultBranch } = await getProjectSettings(PROJECT_ID);
  const branches = await listBranches(PROJECT_ID);
  const fallbackBranch =
    branches.find((branch) => branch.branchName === defaultBranch)?.branchName ??
    branches[0]?.branchName ??
    defaultBranch;

  let initialBoard: BoardWithContext | null = null;
  try {
    const context = await buildBranchContext(PROJECT_ID, fallbackBranch);
    initialBoard = await loadBoardForBranch(context);
  } catch (error) {
    console.error("[BoardPage] Failed to load initial board:", error);
  }

  return (
    <BoardPageClient
      projectId={PROJECT_ID}
      defaultBranch={fallbackBranch}
      branches={branches}
      initialBoard={initialBoard}
    />
  );
}
