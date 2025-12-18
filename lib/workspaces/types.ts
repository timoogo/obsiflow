export type WorkspaceVaultConfig = {
  settingsPath?: string;
  rootPath?: string;
};

export type ResolvedWorkspaceVaultConfig = WorkspaceVaultConfig & {
  resolvedSettingsPath: string;
  resolvedRootPath: string;
};

export type WorkspaceRepoConfig = {
  rootPath: string;
};

export type WorkspaceConfigIssue =
  | "missingVaultLocation"
  | "conflictingVaultPaths"
  | "invalidVaultSettingsPath"
  | "invalidVaultRootPath"
  | "missingRepoRootPath"
  | "invalidRepoRootPath";

export type WorkspaceConfig = {
  id: string;
  label?: string;
  description?: string;
  projectId?: string;
  issues?: WorkspaceConfigIssue[];
  isIncomplete?: boolean;
  vault: WorkspaceVaultConfig;
  repo: WorkspaceRepoConfig;
};

export type ResolvedWorkspace = Omit<WorkspaceConfig, "vault"> & {
  vault: ResolvedWorkspaceVaultConfig;
};

export type WorkspaceConfigLegacy = Partial<WorkspaceConfig> & {
  settingsPath?: string;
  repoPath?: string;
  path?: string;
  name?: string;
  projectName?: string;
};
