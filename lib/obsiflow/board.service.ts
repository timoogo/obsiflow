import type { BoardDescriptor } from "@/lib/obsiflow/board.identity";
import type { BoardWithContext } from "@/lib/server/board/types";
import {
  getProjectSettings,
  loadBoard as loadBoardFromFilesystem,
} from "@/lib/server/board";
import {
  resolveBoardFromUrl,
  type FilesystemBoardDescriptor,
} from "@/lib/server/board/board-filesystem";
import {
  createCard,
  deleteCardFile,
  moveCardFile,
  updateCard as updateCardFile,
} from "@/lib/vault/card-actions";

type ExtendedProjectSettings = Awaited<
  ReturnType<typeof getProjectSettings>
> & { workspaceRoot?: string };

function ensureWorkspaceRoot(settings: ExtendedProjectSettings) {
  return settings.workspaceRoot ?? settings.projectRoot ?? settings.repoPath;
}

async function resolveFilesystemDescriptor(
  descriptor: BoardDescriptor
): Promise<FilesystemBoardDescriptor> {
  const settings = await getProjectSettings(descriptor.projectId);
  const workspaceRoot = ensureWorkspaceRoot(settings);
  if (!workspaceRoot) {
    throw new Error(
      `Unable to determine workspace root for project '${descriptor.projectId}'`
    );
  }

  if (descriptor.mode === "isolated") {
    if (!descriptor.slug) {
      throw new Error("Isolated boards require a slug");
    }
    return resolveBoardFromUrl(workspaceRoot, {
      branchName: descriptor.branchName,
      mode: "isolated",
      boardName: descriptor.slug,
    });
  }

  return resolveBoardFromUrl(workspaceRoot, {
    branchName: descriptor.branchName,
    mode: "branch",
  });
}

export async function loadBoard(
  descriptor: BoardDescriptor
): Promise<BoardWithContext> {
  const filesystemDescriptor = await resolveFilesystemDescriptor(descriptor);
  return loadBoardFromFilesystem(filesystemDescriptor);
}

export function getDefaultColumnId(board: BoardWithContext): string | null {
  const orderedColumn = board.columnsOrder?.find(
    (columnId) => Boolean(board.columns[columnId])
  );
  if (orderedColumn) {
    return orderedColumn;
  }
  const firstColumnId = Object.keys(board.columns ?? {})[0];
  return firstColumnId ?? null;
}

type CreateCardParams = {
  columnId: string;
  type: string;
  title?: string;
  content?: string;
  metadata?: Record<string, unknown>;
};

export async function createCardInColumn(
  descriptor: BoardDescriptor,
  { columnId, type, title, content, metadata }: CreateCardParams
): Promise<void> {
  await createCard(descriptor.projectId, columnId, type, title, content, metadata);
}

type MoveCardParams = {
  cardPath: string;
  targetColumnId: string;
};

export async function moveCard(
  descriptor: BoardDescriptor,
  { cardPath, targetColumnId }: MoveCardParams
): Promise<void> {
  await moveCardFile(descriptor.projectId, cardPath, targetColumnId);
}

type DeleteCardParams = {
  cardPath: string;
};

export async function deleteCard(
  descriptor: BoardDescriptor,
  { cardPath }: DeleteCardParams
): Promise<void> {
  await deleteCardFile(descriptor.projectId, cardPath);
}

type UpdateCardParams = {
  cardPath: string;
  title?: string;
  content: string;
  metadata?: Record<string, unknown>;
};

export async function updateCardContent(
  descriptor: BoardDescriptor,
  { cardPath, title, content, metadata }: UpdateCardParams
): Promise<void> {
  await updateCardFile(
    descriptor.projectId,
    cardPath,
    title,
    content,
    metadata
  );
}
