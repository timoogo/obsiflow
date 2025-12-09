import fs from "fs/promises";
import path from "path";
import matter from "gray-matter";
import type { Dirent } from "fs";
import type {
  BoardWithContext,
  BranchContext,
  BranchInfo,
} from "./board/types";
import type { FilesystemBoardDescriptor } from "./board/board-filesystem";
import {
  DEFAULT_COLUMNS,
  getColumnFsPath,
  resolveBoardSettingsPath,
} from "./board/board-filesystem";
import {
  mergeCardIdsWithOrder,
  normalizeCardsOrder,
  type CardsOrderMap,
} from "./board/card-order";
import type { BoardDTO } from "@/lib/vault/types";
import workspaces from "@/workspaces.json";

type WorkspaceEntry = {
  id?: string;
  projectId?: string;
  label?: string;
  name?: string;
  settingsPath: string;
};

const typedWorkspaces = workspaces as WorkspaceEntry[];

export function resolveDefaultProjectId(): string {
  const workspace = typedWorkspaces[0];
  if (!workspace) {
    throw new Error("No workspace defined in workspaces.json");
  }
  return (
    workspace.id ??
    workspace.projectId ??
    workspace.label ??
    workspace.name ??
    "default"
  );
}

export function mapBranchToDirName(branchName: string): string {
  return branchName.replaceAll("/", "__");
}

export function mapDirNameToBranch(dirName: string): string {
  return dirName.replaceAll("__", "/");
}

export async function readMarkdown(filePath: string) {
  const raw = await fs.readFile(filePath, "utf8");
  const parsed = matter(raw);
  return {
    frontmatter: parsed.data ?? {},
    content: parsed.content ?? "",
  };
}

export async function getProjectSettings(projectId: string) {
  const workspace = typedWorkspaces.find(
    (entry) => entry.id === projectId || entry.projectId === projectId
  );
  if (!workspace) {
    throw new Error(`Workspace not found for project '${projectId}'`);
  }

  const settingsPath = workspace.settingsPath;
  const settingsDir = path.dirname(settingsPath);
  const { frontmatter } = await readMarkdown(settingsPath);

  const repoPath = String(frontmatter.repoPath ?? "");
  if (!repoPath) {
    throw new Error(`Missing repoPath in ${settingsPath}`);
  }

  const projectRootSetting =
    typeof frontmatter.projectRoot === "string"
      ? frontmatter.projectRoot
      : ".";
  const projectRoot = path.resolve(settingsDir, projectRootSetting);

  const projectLabel =
    (frontmatter.projectLabel as string | undefined) ??
    (frontmatter.projectName as string | undefined) ??
    workspace.name ??
    projectId;

  const defaultBranch = String(frontmatter.defaultBranch ?? "main");
  return {
    projectRoot,
    repoPath,
    projectLabel,
    defaultBranch,
  };
}

async function isBranchDirectory(projectRoot: string, entry: Dirent) {
  if (!entry.isDirectory()) return false;
  if (entry.name.startsWith("_")) return false;
  const settingsPath = path.join(projectRoot, entry.name, "_global_settings.md");
  try {
    await fs.access(settingsPath);
    return true;
  } catch {
    return false;
  }
}

export async function listBranches(projectId: string): Promise<BranchInfo[]> {
  const { projectRoot } = await getProjectSettings(projectId);
  const entries = await fs.readdir(projectRoot, { withFileTypes: true });
  const branches: BranchInfo[] = [];

  for (const entry of entries) {
    if (!(await isBranchDirectory(projectRoot, entry))) continue;
    const branchDirName = entry.name;
    branches.push({
      branchDirName,
      branchName: mapDirNameToBranch(branchDirName),
    });
  }

  return branches.sort((a, b) => a.branchName.localeCompare(b.branchName));
}

export async function buildBranchContext(
  projectId: string,
  branchName: string
): Promise<BranchContext> {
  const { projectRoot, repoPath } = await getProjectSettings(projectId);
  const branchDirName = mapBranchToDirName(branchName);
  const branchDirPath = path.join(projectRoot, branchDirName);
  try {
    const stats = await fs.stat(branchDirPath);
    if (!stats.isDirectory()) {
      throw new Error("Branch path is not a directory");
    }
  } catch (error) {
    throw new Error(
      `Branch directory not found for ${branchName} (${branchDirPath})`
    );
  }

  return {
    projectId,
    projectRoot,
    repoPath,
    branchName,
    branchDirName,
    branchDirPath,
  };
}

async function loadColumnSettings(columnDirPath: string) {
  const settingsPath = path.join(columnDirPath, "_settings.md");
  try {
    const { frontmatter } = await readMarkdown(settingsPath);
    return frontmatter;
  } catch {
    return {};
  }
}

