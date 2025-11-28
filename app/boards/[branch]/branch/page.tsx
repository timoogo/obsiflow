import BoardPageClient from "@/app/board/BoardClient";
import {
  getProjectSettings,
  loadBoard,
  resolveDefaultProjectId,
} from "@/lib/server/board";
import {
  discoverBranchesAndBoards,
  resolveBoardFromUrl,
} from "@/lib/server/board/board-filesystem";

type BranchBoardPageProps = {
  params: Promise<{ branch: string }> | { branch: string };
  searchParams:
    | Promise<Record<string, string | string[] | undefined>>
    | Record<string, string | string[] | undefined>;
};

type ProjectSettings = Awaited<ReturnType<typeof getProjectSettings>> & {
  workspaceRoot?: string;
  projectRoot?: string;
  repoPath?: string;
};

export default async function BranchBoardPage({
  params,
  searchParams,
}: BranchBoardPageProps) {
  // On gère le cas Promise / pas Promise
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
    mode: "branch",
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
  const fallbackProjectId = resolveDefaultProjectId();
  let projectId = projectIdParam ?? fallbackProjectId;
  let settings: ProjectSettings;

  try {
    settings = await getProjectSettings(projectId);
  } catch (error) {
    console.warn("[resolveProjectContext] getProjectSettings failed, fallback", {
      triedProjectId: projectId,
      error,
    });
    projectId = fallbackProjectId;
    settings = await getProjectSettings(projectId);
  }

  const workspaceRoot =
    settings.workspaceRoot ?? settings.projectRoot ?? settings.repoPath;

  if (!workspaceRoot) {
    console.error("[resolveProjectContext] settings without usable root", settings);
    throw new Error(
      `Unable to determine workspace root for project '${projectId}'`,
    );
  }

  return { projectId, workspaceRoot };
}
