export type WorkspaceVaultConfig = {
  settingsPath: string;
};

export type WorkspaceRepoConfig = {
  rootPath: string;
};

export type WorkspaceConfigIssue =
  | "missingVaultSettingsPath"
  | "invalidVaultSettingsPath"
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

export type WorkspaceConfigLegacy = Partial<WorkspaceConfig> & {
  settingsPath?: string;
  repoPath?: string;
  path?: string;
  name?: string;
  projectName?: string;
};
