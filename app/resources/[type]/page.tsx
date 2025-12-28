import { notFound } from "next/navigation";

import ResourceList from "../ResourceList";
import {
  getResourceRegistryEntryByPath,
} from "@/lib/resources/resources.registry";
import { listResourcesForEntry } from "@/lib/server/resources/resource-filesystem";
import { resolveWorkspaceFromQueryKey } from "@/lib/server/board";

type RawSearchParams = {
  projectId?: string;
};

type ResourceTypePageProps = {
  params: Promise<{ type: string }> | { type: string };
  searchParams: Promise<RawSearchParams> | RawSearchParams;
};

export default async function ResourceTypePage({
  params,
  searchParams,
}: ResourceTypePageProps) {
  const resolvedParams = params instanceof Promise ? await params : params;
  const resolvedSearchParams =
    searchParams instanceof Promise ? await searchParams : searchParams;
  const { type } = resolvedParams;
  const entry = getResourceRegistryEntryByPath(type);
  if (!entry) {
    notFound();
  }

  let workspace;
  try {
    workspace = resolveWorkspaceFromQueryKey(resolvedSearchParams?.projectId);
  } catch (error) {
    console.warn("[resources] invalid projectId, fallback to default", {
      requested: resolvedSearchParams?.projectId ?? null,
      error,
    });
    workspace = resolveWorkspaceFromQueryKey(undefined);
  }

  const projectId = workspace.id ?? workspace.projectId ?? workspace.label;
  if (!projectId) {
    throw new Error("Workspace is missing a usable project identifier.");
  }

  const resources = await listResourcesForEntry(projectId, entry);

  return (
    <section className="space-y-4">
      <div className="space-y-1">
        <p className="text-sm text-muted-foreground">{entry.label}</p>
        <h2 className="text-2xl font-semibold tracking-tight">
          {entry.label}
        </h2>
        <p className="text-xs text-muted-foreground">
          {resources.length} resource{resources.length > 1 ? "s" : ""}
        </p>
      </div>
      <ResourceList
        resources={resources}
        entry={entry}
        projectId={projectId}
      />
    </section>
  );
}
