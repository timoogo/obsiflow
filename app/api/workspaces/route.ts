import { promises as fs } from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { normalizeWorkspaceEntry } from "@/lib/workspaces/normalizer";
import {
  invalidateWorkspacesCache,
  listWorkspaceConfigs,
} from "@/lib/workspaces/registry";
import type {
  WorkspaceConfig,
  WorkspaceConfigLegacy,
} from "@/lib/workspaces/types";

const WORKSPACES_FILE_PATH = path.join(process.cwd(), "workspaces.json");

type CreateWorkspacePayload = {
  id?: unknown;
  label?: unknown;
  description?: unknown;
  vault?: { settingsPath?: unknown };
  repo?: { rootPath?: unknown };
  settingsPath?: unknown;
  repoPath?: unknown;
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
  workspace: WorkspaceConfig
): WorkspaceConfigLegacy {
  return {
    id: workspace.id,
    label: workspace.label,
    description: workspace.description,
    projectId: workspace.projectId,
    vault: {
      settingsPath: workspace.vault.settingsPath,
    },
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
  const repoRootPath =
    extractString(payload.repo?.rootPath) || extractString(payload.repoPath);

  if (!id) {
    return NextResponse.json(
      { error: "Le champ id est obligatoire." },
      { status: 400 }
    );
  }

  if (!vaultSettingsPath) {
    return NextResponse.json(
      { error: "Le champ vault.settingsPath est obligatoire." },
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
    vault: { settingsPath: vaultSettingsPath },
    repo: { rootPath: repoRootPath },
  };

  let normalized: WorkspaceConfig;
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

    return NextResponse.json(serializeWorkspaceConfig(normalized), {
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
