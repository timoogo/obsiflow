export type BoardMode = "branch" | "isolated";

export type BoardDescriptor = {
  projectId: string;
  branchName: string;
  mode: BoardMode;
  slug?: string;
};

type DescriptorPrimitiveInput = {
  projectId?: string | null;
  branch?: string | null;
  mode?: string | null;
  slug?: string | null;
};

function normalizeDescriptor(
  input: DescriptorPrimitiveInput
): BoardDescriptor {
  const projectId = input.projectId?.trim() ?? "";
  const branchName = input.branch?.trim() ?? "";

  const modeParam = input.mode?.trim();
  const mode: BoardMode =
    modeParam === "isolated" || modeParam === "branch"
      ? modeParam
      : "branch";

  const slugValue = input.slug?.trim() || undefined;

  if (!projectId || !branchName) {
    throw new Error("Missing projectId or branch");
  }

  if (mode === "isolated" && !slugValue) {
    throw new Error("Missing slug for isolated board");
  }

  return {
    projectId,
    branchName,
    mode,
    slug: mode === "isolated" ? slugValue : undefined,
  };
}

export function descriptorFromQuery(
  params: URLSearchParams
): BoardDescriptor {
  return normalizeDescriptor({
    projectId: params.get("projectId"),
    branch: params.get("branch"),
    mode: params.get("mode"),
    slug: params.get("slug"),
  });
}

export function descriptorFromPayload(
  payload: DescriptorPrimitiveInput
): BoardDescriptor {
  return normalizeDescriptor(payload);
}

export function descriptorToQuery(
  descriptor: BoardDescriptor
): URLSearchParams {
  const params = new URLSearchParams();
  params.set("projectId", descriptor.projectId);
  params.set("branch", descriptor.branchName);
  if (descriptor.mode !== "branch") {
    params.set("mode", descriptor.mode);
  }
  if (descriptor.slug) {
    params.set("slug", descriptor.slug);
  }
  return params;
}

export function descriptorToIdentifier(descriptor: BoardDescriptor): string {
  const slugPart =
    descriptor.mode === "isolated" && descriptor.slug
      ? descriptor.slug
      : "branch";
  return `${descriptor.branchName}::${slugPart}`;
}

export function descriptorFromIdentifier(
  projectId: string,
  identifier: string
): BoardDescriptor {
  const [branchPart, slugPart] = identifier.split("::");
  if (!branchPart) {
    throw new Error("Invalid board identifier");
  }
  const normalizedSlug = slugPart?.trim() ?? "";
  const mode: BoardMode =
    normalizedSlug && normalizedSlug !== "branch" ? "isolated" : "branch";
  return {
    projectId,
    branchName: branchPart,
    mode,
    slug: mode === "isolated" ? normalizedSlug : undefined,
  };
}
