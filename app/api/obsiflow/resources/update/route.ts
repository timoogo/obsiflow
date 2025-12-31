import { NextResponse } from "next/server";

import {
  updateResource,
} from "@/lib/server/resources/resource-mentions";
import {
  isWhitelistedType,
  type ResourceType,
} from "@/lib/resources/resources.registry";
import { resolveWorkspaceFromQueryKey } from "@/lib/server/board";

type UpdateResourceBody = {
  type?: string;
  id?: string;
  title?: string;
  projectId?: string;
  metadata?: Record<string, string | number | boolean | null>;
};

export async function POST(request: Request) {
  try {
    const payload = (await request.json().catch(() => null)) as
      | UpdateResourceBody
      | null;

    const rawType = payload?.type?.trim().toLowerCase() ?? "";
    const id = payload?.id?.trim() ?? "";
    const title = payload?.title?.trim() ?? "";
    const projectKey =
      typeof payload?.projectId === "string"
        ? payload?.projectId.trim()
        : undefined;
    const metadata =
      payload?.metadata && typeof payload.metadata === "object"
        ? payload.metadata
        : undefined;

    if (!rawType || !isWhitelistedType(rawType) || !id || !title) {
      return NextResponse.json(
        { error: "Type, id ou titre resource invalide." },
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

    const resource = await updateResource(
      rawType as ResourceType,
      id,
      title,
      projectId,
      metadata
    );

    return NextResponse.json({ ok: true, resource });
  } catch (error) {
    console.error("[obsiflow/resources/update]", error);
    const message =
      error instanceof Error
        ? error.message
        : "Impossible de mettre a jour la resource.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
