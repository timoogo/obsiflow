import path from "path";
import type { BoardDescriptor } from "@/lib/obsiflow/board.identity";
import type { BoardWithContext } from "@/lib/server/board/types";
import {
  getProjectSettings,
  loadBoard as loadBoardFromFilesystem,
} from "@/lib/server/board";
import {
  resolveBoardFromUrl,
  type FilesystemBoardDescriptor,
  DEFAULT_COLUMNS,
} from "@/lib/server/board/board-filesystem";
import {
  createCard,
  deleteCardFile,
  moveCardFile,
  updateCard as updateCardFile,
} from "@/lib/vault/card-actions";
import {
  renderCardTemplateInstance,
  saveCardTemplate,
  type TemplateModuleInstance,
  type TemplateVariableDefinition,
} from "@/core/template-renderer";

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

type BaseCreateCardParams = {
  columnId: string;
  metadata?: Record<string, unknown>;
};

type TemplateCreateCardParams = BaseCreateCardParams & {
  templateId: string;
  variables?: Record<string, unknown>;
};

type ManualCreateCardParams = BaseCreateCardParams & {
  type: string;
  title?: string;
  content?: string;
};

type CreateCardParams = TemplateCreateCardParams | ManualCreateCardParams;

export type CreatedCardResult = {
  cardId: string;
  columnId: string;
  path: string;
};

function isTemplateCreateParams(
  params: CreateCardParams
): params is TemplateCreateCardParams {
  return typeof (params as TemplateCreateCardParams).templateId === "string";
}

export async function createCardInColumn(
  descriptor: BoardDescriptor,
  params: CreateCardParams
): Promise<CreatedCardResult> {
  const filesystemDescriptor = await resolveFilesystemDescriptor(descriptor);
  const columnAbsolutePath = resolveColumnAbsolutePath(
    filesystemDescriptor,
    params.columnId
  );
  if (isTemplateCreateParams(params)) {
    const rendered = await renderCardTemplateInstance(
      descriptor,
      params.templateId,
      params.variables ?? {}
    );
    const created = await createCard(
      descriptor.projectId,
      params.columnId,
      rendered.type,
      rendered.title,
      rendered.content,
      {
        ...rendered.metadata,
        ...(params.metadata ?? {}),
      },
      { columnAbsolutePath }
    );
    return created;
  }

  const title =
    typeof params.title === "string" && params.title.trim().length > 0
      ? params.title
      : params.type;
  const content = params.content ?? "";
  const created = await createCard(
    descriptor.projectId,
    params.columnId,
    params.type,
    title,
    content,
    params.metadata,
    { columnAbsolutePath }
  );
  return created;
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

type SaveTemplateParams = {
  name: string;
  layout: string;
  modules?: TemplateModuleInstance[];
  variables?: TemplateVariableDefinition[];
  description?: string;
  type?: string;
};

export async function saveTemplateFromCard(
  descriptor: BoardDescriptor,
  params: SaveTemplateParams
): Promise<string> {
  return saveCardTemplate(descriptor, {
    id: slugifyTemplateId(params.name),
    label: params.name,
    description: params.description,
    type: params.type ?? "card.default",
    variables: params.variables ?? [],
    modules: params.modules ?? [],
    layout: params.layout,
  });
}

function resolveColumnAbsolutePath(
  filesystemDescriptor: FilesystemBoardDescriptor,
  columnId: string
) {
  const isCoreColumn = (DEFAULT_COLUMNS as readonly string[]).includes(
    columnId as (typeof DEFAULT_COLUMNS)[number]
  );
  if (isCoreColumn) {
    return path.join(filesystemDescriptor.fsPath, columnId);
  }
  return path.join(filesystemDescriptor.fsPath, "_extras", columnId);
}

function slugifyTemplateId(name: string) {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64) || `template-${Date.now().toString(36)}`;
}
