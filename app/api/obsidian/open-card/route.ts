
import { NextResponse } from "next/server";
import path from "path";
import { spawn } from "child_process";

const workspaces = require("@/workspaces.json");
function getWorkspaceForProject(projectId: string) {
    const ws =
      workspaces.find((w: any) => w.id === projectId) ??
      workspaces.find((w: any) => w.label === projectId);
  
    if (!ws) {
      throw new Error(`Workspace introuvable pour projectId="${projectId}"`);
    }
    return ws;
  }
  
  function buildObsidianOpenUrl(vaultName: string, relativePath: string) {
    // Obsidian attend un chemin relatif au vault, sans slash initial
    const cleanPath = relativePath.replace(/^\/+/, "");
  
    const encodedVault = encodeURIComponent(vaultName);
    const encodedFile = encodeURIComponent(cleanPath);
  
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