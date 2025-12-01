import type { BoardDTO } from "@/lib/vault/types";
import type { BoardDescriptor } from "@/lib/obsiflow/board.identity";

export type BranchContext = {
  projectId: string;
  projectRoot: string;
  repoPath: string;
  branchName: string;
  branchDirName: string;
  branchDirPath: string;
};

export type BranchInfo = {
  branchName: string;
  branchDirName: string;
};

export type ColumnData = BoardDTO["columns"][string];
export type CardData = BoardDTO["cards"][string];

export type BoardWithContext = BoardDTO & {
  branchName: string;
  branchDirName: string;
  repoPath: string;
  descriptor: BoardDescriptor;
};
