import fs from "fs/promises";
import path from "path";
import matter from "gray-matter";
import type { Dirent } from "fs";
import type {
  BoardWithContext,
  BranchContext,
  BranchInfo,
} from "./board/types";
import type { BoardDTO } from "@/lib/vault/types";
import workspaces from "@/workspaces.json";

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
  const workspace = workspaces.find(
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
  };

  for (const columnId of columnsOrder) {
    const meta = columnsMeta.get(columnId);
    if (!meta) continue;
    const columnSettings = await loadColumnSettings(meta.dirPath);
    const columnRelativePath = path.relative(context.projectRoot, meta.dirPath);
    const cardIds: string[] = [];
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
      cardIds.push(cardId);
    }

    board.columns[columnId] = {
      id: columnId,
      path: columnRelativePath,
      kind: meta.kind,
      settings: columnSettings,
      cardIds,
    };
  }

  return board;
}
