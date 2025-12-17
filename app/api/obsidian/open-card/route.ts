import { NextResponse } from "next/server";
import { spawn } from "child_process";
import { listWorkspaceConfigs } from "@/lib/workspaces/registry";

function getWorkspaceForProject(projectId: string) {
  const normalized = projectId.trim();
  const ws = listWorkspaceConfigs().find(
    (workspace) =>
      workspace.id === normalized ||
      workspace.label === normalized ||
      workspace.projectId === normalized
  );

  if (!ws) {
    throw new Error(`Workspace introuvable pour projectId="${projectId}"`);
  }
  return ws;
}


function encodeObsidianFilePath(p: string) {
  return p
    .replace(/^\/+/, "")
    .split("/")
    .map((seg) => encodeURIComponent(seg))
    .join("/");
}


function buildObsidianOpenUrl(vaultName: string, relativePath: string) {
  const encodedVault = encodeURIComponent(vaultName);
  const encodedFile = encodeObsidianFilePath(relativePath);
  console.log("[obsidian] buildObsidianOpenUrl", { vaultName, relativePath, encodedVault, encodedFile });
  return `obsidian://open?vault=${encodedVault}&file=${encodedFile}`;
}


function openObsidianUri(uri: string) {
  // Sur Linux, on passe par xdg-open pour le protocole obsidian://
  const child = spawn("xdg-open", [uri], {
    detached: true,
    stdio: "ignore",
  });
  child.unref();
}

export async function POST(req: Request) {
  try {
    const { projectId, relativePath } = (await req.json()) as {
      projectId?: string;
      relativePath?: string;
    };

    if (!projectId || !relativePath) {
      return NextResponse.json(
        { ok: false, error: "projectId ou relativePath manquant" },
        { status: 400 }
      );
    }

    const workspace = getWorkspaceForProject(projectId);
    const vaultName = workspace.label || workspace.id;

    const uri = buildObsidianOpenUrl(vaultName, relativePath);
    console.log("[obsidian] buildObsidianOpenUrl", { vaultName, relativePath, uri });

    console.log("[obsidian] open-card", {
      projectId,
      vaultName,
      relativePath,
      uri,
    });

    openObsidianUri(uri);

    return NextResponse.json({ ok: true });
  } catch (error: any) {
    console.error("[obsidian] open-card failed", error);
    return NextResponse.json(
      { ok: false, error: error?.message ?? "Erreur inconnue" },
      { status: 500 }
    );
  }
}
