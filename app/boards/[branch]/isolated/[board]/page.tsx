import BoardPageClient from "@/app/board/BoardClient";
import {
  getProjectSettings,
  loadBoard,
  resolveDefaultProjectId,
  resolveWorkspaceFromQueryKey,
} from "@/lib/server/board";
import {
  discoverBranchesAndBoards,
  resolveBoardFromUrl,
} from "@/lib/server/board/board-filesystem";

type IsolatedBoardPageProps = {
  params: Promise<{ branch: string; board: string }> | { branch: string; board: string };
  searchParams:
    | Promise<Record<string, string | string[] | undefined>>
    | Record<string, string | string[] | undefined>;
};

type ProjectSettings = Awaited<ReturnType<typeof getProjectSettings>> & {
  workspaceRoot?: string;
  projectRoot?: string;
  repoPath?: string;
};

export default async function IsolatedBoardPage({
  params,
  searchParams,
}: IsolatedBoardPageProps) {
  const resolvedParams =
    params instanceof Promise ? await params : params;
  const resolvedSearchParams =
    searchParams instanceof Promise ? await searchParams : searchParams;

  const rawProjectId = resolvedSearchParams?.projectId;
  const projectIdParam = Array.isArray(rawProjectId)
    ? rawProjectId[0]
    : rawProjectId;

  const { projectId, workspaceRoot } = await resolveProjectContext(
    projectIdParam,
  );

  const boardDescriptor = resolveBoardFromUrl(workspaceRoot, {
    branchName: resolvedParams.branch,
    mode: "isolated",
    boardName: resolvedParams.board,
  });

  const [board, branches] = await Promise.all([
    loadBoard(boardDescriptor),
    discoverBranchesAndBoards(workspaceRoot),
  ]);

  return (
    <BoardPageClient
      board={board}
      currentBoard={boardDescriptor}
      branches={branches}
      projectId={projectId}
    />
  );
}

async function resolveProjectContext(projectIdParam?: string) {
  const workspace = resolveWorkspaceFromQueryKey(projectIdParam);
  const workspaceLookupKey = workspace.projectId ?? workspace.id;
  const fallbackProjectId = resolveDefaultProjectId();
  let projectId = projectIdParam?.trim() || workspace.id;
  let settings: ProjectSettings;

  try {
    settings = await getProjectSettings(workspaceLookupKey);
  } catch (error) {
    console.warn(
      "[IsolatedBoardPage] getProjectSettings failed, fallback",
      {
        triedProjectId: workspaceLookupKey,
        error,
      },
    );
    projectId = fallbackProjectId;
    settings = await getProjectSettings(projectId);
  }

  const workspaceRoot =
    settings.workspaceRoot ?? settings.projectRoot ?? settings.repoPath;

  if (!workspaceRoot) {
    console.error(
      "[IsolatedBoardPage] settings without usable root",
      settings,
    );
    throw new Error(
      `Unable to determine workspace root for project '${projectId}'`,
    );
  }

  return { projectId, workspaceRoot };
}
