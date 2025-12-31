import { NextResponse } from "next/server";

import { createResource } from "@/lib/server/resources/resource-mentions";
import {
  isWhitelistedType,
  type ResourceType,
} from "@/lib/resources/resources.registry";
import { resolveWorkspaceFromQueryKey } from "@/lib/server/board";

type CreateResourceBody = {
  type?: string;
  title?: string;
  projectId?: string;
  metadata?: Record<string, string | number | boolean | null>;
};

export async function POST(request: Request) {
  try {
    const payload = (await request.json().catch(() => null)) as
      | CreateResourceBody
      | null;

    const rawType = payload?.type?.trim().toLowerCase() ?? "";
    const title =
      typeof payload?.title === "string" ? payload?.title : undefined;
    const projectKey =
      typeof payload?.projectId === "string"
        ? payload?.projectId.trim()
        : undefined;
    const metadata =
      payload?.metadata && typeof payload.metadata === "object"
        ? payload.metadata
        : undefined;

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

    const resource = await createResource(
      rawType as ResourceType,
      title,
      projectId,
      metadata
    );

    return NextResponse.json({ ok: true, resource });
  } catch (error) {
    console.error("[obsiflow/resources/create]", error);
    const message =
      error instanceof Error
        ? error.message
        : "Impossible de creer la resource.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
