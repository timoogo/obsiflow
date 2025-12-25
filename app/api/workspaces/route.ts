import { DEFAULT_COLUMNS } from "@/lib/workspaces/constants";
import { normalizeWorkspaceEntry } from "@/lib/workspaces/normalizer";
import {
  getVaultSettingsPath,
  invalidateWorkspacesCache,
  listWorkspaceConfigs,
} from "@/lib/workspaces/registry";
import type {
  ResolvedWorkspace,
  WorkspaceConfigLegacy,
} from "@/lib/workspaces/types";
import { promises as fs } from "fs";
import { NextResponse } from "next/server";
import path from "path";

const WORKSPACES_FILE_PATH = path.join(process.cwd(), "workspaces.json");

type CreateWorkspacePayload = {
  id?: unknown;
  label?: unknown;
  description?: unknown;
  vault?: { settingsPath?: unknown; rootPath?: unknown };
  repo?: { rootPath?: unknown };
  settingsPath?: unknown;
  repoPath?: unknown;
  rootPath?: unknown;
};

function extractString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

async function readWorkspaces(): Promise<WorkspaceConfigLegacy[]> {
  try {
    const raw = await fs.readFile(WORKSPACES_FILE_PATH, "utf-8");
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      throw new Error("Le fichier workspaces.json doit contenir un tableau.");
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

function serializeWorkspaceConfig(
  workspace: ResolvedWorkspace
): WorkspaceConfigLegacy {
  const vaultConfig: WorkspaceConfigLegacy["vault"] = {};
  if (workspace.vault.settingsPath) {
    vaultConfig.settingsPath = workspace.vault.settingsPath;
  }
  if (workspace.vault.rootPath) {
    (vaultConfig as { rootPath?: string }).rootPath = workspace.vault.rootPath;
  }
  return {
    id: workspace.id,
    label: workspace.label,
    description: workspace.description,
    projectId: workspace.projectId,
    vault: vaultConfig,
    repo: {
      rootPath: workspace.repo.rootPath,
    },
  };
}

async function writeWorkspaces(
  workspaces: WorkspaceConfigLegacy[]
): Promise<void> {
  const serialized = `${JSON.stringify(workspaces, null, 2)}\n`;
  await fs.writeFile(WORKSPACES_FILE_PATH, serialized, "utf-8");
}

export async function GET() {
  const workspaces = listWorkspaceConfigs();
  return NextResponse.json(workspaces);
}

export async function POST(request: Request) {
  let payload: CreateWorkspacePayload;
  try {
    payload = (await request.json()) as CreateWorkspacePayload;
  } catch {
    return NextResponse.json(
      { error: "Corps de requête invalide." },
      { status: 400 }
    );
  }

  if (!payload || typeof payload !== "object") {
    return NextResponse.json(
      { error: "Corps de requête invalide." },
      { status: 400 }
    );
  }

  const id = extractString(payload.id);
  const label = extractString(payload.label);
  const description = extractString(payload.description);
  const vaultSettingsPath =
    extractString(payload.vault?.settingsPath) ||
    extractString(payload.settingsPath);
  const vaultRootPath =
    extractString(payload.vault?.rootPath) || extractString(payload.rootPath);
  const usesVaultRootPath = Boolean(vaultRootPath);
  const repoRootPath =
    extractString(payload.repo?.rootPath) || extractString(payload.repoPath);

  if (!id) {
    return NextResponse.json(
      { error: "Le champ id est obligatoire." },
      { status: 400 }
    );
  }

  if (vaultSettingsPath && vaultRootPath) {
    return NextResponse.json(
      {
        error:
          "Ne fournis pas vault.settingsPath et vault.rootPath en même temps.",
      },
      { status: 400 }
    );
  }

  if (!vaultSettingsPath && !vaultRootPath) {
    return NextResponse.json(
      {
        error: "Le champ vault.settingsPath ou vault.rootPath est obligatoire.",
      },
      { status: 400 }
    );
  }

  if (!repoRootPath) {
    return NextResponse.json(
      { error: "Le champ repo.rootPath est obligatoire." },
      { status: 400 }
    );
  }

  const candidateEntry: WorkspaceConfigLegacy = {
    id,
    label: label || undefined,
    description: description || undefined,
    vault: vaultSettingsPath
      ? { settingsPath: vaultSettingsPath }
      : { rootPath: vaultRootPath },
    repo: { rootPath: repoRootPath },
  };

  let normalized: ResolvedWorkspace;
  try {
    normalized = normalizeWorkspaceEntry(candidateEntry, {
      sourceLabel: id,
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Impossible de normaliser le workspace.",
      },
      { status: 400 }
    );
  }

  if (normalized.issues?.length) {
    return NextResponse.json(
      {
        error: `Configuration invalide (${normalized.issues.join(", ")})`,
      },
      { status: 400 }
    );
  }

  try {
    const workspaces = await readWorkspaces();
    const duplicate = workspaces.some(
      (entry) => extractString(entry.id) === normalized.id
    );
    if (duplicate) {
      return NextResponse.json(
        { error: "Un workspace avec cet id existe déjà" },
        { status: 409 }
      );
    }

    const serializedExisting = workspaces.map((entry, index) => {
      try {
        return serializeWorkspaceConfig(
          normalizeWorkspaceEntry(entry, { sourceLabel: `index ${index}` })
        );
      } catch (error) {
        console.warn(
          `[workspaces] Workspace invalide ignoré lors de la sauvegarde (index ${index})`,
          error
        );
        return null;
      }
    });

    const filteredExisting = serializedExisting.filter(
      (entry): entry is WorkspaceConfigLegacy => Boolean(entry)
    );

    filteredExisting.push(serializeWorkspaceConfig(normalized));
    await writeWorkspaces(filteredExisting);
    invalidateWorkspacesCache();

    if (usesVaultRootPath) {
      let settingsPath: string;
      try {
        settingsPath = getVaultSettingsPath(normalized.id);
      } catch (error) {
        console.error(
          `[workspaces] Unable to resolve vault settings path for '${normalized.id}'`,
          error
        );
        return NextResponse.json(
          { error: "Impossible de résoudre le chemin du vault." },
          { status: 500 }
        );
      }
      await ensureVaultInitialized({
        settingsPath,
        projectId: normalized.projectId ?? normalized.id,
        projectName: normalized.label ?? normalized.projectId ?? normalized.id,
      });

      const vaultRootPath = path.dirname(settingsPath);

      await ensureDefaultBranchInitialized({
        vaultRootPath,
        defaultBranch: "main",
      });

      await ensureWorkspaceLayoutIsValid(vaultRootPath);
    }

    const responsePayload = serializeWorkspaceConfig(normalized);
    console.debug("[workspaces] POST /api/workspaces result", {
      payloadId: id,
      normalizedId: normalized.id,
      normalizedProjectId: normalized.projectId ?? null,
      responseId: responsePayload.id,
      responseProjectId: responsePayload.projectId ?? null,
    });
    return NextResponse.json(responsePayload, {
      status: 201,
    });
  } catch (error) {
    console.error("[workspaces] Échec de la création du workspace", error);
    return NextResponse.json(
      { error: "Erreur interne serveur" },
      { status: 500 }
    );
  }
}

function buildMinimalGlobalSettingsContent(
  projectId: string,
  projectName: string
): string {
  const quotedProjectId = JSON.stringify(projectId);
  const quotedProjectName = JSON.stringify(projectName);
  const columns = DEFAULT_COLUMNS.map((column) => `  - ${column}`).join("\n");
  const cardsOrder = DEFAULT_COLUMNS.map((column) => `  ${column}: []`).join(
    "\n"
  );

  return `---
  projectId: ${quotedProjectId}
  projectName: ${quotedProjectName}
  columnsOrder:
  ${columns}
  cardsOrder:
  ${cardsOrder}
  ---
  
  `;
}

async function ensureVaultInitialized(options: {
  settingsPath: string;
  projectId: string;
  projectName: string;
}) {
  const settingsPath = options.settingsPath;
  if (!settingsPath) {
    console.warn(
      `[workspaces] Missing settings path for project '${options.projectId}', skipping initialization.`
    );
    return;
  }
  try {
    await fs.access(settingsPath);
    return;
  } catch {
    // continue
  }
  const settingsDir = path.dirname(settingsPath);
  await fs.mkdir(settingsDir, { recursive: true });
  const content = buildMinimalGlobalSettingsContent(
    options.projectId,
    options.projectName
  );
  await fs.writeFile(settingsPath, content, "utf-8");
}

function mapBranchToDirName(branchName: string): string {
  return branchName.replaceAll("/", "__");
}

function buildMinimalBranchSettingsContent(): string {
  const columns = DEFAULT_COLUMNS.map((column) => `  - ${column}`).join("\n");
  const cardsOrder = DEFAULT_COLUMNS.map((column) => `  ${column}: []`).join(
    "\n"
  );

  return `---
columnsOrder:
${columns}
cardsOrder:
${cardsOrder}
---

`;
}
const BRANCHES_DIR = "branches";
const BRANCH_BOARD_DIR = "branch";
const BRANCH_SETTINGS_FILENAME = "_global_settings.md";

async function ensureDefaultBranchInitialized(options: {
  vaultRootPath: string;
  defaultBranch: string;
}) {
  const branchDirName = mapBranchToDirName(options.defaultBranch);

  // ✅ layout attendu par le reste du code
  const boardRoot = path.join(
    options.vaultRootPath,
    BRANCHES_DIR,
    branchDirName,
    BRANCH_BOARD_DIR
  );

  await fs.mkdir(boardRoot, { recursive: true });

  // settings du board
  const branchSettingsPath = path.join(boardRoot, BRANCH_SETTINGS_FILENAME);
  try {
    await fs.access(branchSettingsPath);
  } catch {
    await fs.writeFile(
      branchSettingsPath,
      buildMinimalBranchSettingsContent(),
      "utf-8"
    );
  }

  // colonnes core
  for (const column of DEFAULT_COLUMNS) {
    await fs.mkdir(path.join(boardRoot, column), { recursive: true });
  }
}

async function ensureWorkspaceLayoutIsValid(vaultRootPath: string) {
  const branchesPath = path.join(vaultRootPath, BRANCHES_DIR);
  try {
    const stat = await fs.stat(branchesPath);
    if (!stat.isDirectory()) {
      throw new Error("branches path is not a directory");
    }
  } catch {
    console.warn(
      "[workspaces] Vault exists but missing /branches. Workspace may be incomplete:",
      vaultRootPath
    );
  }
}
