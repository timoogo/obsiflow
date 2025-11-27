"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  usePathname,
  useRouter,
  useSearchParams,
} from "next/navigation";

import BoardShell from "@/components/board/BoardShell";
import type { BoardWithContext, BranchInfo } from "@/lib/server/board/types";
import { useCommandCenterStore } from "@/store/command-center.store";

type BoardPageClientProps = {
  projectId: string;
  initialBranch: string;
  branches: BranchInfo[];
  initialBoard: BoardWithContext | null;
};

export default function BoardPageClient({
  projectId,
  initialBranch,
  branches,
  initialBoard,
}: BoardPageClientProps) {
  const [selectedBranchName, setSelectedBranchName] = useState(initialBranch);
  const [boardData, setBoardData] = useState<BoardWithContext | null>(initialBoard);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [requestedCardId, setRequestedCardId] = useState<string | null>(null);
  const initialized = useRef(false);
  const initialBranchRef = useRef(initialBoard?.branchName ?? null);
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
    const branchParam = searchParams.get("branch");
    if (branchParam && branchParam !== selectedBranchName) {
      return null;
    }
    return cardParam;
  }, [projectId, searchParams, selectedBranchName]);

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
      if (detail.boardId && detail.boardId !== selectedBranchName) {
        return;
      }
      setRequestedCardId(detail.cardId ?? null);
    };
    window.addEventListener("obsiflow:command-card-request", handler);
    return () => {
      window.removeEventListener("obsiflow:command-card-request", handler);
    };
  }, [projectId, selectedBranchName]);

  useEffect(() => {
    setBoardData(initialBoard);
    initialBranchRef.current = initialBoard?.branchName ?? null;
  }, [initialBoard]);

  useEffect(() => {
    setBoardContext(projectId, selectedBranchName);
  }, [projectId, selectedBranchName, setBoardContext]);

  useEffect(() => {
    return () => {
      clearCommandContext();
    };
  }, [clearCommandContext]);

  useEffect(() => {
    const currentProject = searchParams.get("projectId");
    const currentBranch = searchParams.get("branch");
    if (
      currentProject === projectId &&
      currentBranch === selectedBranchName
    ) {
      return;
    }
    updateQueryParams(
      {
        projectId,
        branch: selectedBranchName,
      },
      { replace: true },
    );
  }, [projectId, searchParams, selectedBranchName, updateQueryParams]);

  useEffect(() => {
    if (!selectedBranchName) return;
    if (
      !initialized.current &&
      selectedBranchName === initialBranchRef.current &&
      initialBoard
    ) {
      initialized.current = true;
      return;
    }
    initialized.current = true;

    let cancelled = false;
    async function fetchBoard() {
      setIsLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({
          projectId,
          branch: selectedBranchName,
        });
        const response = await fetch(`/api/board?${params.toString()}`);
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const payload = (await response.json()) as BoardWithContext;
        if (!cancelled) {
          setBoardData(payload);
        }
      } catch (fetchError) {
        console.error("[BoardPage] Failed to fetch board:", fetchError);
        if (!cancelled) {
          setBoardData(null);
          setError("Impossible de charger le board pour cette branche.");
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    fetchBoard();
    return () => {
      cancelled = true;
    };
  }, [projectId, selectedBranchName, initialBoard]);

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
            value={selectedBranchName}
            onChange={(event) => {
              const nextBranch = event.target.value;
              setSelectedBranchName(nextBranch);
              setRequestedCardId(null);
              updateQueryParams({
                projectId,
                branch: nextBranch,
                card: null,
              });
            }}
          >
            {branches.map((branch) => (
              <option key={branch.branchDirName} value={branch.branchName}>
                {branch.branchName}
              </option>
            ))}
          </select>
        </div>
        {isLoading && (
          <p className="text-sm text-muted-foreground">Chargement…</p>
        )}
      </header>

      {error && (
        <p className="px-6 py-2 text-sm text-destructive">{error}</p>
      )}

      {boardData ? (
        <BoardShell
          initialBoard={boardData}
          requestedCardId={requestedCardId}
        />
      ) : (
        !isLoading && (
          <div className="flex flex-1 items-center justify-center">
            <p className="text-sm text-muted-foreground">
              Aucun board à afficher pour l’instant.
            </p>
          </div>
        )
      )}
    </div>
  );
}