async function collectColumns(branchDirPath: string) {
  const columns = new Map<
    string,
    { dirPath: string; kind: "core" | "custom" }
  >();
  const entries = await fs.readdir(branchDirPath, { withFileTypes: true });

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    if (entry.name.startsWith("_")) continue;
    columns.set(entry.name, {
      dirPath: path.join(branchDirPath, entry.name),
      kind: "core",
    });
  }

  const extrasDir = path.join(branchDirPath, "_extras");
  try {
    const extrasEntries = await fs.readdir(extrasDir, { withFileTypes: true });
    for (const entry of extrasEntries) {
      if (!entry.isDirectory()) continue;
      if (entry.name.startsWith("_")) continue;
      columns.set(entry.name, {
        dirPath: path.join(extrasDir, entry.name),
        kind: "custom",
      });
    }
  } catch {
    // ignore missing _extras
  }

  return columns;
}

function normalizeColumnsOrder(
  available: Map<string, { dirPath: string; kind: "core" | "custom" }>,
  preferred?: unknown
) {
  const order: string[] = [];
  if (Array.isArray(preferred)) {
    for (const value of preferred) {
      if (typeof value !== "string") continue;
      if (!available.has(value)) continue;
      if (order.includes(value)) continue;
      order.push(value);
    }
  }
  const remaining = Array.from(available.keys()).filter(
    (id) => !order.includes(id)
  );
  remaining.sort();
  return [...order, ...remaining];
}

export async function loadBoardForBranch(
  context: BranchContext
): Promise<BoardWithContext> {
  const branchSettingsPath = path.join(
    context.branchDirPath,
    "_global_settings.md"
  );
  const { frontmatter: branchSettings } = await readMarkdown(
    branchSettingsPath
  );
  const { projectLabel } = await getProjectSettings(context.projectId);

  const columnsMeta = await collectColumns(context.branchDirPath);
  const columnsOrder = normalizeColumnsOrder(
    columnsMeta,
    branchSettings.columnsOrder
  );
  const cardsOrderSettings = normalizeCardsOrder(branchSettings.cardsOrder);

  const board: BoardWithContext = {
    workspace: "default",
    projectId: context.projectId,
    projectName: String(projectLabel ?? context.projectId),
    columnsOrder,
    columns: {},
    cards: {},
    invalidCards: [],
    branchName: context.branchName,
    branchDirName: context.branchDirName,
    repoPath: context.repoPath,
    descriptor: {
      projectId: context.projectId,
      branchName: context.branchName,
      mode: "branch",
    },
  };

  for (const columnId of columnsOrder) {
    const meta = columnsMeta.get(columnId);
    if (!meta) continue;
    const columnSettings = await loadColumnSettings(meta.dirPath);
    const columnRelativePath = path.relative(context.projectRoot, meta.dirPath);
    const filesystemCardIds: string[] = [];
    let columnEntries: Dirent[] = [];
    try {
      columnEntries = await fs.readdir(meta.dirPath, { withFileTypes: true });
    } catch {
      columnEntries = [];
    }

    for (const entry of columnEntries) {
      if (!entry.isFile()) continue;
      if (!entry.name.endsWith(".md")) continue;
      if (entry.name.startsWith("_")) continue;

      const cardPath = path.join(meta.dirPath, entry.name);
      const { frontmatter, content } = await readMarkdown(cardPath);
      const cardId = path.basename(entry.name, path.extname(entry.name));
      const { _sys, ...yaml } = frontmatter as Record<string, unknown> & {
        _sys?: BoardDTO["cards"][string]["sys"];
      };
      const sys = _sys ?? {
        id: cardId,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        lastEditor: {
          source: "ui" as const,
          at: new Date().toISOString(),
        },
      };

      board.cards[cardId] = {
        id: cardId,
        columnId,
        path: path.relative(context.projectRoot, cardPath),
        yaml,
        sys,
        content: content.trim(),
      };
      filesystemCardIds.push(cardId);
    }

    const orderedCardIds = mergeCardIdsWithOrder(
      filesystemCardIds,
      cardsOrderSettings[columnId]
    );

    board.columns[columnId] = {
      id: columnId,
      path: columnRelativePath,
      kind: meta.kind,
      settings: columnSettings,
      cardIds: orderedCardIds,
    };
  }

  return board;
}

export async function loadBoard(
  board: FilesystemBoardDescriptor
): Promise<BoardWithContext> {
  const boardContext = await resolveBoardContext(board);
  const columnsMeta = await collectBoardColumnsFromDescriptor(board);
  const columnsOrder = buildBoardColumnsOrder(columnsMeta);
  const cardsOrderSettings = await loadCardsOrderForBoard(board);

  const normalizedBoard: BoardWithContext = {
    workspace: boardContext.workspaceName,
    projectId: boardContext.projectId,
    projectName: boardContext.projectName,
    columnsOrder,
    columns: {},
    cards: {},
    invalidCards: [],
    branchName: board.branchName,
    branchDirName: board.branchName,
    repoPath: boardContext.repoPath,
    descriptor: {
      projectId: boardContext.projectId,
      branchName: board.branchName,
      mode: board.kind === "isolated" ? "isolated" : "branch",
      slug: board.kind === "isolated" ? board.slug : undefined,
    },
  };

  for (const columnId of columnsOrder) {
    const meta = columnsMeta.get(columnId);
    if (!meta) continue;
    const columnSettings = await loadColumnSettings(meta);
    const columnRelativePath = path.relative(
      boardContext.projectRoot,
      meta
    );
    const filesystemCardIds = await loadCardsForColumn(
      columnId,
      meta,
      boardContext.projectRoot,
      normalizedBoard
    );
    const orderedCardIds = mergeCardIdsWithOrder(
      filesystemCardIds,
      cardsOrderSettings[columnId]
    );

    normalizedBoard.columns[columnId] = {
      id: columnId,
      path: columnRelativePath,
      kind: determineColumnKind(columnId),
      settings: columnSettings,
      cardIds: orderedCardIds,
    };
  }

  return normalizedBoard;
}

