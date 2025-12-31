import { NextResponse } from "next/server";

import {
  getResourceById,
} from "@/lib/server/resources/resource-mentions";
import {
  isWhitelistedType,
  type ResourceType,
} from "@/lib/resources/resources.registry";
import { resolveWorkspaceFromQueryKey } from "@/lib/server/board";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const rawType = url.searchParams.get("type")?.trim().toLowerCase() ?? "";
    const id = url.searchParams.get("id")?.trim() ?? "";
    const projectKey = url.searchParams.get("projectId")?.trim();

    if (!rawType || !isWhitelistedType(rawType) || !id) {
      return NextResponse.json(
        { error: "Type ou id resource invalide." },
        { status: 400 }
      );
    }

    let workspace;
    try {
      workspace = resolveWorkspaceFromQueryKey(projectKey);
    } catch (error) {
      console.warn("[resources] invalid projectId, fallback to default", {
        requested: projectKey ?? null,
        error,
      });
      workspace = resolveWorkspaceFromQueryKey(undefined);
    }

    const projectId = workspace.id ?? workspace.projectId ?? workspace.label;
    if (!projectId) {
      throw new Error("Workspace is missing a usable project identifier.");
    }

    const resource = await getResourceById(
      rawType as ResourceType,
      id,
      projectId
    );

    if (!resource) {
      return NextResponse.json({ error: "Resource introuvable." }, { status: 404 });
    }

    return NextResponse.json({ ok: true, resource });
  } catch (error) {
    console.error("[obsiflow/resources/get]", error);
    const message =
      error instanceof Error
        ? error.message
        : "Impossible de recuperer la resource.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
