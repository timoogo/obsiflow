export type ResourceTypeKey = "date" | "user" | "decision";
export type ResourceTypePath = "dates" | "users" | "decisions";

export type ResourceFrontmatter = Record<string, unknown>;

export type ListedResource = {
  id: string;
  title: string;
  frontmatter: ResourceFrontmatter;
  relativePath: string;
};

export type ResourceRegistryEntry = {
  typeKey: ResourceTypeKey;
  typePath: ResourceTypePath;
  label: string;
  vaultFolder: string;
  summaryFields: string[];
  buildSummary: (resource: ListedResource) => string;
};

function readString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function buildDateSummary(resource: ListedResource): string {
  const frontmatter = resource.frontmatter as Record<string, unknown>;
  const label = readString(frontmatter.label);
  const at = readString(frontmatter.at ?? frontmatter.date);
  const kind = readString(frontmatter.kind);
  const parts = [label, at, kind].filter(Boolean) as string[];
  return parts.join(" · ");
}

function buildUserSummary(resource: ListedResource): string {
  const frontmatter = resource.frontmatter as Record<string, unknown>;
  const name = readString(frontmatter.name ?? frontmatter.label);
  return name ?? "";
}

function buildDecisionSummary(resource: ListedResource): string {
  const frontmatter = resource.frontmatter as Record<string, unknown>;
  const title = readString(frontmatter.title ?? frontmatter.name);
  const status = readString(frontmatter.status);
  const parts = [title, status].filter(Boolean) as string[];
  return parts.join(" · ");
}

const RESOURCE_REGISTRY: ResourceRegistryEntry[] = [
  {
    typeKey: "date",
    typePath: "dates",
    label: "Dates",
    vaultFolder: "resources/dates",
    summaryFields: ["label", "at", "kind"],
    buildSummary: buildDateSummary,
  },
  {
    typeKey: "user",
    typePath: "users",
    label: "Users",
    vaultFolder: "resources/users",
    summaryFields: ["name"],
    buildSummary: buildUserSummary,
  },
  {
    typeKey: "decision",
    typePath: "decisions",
    label: "Decisions",
    vaultFolder: "resources/decisions",
    summaryFields: ["title", "status"],
    buildSummary: buildDecisionSummary,
  },
];

export function listResourceRegistryEntries(): ResourceRegistryEntry[] {
  return RESOURCE_REGISTRY;
}

export function getResourceRegistryEntryByPath(
  typePath: string
): ResourceRegistryEntry | null {
  return (
    RESOURCE_REGISTRY.find((entry) => entry.typePath === typePath) ?? null
  );
}

export function getResourceRegistryEntryByKey(
  typeKey: string
): ResourceRegistryEntry | null {
  return RESOURCE_REGISTRY.find((entry) => entry.typeKey === typeKey) ?? null;
}
