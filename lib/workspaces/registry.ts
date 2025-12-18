import fs from "fs";
import path from "path";
import { normalizeWorkspaceEntry } from "./normalizer";
import type {
  ResolvedWorkspace,
  WorkspaceConfigLegacy,
} from "./types";

const WORKSPACES_FILE_PATH = path.join(process.cwd(), "workspaces.json");

type WorkspaceCache = {
  data: ResolvedWorkspace[];
  mtimeMs: number;
};

let workspaceCache: WorkspaceCache | null = null;

function readWorkspacesFile(): WorkspaceConfigLegacy[] {
  try {
    const raw = fs.readFileSync(WORKSPACES_FILE_PATH, "utf8");
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      throw new Error("workspaces.json must contain an array.");
    }
    return parsed as WorkspaceConfigLegacy[];
  } catch (error) {
    const nodeError = error as NodeJS.ErrnoException;
    if (nodeError?.code === "ENOENT") {
      return [];
    }
    throw error;
  }
}

function loadWorkspaces(): ResolvedWorkspace[] {
  const stats = fs.existsSync(WORKSPACES_FILE_PATH)
    ? fs.statSync(WORKSPACES_FILE_PATH)
    : null;
  const currentMtime = stats?.mtimeMs ?? 0;
  if (workspaceCache && workspaceCache.mtimeMs === currentMtime) {
    return workspaceCache.data;
  }

  const rawEntries = readWorkspacesFile();
  const normalizedEntries: ResolvedWorkspace[] = [];

  rawEntries.forEach((entry, index) => {
    try {
      const normalized = normalizeWorkspaceEntry(entry, {
        sourceLabel: `index ${index}`,
      });
      normalizedEntries.push(normalized);
    } catch (error) {
      console.error(
        `[workspaces] Failed to normalize workspace entry at index ${index}`,
        error
      );
    }
  });

  workspaceCache = {
    data: normalizedEntries,
    mtimeMs: currentMtime,
  };
  return normalizedEntries;
}

export function invalidateWorkspacesCache() {
  workspaceCache = null;
}

export function listWorkspaceConfigs(): ResolvedWorkspace[] {
  try {
    return loadWorkspaces();
  } catch (error) {
    console.error("[workspaces] Unable to load workspaces.json", error);
    workspaceCache = null;
    return [];
  }
}

function resolveWorkspaceByIdOrLabel(
  identifier: string
): ResolvedWorkspace | undefined {
  const workspaces = listWorkspaceConfigs();
  return workspaces.find(
    (entry) =>
      entry.id === identifier ||
      entry.projectId === identifier ||
      entry.label === identifier
  );
}

export function getWorkspaceConfig(projectId: string): ResolvedWorkspace {
  const normalizedId = projectId?.trim();
  if (!normalizedId) {
    throw new Error("projectId is required");
  }
  const workspace = resolveWorkspaceByIdOrLabel(normalizedId);
  if (!workspace) {
    throw new Error(`Workspace not found for project '${projectId}'`);
  }
  return workspace;
}

function ensureVaultSettingsPath(projectId: string, candidate: string): string {
  if (!candidate) {
    throw new Error(
      `Workspace '${projectId}' is missing a vault settings path`
    );
  }
  if (!path.isAbsolute(candidate)) {
    throw new Error(
      `Workspace '${projectId}' has a non-absolute vault settings path`
    );
  }
  if (!candidate.endsWith("_global_settings.md")) {
    throw new Error(
      `Workspace '${projectId}' has an invalid vault settings path (must target _global_settings.md)`
    );
  }
  return candidate;
}

export function getVaultSettingsPath(projectId: string): string {
  const workspace = getWorkspaceConfig(projectId);
  return ensureVaultSettingsPath(
    projectId,
    workspace.vault?.resolvedSettingsPath ?? ""
  );
}

export function getVaultRootPath(projectId: string): string {
  const workspace = getWorkspaceConfig(projectId);
  const rootPath = workspace.vault?.resolvedRootPath ?? "";
  if (!rootPath) {
    throw new Error(
      `Workspace '${projectId}' is missing a resolved vault root path`
    );
  }
  return rootPath;
}

export function getRepoRootPath(projectId: string): string {
  const workspace = getWorkspaceConfig(projectId);
  const repoRoot = workspace.repo?.rootPath ?? "";
  if (!repoRoot) {
    throw new Error(
      `Workspace '${projectId}' is missing repo.rootPath in workspaces.json`
    );
  }
  if (!path.isAbsolute(repoRoot)) {
    throw new Error(
      `Workspace '${projectId}' has a non-absolute repo.rootPath`
    );
  }
  return repoRoot;
}
