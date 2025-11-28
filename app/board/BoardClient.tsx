"use client";

import { useCallback, useEffect, useState } from "react";
import {
  type ReadonlyURLSearchParams,
  usePathname,
  useRouter,
  useSearchParams,
} from "next/navigation";

import BoardShell from "@/components/board/BoardShell";
import type { BoardDescriptor, BranchWithBoards } from "@/lib/server/board/board-filesystem";
import type { BoardWithContext } from "@/lib/server/board/types";
import { useCommandCenterStore } from "@/store/command-center.store";

type BoardPageClientProps = {
  projectId: string;
  board: BoardWithContext;
  currentBoard: BoardDescriptor;
  branches: BranchWithBoards[];
};

export default function BoardPageClient({
  projectId,
  board,
  currentBoard,
  branches,
}: BoardPageClientProps) {
  const [requestedCardId, setRequestedCardId] = useState<string | null>(null);
  const [branchSelection, setBranchSelection] = useState(currentBoard.branchName);
  const [boardSelection, setBoardSelection] = useState(getBoardIdentifier(currentBoard));
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const setBoardContext = useCommandCenterStore((state) => state.setBoardContext);
  const clearCommandContext = useCommandCenterStore((state) => state.clearContext);

  const updateQueryParams = useCallback(
    (patch: Record<string, string | null>, options?: { replace?: boolean }) => {
      if (!pathname) return;
      const params = new URLSearchParams(searchParams.toString());
      Object.entries(patch).forEach(([key, value]) => {
        if (value === null || value === undefined || value === "") {
          params.delete(key);
        } else {
          params.set(key, value);
        }
      });
      const query = params.toString();
      const url = query ? `${pathname}?${query}` : pathname;
      if (options?.replace) {
        router.replace(url);
      } else {
        router.push(url);
      }
    },
    [pathname, router, searchParams],
  );

  const deriveCardIdFromParams = useCallback(() => {
    const cardParam = searchParams.get("card");
    if (!cardParam) return null;
    const projectParam = searchParams.get("projectId");
    if (projectParam && projectParam !== projectId) {
      return null;
    }
    return cardParam;
  }, [projectId, searchParams]);

  useEffect(() => {
    setRequestedCardId(deriveCardIdFromParams());
  }, [deriveCardIdFromParams]);

  useEffect(() => {
    const handler = (
      event: Event,
    ) => {
      const detail =
        (event as CustomEvent<{
          cardId?: string;
          projectId?: string;
          boardId?: string;
        }>).detail;
      if (!detail) return;
      if (detail.projectId && detail.projectId !== projectId) {
        return;
      }
      const currentBoardId = getBoardIdentifier(currentBoard);
      if (detail.boardId && detail.boardId !== currentBoardId) {
        return;
      }
      setRequestedCardId(detail.cardId ?? null);
    };
    window.addEventListener("obsiflow:command-card-request", handler);
    return () => {
      window.removeEventListener("obsiflow:command-card-request", handler);
    };
  }, [currentBoard, projectId]);

  useEffect(() => {
    setBranchSelection(currentBoard.branchName);
  }, [currentBoard.branchName]);

  useEffect(() => {
    setBoardSelection(getBoardIdentifier(currentBoard));
  }, [currentBoard]);

  useEffect(() => {
    setBoardContext(projectId, getBoardIdentifier(currentBoard));
  }, [projectId, currentBoard, setBoardContext]);

  useEffect(() => {
    return () => {
      clearCommandContext();
    };
  }, [clearCommandContext]);

  useEffect(() => {
    const currentProject = searchParams.get("projectId");
    if (currentProject === projectId) {
      return;
    }
    updateQueryParams(
      {
        projectId,
      },
      { replace: true },
    );
  }, [projectId, searchParams, updateQueryParams]);

  const currentBranch = branches.find(
    (entry) => entry.branchName === currentBoard.branchName,
  );

  const navigateToBoard = useCallback(
    (target: BoardDescriptor) => {
      setRequestedCardId(null);
      const nextUrl = buildBoardUrl(target, projectId, searchParams);
      router.push(nextUrl);
    },
    [projectId, router, searchParams],
  );

  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex flex-wrap items-center gap-4 border-b px-6 py-4">
        <div>
          <p className="text-xs uppercase text-muted-foreground">Projet</p>
          <h1 className="text-xl font-semibold">{projectId}</h1>
        </div>
        <div className="flex flex-col">
          <label
            htmlFor="branch-select"
            className="text-xs text-muted-foreground"
          >
            Branche
          </label>
          <select
            id="branch-select"
            className="rounded border px-3 py-1 text-sm"
            value={branchSelection}
            onChange={(event) => {
              const nextBranch = event.target.value;
              setBranchSelection(nextBranch);
              const targetBranch = branches.find(
                (entry) => entry.branchName === nextBranch,
              );
              if (targetBranch) {
                navigateToBoard(targetBranch.branchBoard);
              }
            }}
          >
            {branches.map((branch) => (
              <option key={branch.branchName} value={branch.branchName}>
                {branch.branchName}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col">
          <label
            htmlFor="board-select"
            className="text-xs text-muted-foreground"
          >
            Board
          </label>
          <select
            id="board-select"
            className="rounded border px-3 py-1 text-sm"
            value={boardSelection}
            onChange={(event) => {
              const targetValue = event.target.value;
              setBoardSelection(targetValue);
              const nextBoard = findBoardByIdentifier(branches, targetValue);
              if (nextBoard) {
                navigateToBoard(nextBoard);
              }
            }}
            disabled={!currentBranch}
          >
            {(currentBranch
              ? [currentBranch.branchBoard, ...currentBranch.isolatedBoards]
              : []
            ).map((boardDescriptor) => (
              <option
                key={getBoardIdentifier(boardDescriptor)}
                value={getBoardIdentifier(boardDescriptor)}
              >
                {formatBoardLabel(boardDescriptor)}
              </option>
            ))}
          </select>
        </div>
      </header>

      <BoardShell initialBoard={board} requestedCardId={requestedCardId} />
    </div>
  );
}

function getBoardIdentifier(board: BoardDescriptor) {
  return `${board.branchName}::${board.slug}`;
}

function formatBoardLabel(board: BoardDescriptor) {
  if (board.kind === "branch") {
    return `${board.branchName} (principal)`;
  }
  return `${board.branchName} / ${board.name}`;
}

function findBoardByIdentifier(
  branches: BranchWithBoards[],
  identifier: string,
) {
  for (const entry of branches) {
    const candidates = [entry.branchBoard, ...entry.isolatedBoards];
    for (const board of candidates) {
      if (getBoardIdentifier(board) === identifier) {
        return board;
      }
    }
  }
  return null;
}

function buildBoardUrl(
  board: BoardDescriptor,
  projectId: string,
  searchParams: ReadonlyURLSearchParams,
) {
  const basePath =
    board.kind === "branch"
      ? `/boards/${board.branchName}/branch`
      : `/boards/${board.branchName}/isolated/${board.slug}`;
  const params = new URLSearchParams(searchParams.toString());
  params.set("projectId", projectId);
  params.delete("card");
  const query = params.toString();
  return query ? `${basePath}?${query}` : basePath;
}
