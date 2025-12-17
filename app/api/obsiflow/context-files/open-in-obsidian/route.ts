import { NextResponse } from "next/server";
import { spawn } from "child_process";
import path from "path";
import { ensureContextFile } from "@/lib/context-files/storage";
import { listWorkspaceConfigs } from "@/lib/workspaces/registry";

function getWorkspaceForProject(projectId: string) {
  const normalized = projectId.trim();
  const workspace = listWorkspaceConfigs().find(
    (entry) =>
      entry.id === normalized ||
      entry.label === normalized ||
      entry.projectId === normalized
  );
  if (!workspace) {
    throw new Error(`Workspace introuvable pour projectId="${projectId}"`);
  }
  return workspace;
}

function encodeObsidianFilePath(relativePath: string) {
  return relativePath
    .replace(/^\/+/, "")
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

function buildObsidianOpenUrl(vaultName: string, relativePath: string) {
  const encodedVault = encodeURIComponent(vaultName);
  const encodedFile = encodeObsidianFilePath(relativePath);
  return `obsidian://open?vault=${encodedVault}&file=${encodedFile}`;
}

function openObsidianUri(uri: string) {
  const child = spawn("xdg-open", [uri], {
    detached: true,
    stdio: "ignore",
  });
  child.unref();
}

export async function POST(request: Request) {
  try {
    const body: {
      projectId?: string;
      cardId?: string;
      contextFileId?: string;
    } = await request.json().catch(() => ({}));
    const projectId = typeof body.projectId === "string" ? body.projectId.trim() : "";
    const cardId = typeof body.cardId === "string" ? body.cardId.trim() : "";
    const contextFileId =
      typeof body.contextFileId === "string" ? body.contextFileId.trim() : "";

    if (!projectId || !cardId || !contextFileId) {
      return NextResponse.json(
        {
          error:
            "projectId, cardId et contextFileId sont requis.",
        },
        { status: 400 }
      );
    }

    const { projectRoot, filePath } = await ensureContextFile(
      projectId,
      cardId,
      contextFileId
    );

    const relativePath = path
      .relative(projectRoot, filePath)
      .replace(/\\/g, "/");

    const workspace = getWorkspaceForProject(projectId);
    const vaultName = workspace.label || workspace.id;
    const uri = buildObsidianOpenUrl(vaultName, relativePath);
    openObsidianUri(uri);

    return NextResponse.json({ ok: true, relativePath });
  } catch (error) {
    console.error("[obsiflow/context-files/open-in-obsidian]", error);
    const message =
      error instanceof Error
        ? error.message
        : "Impossible d'ouvrir le ContextFile dans Obsidian.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
