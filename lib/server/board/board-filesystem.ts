import type { Dirent } from "fs";
import fs from "fs/promises";
import path from "path";
import {
  DEFAULT_COLUMNS as BASE_DEFAULT_COLUMNS,
  GLOBAL_SETTINGS_FILENAME,
} from "../../workspaces/constants";

export const ISOLATED_BOARD_NAME_REGEX = /^[a-zA-Z0-9_-]+$/;
export const BRANCH_ROOT_DIR = "branches";
export const BRANCH_BOARD_DIR = "branch";
export const ISOLATED_DIR = "isolated";
export const DEFAULT_COLUMNS = BASE_DEFAULT_COLUMNS;
const COLUMN_SETTINGS_FILE = "_column_settings.md";
const BRANCH_SETTINGS_FILE = "_branch_settings.md";
const GLOBAL_SETTINGS_FILE = GLOBAL_SETTINGS_FILENAME;

export type BoardKind = "branch" | "isolated";

export type FilesystemBoardDescriptor = {
  kind: BoardKind;
  name: string;
  branchName: string;
  fsPath: string;
  slug: string;
};

export type BranchWithBoards = {
  branchName: string;
  branchBoard: FilesystemBoardDescriptor;
  isolatedBoards: FilesystemBoardDescriptor[];
};

export type BoardUrlParams =
  | { branchName: string; mode: "branch" }
  | { branchName: string; mode: "isolated"; boardName: string };

export async function discoverBranchesAndBoards(
  workspaceRoot: string
): Promise<BranchWithBoards[]> {
  const branchesRoot = path.join(workspaceRoot, BRANCH_ROOT_DIR);
  const entries = await readDirectory(branchesRoot);
  const directories = entries.filter((entry) => entry.isDirectory());
  directories.sort((a, b) => a.name.localeCompare(b.name));

  const result: BranchWithBoards[] = [];

  for (const entry of directories) {
    const branchName = entry.name;
    const branchRoot = path.join(branchesRoot, branchName);
    const branchBoardPath = await ensureBranchBoardFolder(branchRoot);
    const branchBoard: FilesystemBoardDescriptor = {
      kind: "branch",
      name: branchName,
      branchName,
      fsPath: branchBoardPath,
      slug: "branch",
    };
    const isolatedBoards = await discoverIsolatedBoards(branchRoot, branchName);
    result.push({
      branchName,
      branchBoard,
      isolatedBoards,
    });
  }

  return result;
}

export async function ensureBranchBoardFolder(
  branchRoot: string
): Promise<string> {
  await assertDirectoryExists(
    branchRoot,
    `Missing branch folder: ${branchRoot}`
  );
  const boardDirPath = path.join(branchRoot, BRANCH_BOARD_DIR);
  await fs.mkdir(boardDirPath, { recursive: true });
  await ensureDefaultColumns(boardDirPath);
  return boardDirPath;
}

export async function discoverIsolatedBoards(
  branchRoot: string,
  branchName: string
): Promise<FilesystemBoardDescriptor[]> {
  const isolatedRoot = path.join(branchRoot, ISOLATED_DIR);
  const entries = await readDirectory(isolatedRoot);
  if (!entries.length) {
    return [];
  }

  const directories = entries.filter(
    (entry) => entry.isDirectory() && ISOLATED_BOARD_NAME_REGEX.test(entry.name)
  );
  directories.sort((a, b) => a.name.localeCompare(b.name));

  return directories.map((entry) => ({
    kind: "isolated" as const,
    name: entry.name,
    branchName,
    fsPath: path.join(isolatedRoot, entry.name),
    slug: entry.name,
  }));
}

export function resolveBoardFromUrl(
  workspaceRoot: string,
  params: BoardUrlParams
): FilesystemBoardDescriptor {
  const branchRoot = path.join(
    workspaceRoot,
    BRANCH_ROOT_DIR,
    params.branchName
  );

  if (params.mode === "branch") {
    return {
      kind: "branch",
      name: params.branchName,
      branchName: params.branchName,
      fsPath: path.join(branchRoot, BRANCH_BOARD_DIR),
      slug: "branch",
    };
  }

  if (!ISOLATED_BOARD_NAME_REGEX.test(params.boardName)) {
    throw new Error(
      `Invalid isolated board name '${params.boardName}' for branch '${params.branchName}'`
    );
  }

  return {
    kind: "isolated",
    name: params.boardName,
    branchName: params.branchName,
    fsPath: path.join(branchRoot, ISOLATED_DIR, params.boardName),
    slug: params.boardName,
  };
}