async function resolveBoardContext(board: FilesystemBoardDescriptor) {
  const { entry } = findWorkspaceForBoard(board.fsPath);
  const projectId = resolveWorkspaceProjectId(entry);
  const workspaceName = resolveWorkspaceName(entry, projectId);
  const { projectRoot, repoPath, projectLabel } = await getProjectSettings(
    projectId
  );

  return {
    projectId,
    projectName: String(projectLabel ?? workspaceName ?? projectId),
    projectRoot,
    repoPath,
    workspaceName,
  };
}

function findWorkspaceForBoard(boardPath: string) {
  const normalizedBoardPath = path.resolve(boardPath);

  for (const entry of typedWorkspaces) {
    if (!entry.settingsPath) continue;
    const workspaceRoot = path.resolve(path.dirname(entry.settingsPath));
    if (isPathInside(workspaceRoot, normalizedBoardPath)) {
      return { entry, workspaceRoot };
    }
  }

  throw new Error(
    `Workspace not found for board at path '${normalizedBoardPath}'`
  );
}

function resolveWorkspaceProjectId(entry: WorkspaceEntry) {
  const projectId = entry.id ?? entry.projectId;

  if (!projectId) {
    throw new Error(
      `Workspace entry (${entry.settingsPath}) is missing both 'id' and 'projectId'`
    );
  }

  return projectId;
}

function resolveWorkspaceName(entry: WorkspaceEntry, fallback: string) {
  return entry.label ?? entry.name ?? fallback;
}

function isPathInside(parent: string, child: string) {
  const relative = path.relative(parent, child);
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

async function collectBoardColumnsFromDescriptor(
  board: FilesystemBoardDescriptor
) {
  let entries: Dirent[];
  try {
    entries = await fs.readdir(board.fsPath, { withFileTypes: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      throw new Error(`Board directory not found at '${board.fsPath}'`);
    }
    throw error;
  }

  const columns = new Map<string, string>();

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    if (entry.name.startsWith("_")) continue;
    columns.set(entry.name, getColumnFsPath(board, entry.name));
  }

  return columns;
}

function buildBoardColumnsOrder(columns: Map<string, string>) {
  const preferred: string[] = [...DEFAULT_COLUMNS];
  const extras = Array.from(columns.keys()).filter(
    (columnId) => !preferred.includes(columnId)
  );
  extras.sort();
  return [
    ...preferred.filter((columnId) => columns.has(columnId)),
    ...extras,
  ];
}

function determineColumnKind(columnId: string): "core" | "custom" {
  return (DEFAULT_COLUMNS as readonly string[]).includes(columnId)
    ? "core"
    : "custom";
}

async function loadCardsForColumn(
  columnId: string,
  columnDirPath: string,
  projectRoot: string,
  board: BoardWithContext
) {
  let entries: Dirent[] = [];
  try {
    entries = await fs.readdir(columnDirPath, { withFileTypes: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return [];
    }
    throw error;
  }

  const cardIds: string[] = [];

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    if (!entry.name.endsWith(".md")) continue;
    if (entry.name.startsWith("_")) continue;

    const cardPath = path.join(columnDirPath, entry.name);
    const { frontmatter, content } = await readMarkdown(cardPath);
    const cardId = path.basename(entry.name, path.extname(entry.name));
    const { _sys, ...yaml } = frontmatter as Record<string, unknown> & {
      _sys?: BoardDTO["cards"][string]["sys"];
    };
    const sys = _sys ?? createDefaultCardSys(cardId);

    board.cards[cardId] = {
      id: cardId,
      columnId,
      path: path.relative(projectRoot, cardPath),
      yaml,
      sys,
      content: content.trim(),
    };
    cardIds.push(cardId);
  }

  return cardIds;
}

async function loadCardsOrderForBoard(
  board: FilesystemBoardDescriptor
): Promise<CardsOrderMap> {
  const settingsPath = await resolveBoardSettingsPath(board);
  try {
    const { frontmatter } = await readMarkdown(settingsPath);
    return normalizeCardsOrder(frontmatter.cardsOrder);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw error;
    }
    return {};
  }
}

function createDefaultCardSys(cardId: string): BoardDTO["cards"][string]["sys"] {
  const timestamp = new Date().toISOString();
  return {
    id: cardId,
    createdAt: timestamp,
    updatedAt: timestamp,
    lastEditor: {
      source: "ui",
      at: timestamp,
    },
  };
}
