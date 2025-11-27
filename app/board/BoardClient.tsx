"use client";

import { useEffect, useRef, useState } from "react";
import BoardShell from "@/components/board/BoardShell";
import type { BoardWithContext, BranchInfo } from "@/lib/server/board/types";

type BoardPageClientProps = {
  projectId: string;
  defaultBranch: string;
  branches: BranchInfo[];
  initialBoard: BoardWithContext | null;
};

export default function BoardPageClient({
  projectId,
  defaultBranch,
  branches,
  initialBoard,
}: BoardPageClientProps) {
  const [selectedBranchName, setSelectedBranchName] = useState(defaultBranch);
  const [boardData, setBoardData] = useState<BoardWithContext | null>(initialBoard);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const initialized = useRef(false);
  const initialBranchRef = useRef(initialBoard?.branchName ?? null);

  useEffect(() => {
    setBoardData(initialBoard);
    initialBranchRef.current = initialBoard?.branchName ?? null;
  }, [initialBoard]);

  useEffect(() => {
    if (!selectedBranchName) return;
    if (!initialized.current && selectedBranchName === initialBranchRef.current && initialBoard) {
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
          <label htmlFor="branch-select" className="text-xs text-muted-foreground">
            Branche
          </label>
          <select
            id="branch-select"
            className="rounded border px-3 py-1 text-sm"
            value={selectedBranchName}
            onChange={(event) => setSelectedBranchName(event.target.value)}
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
        <BoardShell initialBoard={boardData} />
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
