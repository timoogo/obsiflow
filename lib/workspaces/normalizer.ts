import fs from "fs";
import path from "path";
import type {
  ResolvedWorkspace,
  WorkspaceConfigIssue,
  WorkspaceConfigLegacy,
  WorkspaceVaultConfig,
} from "./types";
import { GLOBAL_SETTINGS_FILENAME } from "./constants";

type NormalizeOptions = {
  sourceLabel?: string;
};

function coerceString(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function normalizeAbsolutePath(rawPath: string): string {
  return path.isAbsolute(rawPath)
    ? rawPath
    : path.resolve(process.cwd(), rawPath);
}

function normalizeVaultSettingsPath(
  rawPath: string,
  issues: WorkspaceConfigIssue[]
): string {
  const absolute = normalizeAbsolutePath(rawPath);
  if (!absolute.endsWith(GLOBAL_SETTINGS_FILENAME)) {
    issues.push("invalidVaultSettingsPath");
  }
  return absolute;
}

function normalizeVaultRootPath(
  rawPath: string,
  issues: WorkspaceConfigIssue[]
): string {
  const absolute = normalizeAbsolutePath(rawPath);
  try {
    const stats = fs.statSync(absolute);
    if (!stats.isDirectory()) {
      issues.push("invalidVaultRootPath");
    }
  } catch {
    issues.push("invalidVaultRootPath");
  }
  return absolute;
}

function normalizeRepoRootPath(
  rawPath: string | undefined,
  issues: WorkspaceConfigIssue[]
): string {
  if (!rawPath) {
    issues.push("missingRepoRootPath");
    return "";
  }
  const absolute = normalizeAbsolutePath(rawPath);
  return absolute;
}

export function normalizeWorkspaceEntry(
  entry: WorkspaceConfigLegacy,
  options?: NormalizeOptions
): ResolvedWorkspace {
  if (!entry || typeof entry !== "object") {
    throw new Error(
      `Invalid workspace entry${
        options?.sourceLabel ? ` (${options.sourceLabel})` : ""
      }`
    );
  }

  const id =
    coerceString(entry.id) ??
    coerceString(entry.projectId) ??
    coerceString(entry.name) ??
    coerceString(entry.label);

  if (!id) {
    throw new Error(
      `Workspace entry${
        options?.sourceLabel ? ` (${options.sourceLabel})` : ""
      } is missing an id`
    );
  }

  const issues: WorkspaceConfigIssue[] = [];
  const vaultSettingsPathInput =
    coerceString(entry.vault?.settingsPath) ?? coerceString(entry.settingsPath);
  const vaultRootPathInput = coerceString(entry.vault?.rootPath);
  const hasSettingsPath = Boolean(vaultSettingsPathInput);
  const hasRootPath = Boolean(vaultRootPathInput);

  if (hasSettingsPath && hasRootPath) {
    issues.push("conflictingVaultPaths");
  }
  if (!hasSettingsPath && !hasRootPath) {
    issues.push("missingVaultLocation");
  }

  let resolvedSettingsPath = "";
  let resolvedRootPath = "";

  if (hasSettingsPath && vaultSettingsPathInput) {
    resolvedSettingsPath = normalizeVaultSettingsPath(
      vaultSettingsPathInput,
      issues
    );
    resolvedRootPath = path.dirname(resolvedSettingsPath);
  } else if (hasRootPath && vaultRootPathInput) {
    const normalizedRootPath = normalizeVaultRootPath(
      vaultRootPathInput,
      issues
    );
    resolvedRootPath = normalizedRootPath;
    resolvedSettingsPath = normalizedRootPath
      ? path.join(normalizedRootPath, GLOBAL_SETTINGS_FILENAME)
      : "";
  }
  const repoRootPath = normalizeRepoRootPath(
    coerceString(entry.repo?.rootPath) ??
      coerceString(entry.repoPath) ??
      coerceString((entry as { path?: string }).path),
    issues
  );

  const normalizedVault: WorkspaceVaultConfig = {
    settingsPath: hasSettingsPath ? resolvedSettingsPath : undefined,
    rootPath: hasRootPath ? resolvedRootPath : undefined,
  };

  const resolved: ResolvedWorkspace = {
    id,
    label:
      coerceString(entry.label) ??
      coerceString(entry.name) ??
      coerceString(entry.projectName) ??
      id,
    description: coerceString(entry.description),
    projectId: coerceString(entry.projectId),
    vault: {
      ...normalizedVault,
      resolvedSettingsPath,
      resolvedRootPath,
    },
    repo: { rootPath: repoRootPath },
  };

  if (issues.length > 0) {
    resolved.issues = issues;
    resolved.isIncomplete = true;
  }

  return resolved;
}
