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

type RawSearchParams = {
  projectId?: string;
  branch?: string;
};

type BoardPageProps = {
  // IMPORTANT: maintenant c’est une Promise
  searchParams: Promise<RawSearchParams>;
};

export default async function BoardPage({ searchParams }: BoardPageProps) {
  // On "unwrap" la Promise ici
  const params = await searchParams;

  const fallbackProjectId = resolveDefaultProjectId();
  let projectId = params?.projectId ?? fallbackProjectId;

  let settings;
  try {
    settings = await getProjectSettings(projectId);
  } catch (error) {
    console.warn("[BoardPage] Invalid projectId, fallback to default.", {
      requested: projectId,
      error,
    });
    projectId = fallbackProjectId;
    settings = await getProjectSettings(projectId);
  }

  const branches = await listBranches(projectId);
  const branchNames = branches.map((branch) => branch.branchName);
  const defaultBranch = settings.defaultBranch;

  const branchFromParams = params?.branch;
  const initialBranch =
    (branchFromParams && branchNames.includes(branchFromParams)
      ? branchFromParams
      : null) ??
    (branchNames.includes(defaultBranch) ? defaultBranch : branchNames[0]) ??
    defaultBranch;

  let initialBoard: BoardWithContext | null = null;
  try {
    const context = await buildBranchContext(projectId, initialBranch);
    initialBoard = await loadBoardForBranch(context);
  } catch (error) {
    console.error("[BoardPage] Failed to load initial board:", error);
  }

  return (
    <BoardPageClient
      projectId={projectId}
      initialBranch={initialBranch}
      branches={branches}
      initialBoard={initialBoard}
    />
  );
}
