import { NextResponse } from "next/server";

import { listResources } from "@/lib/server/resources/resource-mentions";
import {
  isWhitelistedType,
  type ResourceType,
} from "@/lib/resources/resources.registry";
import { resolveWorkspaceFromQueryKey } from "@/lib/server/board";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const rawType = url.searchParams.get("type")?.trim().toLowerCase() ?? "";
    const query = url.searchParams.get("q")?.trim() ?? undefined;
    const projectKey = url.searchParams.get("projectId")?.trim();

    if (!rawType || !isWhitelistedType(rawType)) {
      return NextResponse.json(
        { error: "Type resource invalide." },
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

    const resources = await listResources(
      rawType as ResourceType,
      query,
      projectId
    );

    return NextResponse.json({ ok: true, resources });
  } catch (error) {
    console.error("[obsiflow/resources/list]", error);
    const message =
      error instanceof Error
        ? error.message
        : "Impossible de lister les resources.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
