import path from "path";
import type {
  WorkspaceConfig,
  WorkspaceConfigIssue,
  WorkspaceConfigLegacy,
} from "./types";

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
  rawPath: string | undefined,
  issues: WorkspaceConfigIssue[]
): string {
  if (!rawPath) {
    issues.push("missingVaultSettingsPath");
    return "";
  }
  const absolute = normalizeAbsolutePath(rawPath);
  if (!absolute.endsWith("_global_settings.md")) {
    issues.push("invalidVaultSettingsPath");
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
): WorkspaceConfig {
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
  const vaultSettingsPath = normalizeVaultSettingsPath(
    coerceString(entry.vault?.settingsPath) ?? coerceString(entry.settingsPath),
    issues
  );
  const repoRootPath = normalizeRepoRootPath(
    coerceString(entry.repo?.rootPath) ??
      coerceString(entry.repoPath) ??
      coerceString((entry as { path?: string }).path),
    issues
  );

  const normalized: WorkspaceConfig = {
    id,
    label:
      coerceString(entry.label) ??
      coerceString(entry.name) ??
      coerceString(entry.projectName) ??
      id,
    description: coerceString(entry.description),
    projectId: coerceString(entry.projectId),
    vault: { settingsPath: vaultSettingsPath },
    repo: { rootPath: repoRootPath },
  };

  if (issues.length > 0) {
    normalized.issues = issues;
    normalized.isIncomplete = true;
  }

  return normalized;
}