export function resolveBranchRootPath(
  board: FilesystemBoardDescriptor
): string {
  if (board.kind === "branch") {
    return path.dirname(board.fsPath);
  }
  return path.dirname(path.dirname(board.fsPath));
}

export async function resolveBoardSettingsPath(
  board: FilesystemBoardDescriptor
): Promise<string> {
  const columnSettingsPath = path.join(board.fsPath, COLUMN_SETTINGS_FILE);
  if (await pathExists(columnSettingsPath)) {
    return columnSettingsPath;
  }

  const branchRoot = resolveBranchRootPath(board);
  const branchSettingsPath = path.join(branchRoot, BRANCH_SETTINGS_FILE);
  if (await pathExists(branchSettingsPath)) {
    return branchSettingsPath;
  }

  const globalSettingsPath = await resolveGlobalSettingsPath(branchRoot);
  if (globalSettingsPath) {
    return globalSettingsPath;
  }

  throw new Error(
    `Unable to locate ${GLOBAL_SETTINGS_FILE} for board at '${board.fsPath}'`
  );
}

async function resolveGlobalSettingsPath(
  branchRootPath: string
): Promise<string | null> {
  let currentDir = branchRootPath;
  while (true) {
    const candidate = path.join(currentDir, GLOBAL_SETTINGS_FILE);
    if (await pathExists(candidate)) {
      return candidate;
    }
    const parent = path.dirname(currentDir);
    if (parent === currentDir) {
      return null;
    }
    currentDir = parent;
  }
}

export async function createIsolatedBoard(
  workspaceRoot: string,
  branchName: string,
  boardName: string
): Promise<FilesystemBoardDescriptor> {
  if (!ISOLATED_BOARD_NAME_REGEX.test(boardName)) {
    throw new Error(`Invalid isolated board name '${boardName}'`);
  }

  const branchRoot = path.join(workspaceRoot, BRANCH_ROOT_DIR, branchName);
  await assertDirectoryExists(
    branchRoot,
    `Cannot create isolated board. Missing branch folder: ${branchRoot}`
  );

  const isolatedRoot = path.join(branchRoot, ISOLATED_DIR);
  await fs.mkdir(isolatedRoot, { recursive: true });

  const boardDirPath = path.join(isolatedRoot, boardName);
  if (await pathExists(boardDirPath)) {
    throw new Error(
      `Isolated board '${boardName}' already exists for branch '${branchName}'`
    );
  }

  await fs.mkdir(boardDirPath);
  await ensureDefaultColumns(boardDirPath);

  return {
    kind: "isolated",
    name: boardName,
    branchName,
    fsPath: boardDirPath,
    slug: boardName,
  };
}

export function getColumnFsPath(
  board: FilesystemBoardDescriptor,
  columnId: string
): string {
  return path.join(board.fsPath, columnId);
}

async function ensureDefaultColumns(boardDirPath: string) {
  for (const column of DEFAULT_COLUMNS) {
    await fs.mkdir(path.join(boardDirPath, column), { recursive: true });
  }
}

async function readDirectory(dirPath: string): Promise<Dirent[]> {
  try {
    return await fs.readdir(dirPath, { withFileTypes: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return [];
    }
    throw error;
  }
}

async function assertDirectoryExists(dirPath: string, errorMessage: string) {
  try {
    const stats = await fs.stat(dirPath);
    if (!stats.isDirectory()) {
      throw new Error(errorMessage);
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      throw new Error(errorMessage);
    }
    throw error;
  }
}

async function pathExists(targetPath: string): Promise<boolean> {
  try {
    await fs.access(targetPath);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return false;
    }
    throw error;
  }
}

// TODO: Replace loadBoardForBranch with a generic loadBoard(FilesystemBoardDescriptor).
// TODO: Drive card creation from a FilesystemBoardDescriptor and a column identifier.
