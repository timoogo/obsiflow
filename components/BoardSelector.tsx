"use client";

import { useEffect, useState } from "react";
import type {
  FilesystemBoardDescriptor,
  BranchWithBoards,
} from "@/lib/server/board/board-filesystem";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from "@/components/ui/popover";
import {
  Command,
  CommandList,
  CommandGroup,
  CommandItem,
} from "@/components/ui/command";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "./ui/badge";

type BoardSelectorProps = {
  currentBoard: FilesystemBoardDescriptor;
  branches: BranchWithBoards[];
  onNavigate: (target: FilesystemBoardDescriptor) => void;
};

type BoardCategory = "current" | "others";

function getBoardIdentifier(board: FilesystemBoardDescriptor): string {
  return `${board.branchName}::${board.slug}`;
}

function formatBoardLabel(board: FilesystemBoardDescriptor): string {
  if (board.kind === "branch") {
    return board.branchName;
  }
  return `${board.branchName} / ${board.name}`;
}

function findBoardByIdentifier(
  branches: BranchWithBoards[],
  identifier: string,
): FilesystemBoardDescriptor | null {
  for (const entry of branches) {
    const list = [entry.branchBoard, ...entry.isolatedBoards];
    for (const board of list) {
      if (getBoardIdentifier(board) === identifier) {
        return board;
      }
    }
  }
  return null;
}

/* -------------------- COMPONENT -------------------- */

export function BoardSelector({
  currentBoard,
  branches,
  onNavigate,
}: BoardSelectorProps) {
  const [open, setOpen] = useState(false);
  const [activeCategory, setActiveCategory] =
    useState<BoardCategory>("current");
  const [selectedBoardId, setSelectedBoardId] = useState(
    getBoardIdentifier(currentBoard),
  );

  /* --- Helpers de dédoublonnage --- */
  function dedupeBoards(
    boards: FilesystemBoardDescriptor[],
  ): FilesystemBoardDescriptor[] {
    const seen = new Set<string>();
    return boards.filter((board) => {
      const key = getBoardIdentifier(board);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  const currentBranch = branches.find(
    (b) => b.branchName === currentBoard.branchName,
  );
  const otherBranches = branches.filter(
    (b) => b.branchName !== currentBoard.branchName,
  );

  const boardsCurrent = dedupeBoards(
    currentBranch
      ? [currentBranch.branchBoard, ...currentBranch.isolatedBoards]
      : [],
  );

  const boardsOthers = dedupeBoards(
    otherBranches.flatMap((entry) => [
      entry.branchBoard,
      ...entry.isolatedBoards,
    ]),
  );

  const displayedBoards =
    activeCategory === "current" ? boardsCurrent : boardsOthers;

  useEffect(() => {
    setSelectedBoardId(getBoardIdentifier(currentBoard));
  }, [currentBoard]);

  /* -------------------- RENDER -------------------- */

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" className="min-w-[260px] justify-between">
          <span className="truncate">
            {formatBoardLabel(currentBoard)}
          </span>
          <Badge variant="outline">
            {currentBoard.kind === "branch" ? "principal" : "isolé"}
          </Badge>
        </Button>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        className="w-[600px] p-0 grid grid-cols-[160px_1fr]"
      >
        {/* Colonne gauche : catégories */}
        <div className="border-r p-2 flex flex-col gap-2">
          <button
            type="button"
            className={`w-full rounded px-2 py-1 text-left text-sm ${
              activeCategory === "current"
                ? "bg-muted font-medium"
                : "hover:bg-muted/60"
            }`}
            onClick={() => setActiveCategory("current")}
          >
            Branche active
          </button>

          <button
            type="button"
            className={`w-full rounded px-2 py-1 text-left text-sm ${
              activeCategory === "others"
                ? "bg-muted font-medium"
                : "hover:bg-muted/60"
            }`}
            onClick={() => setActiveCategory("others")}
          >
            Autres branches
          </button>
        </div>

        {/* Colonne droite : les boards */}
        <div className="border-l">
          <ScrollArea className="max-h-[320px]">
            <Command>
              <CommandList>
                <CommandGroup>
                  {displayedBoards.map((board) => {
                    const id = getBoardIdentifier(board);
                    const isActive = id === selectedBoardId;

                    return (
                      <CommandItem
                        key={id}
                        value={id}
                        className={
                          isActive
                            ? "bg-accent text-accent-foreground"
                            : ""
                        }
                        onSelect={() => {
                          setSelectedBoardId(id);
                          const target = findBoardByIdentifier(
                            branches,
                            id,
                          );
                          if (target) {
                            onNavigate(target);
                            setOpen(false);
                          }
                        }}
                      >
                        <div className="flex flex-col gap-0.5">
                          <span className="text-sm font-medium">
                            {formatBoardLabel(board)}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {board.kind === "branch"
                              ? "Board principal"
                              : "Board isolé"}
                          </span>
                        </div>
                      </CommandItem>
                    );
                  })}

                  {displayedBoards.length === 0 && (
                    <div className="px-3 py-2 text-xs text-muted-foreground">
                      Aucun board disponible pour cette catégorie.
                    </div>
                  )}
                </CommandGroup>
              </CommandList>
            </Command>
          </ScrollArea>
        </div>
      </PopoverContent>
    </Popover>
  );
}
//     : `/boards/${board.branchName}/isolated/${board.name}`;
