import { redirect } from "next/navigation";

import {
  discoverBranchesAndBoards,
  type BranchWithBoards,
} from "@/lib/server/board/board-filesystem";
import { getProjectSettings, resolveDefaultProjectId } from "@/lib/server/board";

type RawSearchParams = {
  projectId?: string;
  branch?: string;
  board?: string;
  card?: string;
};

type BoardPageProps = {
  searchParams: Promise<RawSearchParams>;
};

export default async function BoardPage({ searchParams }: BoardPageProps) {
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

  const workspaceRoot = settings.workspaceRoot ?? settings.projectRoot;
  if (!workspaceRoot) {
    throw new Error(
      `Unable to determine workspace root for project '${projectId}'`,
    );
  }

  const branches = await discoverBranchesAndBoards(workspaceRoot);
  const targetBranch =
    findBranch(branches, params?.branch) ??
    branches[0] ??
    null;

  if (!targetBranch) {
    throw new Error("No branches available to display boards.");
  }

  const targetBoard =
    findBoard(targetBranch, params?.board) ?? targetBranch.branchBoard;

  const url = buildBoardUrl(targetBoard, projectId, params?.card);
  redirect(url);
}

function findBranch(
  branches: BranchWithBoards[],
  branchName?: string,
) {
  if (!branchName) return null;
  return branches.find((entry) => entry.branchName === branchName) ?? null;
}

function findBoard(
  branch: BranchWithBoards,
  boardSlug?: string,
) {
  if (!boardSlug) return null;

  if (branch.branchBoard.slug === boardSlug) {
    return branch.branchBoard;
  }

  return (
    branch.isolatedBoards.find((board) => board.slug === boardSlug) ?? null
  );
}

function buildBoardUrl(
  board: BranchWithBoards["branchBoard"],
  projectId: string,
  cardId?: string,
) {
  const basePath =
    board.kind === "branch"
      ? `/boards/${board.branchName}/branch`
      : `/boards/${board.branchName}/isolated/${board.slug}`;
  const params = new URLSearchParams();
  params.set("projectId", projectId);
  if (cardId) {
    params.set("card", cardId);
  }
  const query = params.toString();
  return query ? `${basePath}?${query}` : basePath;
}
