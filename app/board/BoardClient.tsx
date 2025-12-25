"use client";

import {
  type ReadonlyURLSearchParams,
  usePathname,
  useRouter,
  useSearchParams,
} from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import BoardShell from "@/components/board/BoardShell";
import { BoardSelector } from "@/components/BoardSelector";
import type {
  FilesystemBoardDescriptor,
  BranchWithBoards,
} from "@/lib/server/board/board-filesystem";
import type { BoardWithContext } from "@/lib/server/board/types";
import { useCommandCenterStore } from "@/store/command-center.store";

type BoardPageClientProps = {
  projectId: string;
  board: BoardWithContext;
  currentBoard: FilesystemBoardDescriptor;
  branches: BranchWithBoards[];
};

export default function BoardPageClient({
  projectId,
  board,
  currentBoard,
  branches,
}: BoardPageClientProps) {
  const [requestedCardId, setRequestedCardId] = useState<string | null>(null);
  const [requestedCardAutoFocus, setRequestedCardAutoFocus] = useState(false);
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const setBoardContext = useCommandCenterStore(
    (state) => state.setBoardContext
  );
  const clearCommandContext = useCommandCenterStore(
    (state) => state.clearContext
  );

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
    [pathname, router, searchParams]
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
    setRequestedCardAutoFocus(false);
  }, [deriveCardIdFromParams]);

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          cardId?: string;
          projectId?: string;
          boardId?: string;
          autoFocus?: boolean;
        }>
      ).detail;
      if (!detail) return;
      if (detail.projectId && detail.projectId !== projectId) {
        return;
      }
      const currentBoardId = getBoardIdentifier(currentBoard);
      if (detail.boardId && detail.boardId !== currentBoardId) {
        return;
      }
      setRequestedCardId(detail.cardId ?? null);
      setRequestedCardAutoFocus(Boolean(detail.autoFocus));
    };
    window.addEventListener("obsiflow:command-card-request", handler);
    return () => {
      window.removeEventListener("obsiflow:command-card-request", handler);
    };
  }, [currentBoard, projectId]);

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
      { replace: true }
    );
  }, [projectId, searchParams, updateQueryParams]);

  const navigateToBoard = useCallback(
    (target: FilesystemBoardDescriptor) => {
      setRequestedCardId(null);
      const nextUrl = buildBoardUrl(target, projectId, searchParams);
      router.push(nextUrl);
    },
    [projectId, router, searchParams]
  );

  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex flex-wrap items-center gap-6 border-b px-6 py-4">
        <div className="min-w-[180px]">
          <p className="text-xs uppercase text-muted-foreground">Projet</p>
          <p className="text-lg font-semibold">{projectId}</p>
        </div>
  
        <BoardSelector
          currentBoard={currentBoard}
          branches={branches}
          onNavigate={navigateToBoard}
        />
  
        {/* plus tard : searchbar / actions à droite */}
      </header>
  
      <BoardShell
        initialBoard={board}
        requestedCardId={requestedCardId}
        requestedCardAutoFocus={requestedCardAutoFocus}
      />
    </div>
  );
  
}

function getBoardIdentifier(board: FilesystemBoardDescriptor) {
  return `${board.branchName}::${board.slug}`;
}

function buildBoardUrl(
  board: FilesystemBoardDescriptor,
  projectId: string,
  searchParams: ReadonlyURLSearchParams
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
