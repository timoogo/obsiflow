import { promises as fs } from "fs";
import path from "path";
import { NextResponse } from "next/server";

const WORKSPACES_FILE_PATH = path.join(process.cwd(), "workspaces.json");

async function readWorkspaces(): Promise<unknown[]> {
  try {
    const raw = await fs.readFile(WORKSPACES_FILE_PATH, "utf-8");
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      throw new Error("Le fichier workspaces.json doit contenir un tableau.");
    }
    return parsed;
  } catch (error) {
    const nodeError = error as NodeJS.ErrnoException;
    if (nodeError?.code === "ENOENT") {
      return [];
    }
    throw error;
  }
}

async function writeWorkspaces(workspaces: unknown[]): Promise<void> {
  const serialized = `${JSON.stringify(workspaces, null, 2)}\n`;
  await fs.writeFile(WORKSPACES_FILE_PATH, serialized, "utf-8");
}

function extractString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export async function POST(request: Request) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Corps de requête invalide." },
      { status: 400 },
    );
  }

  if (!payload || typeof payload !== "object") {
    return NextResponse.json(
      { error: "Corps de requête invalide." },
      { status: 400 },
    );
  }

  const id = extractString((payload as { id?: unknown }).id);
  const settingsPath = extractString(
    (payload as { settingsPath?: unknown }).settingsPath,
  );
  const label = extractString((payload as { label?: unknown }).label);

  if (!id) {
    return NextResponse.json(
      { error: "Le champ id est obligatoire." },
      { status: 400 },
    );
  }

  if (!settingsPath) {
    return NextResponse.json(
      { error: "Le champ settingsPath est obligatoire." },
      { status: 400 },
    );
  }

  const newWorkspace: { id: string; settingsPath: string; label?: string } = {
    id,
    settingsPath,
  };
  if (label) {
    newWorkspace.label = label;
  }

  try {
    const workspaces = await readWorkspaces();

    const duplicate = workspaces.some((entry) => {
      if (!entry || typeof entry !== "object") {
        return false;
      }
      const existingId = (entry as { id?: unknown }).id;
      return typeof existingId === "string" && existingId === id;
    });

    if (duplicate) {
      return NextResponse.json(
        { error: "Un workspace avec cet id existe déjà" },
        { status: 409 },
      );
    }

    workspaces.push(newWorkspace);
    await writeWorkspaces(workspaces);

    return NextResponse.json(newWorkspace, { status: 201 });
  } catch (error) {
    console.error("[workspaces] Échec de la création du workspace", error);
    return NextResponse.json(
      { error: "Erreur interne serveur" },
      { status: 500 },
    );
  }
}

export async function GET() {
  return NextResponse.json(
    { error: "Méthode non implémentée." },
    { status: 501 },
  );
}
