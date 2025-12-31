export type ResourceTypeKey = "date" | "user" | "decision";
export type ResourceTypePath = "dates" | "users" | "decisions";
export type ResourceType = ResourceTypeKey;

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
  typeSingular: ResourceTypeKey;
  typePluralPath: ResourceTypePath;
  label: string;
  createLabel: string;
  defaultTitle: string;
  folderRelative: string;
  vaultFolder: string;
  summaryFields: string[];
  buildSummary: (resource: ListedResource) => string;
};

function readString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function formatIsoDate(value: string | null): string | null {
  if (!value) return null;

  // YYYY-MM-DD
  const ymd = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (ymd) {
    const [, y, m, d] = ymd;
    return `${d}-${m}-${y}`;
  }

  // ISO datetime: YYYY-MM-DDTHH:mm:ss(.sss)Z
  const iso = value.match(/^(\d{4})-(\d{2})-(\d{2})T/);
  if (iso) {
    const [, y, m, d] = iso;
    return `${d}-${m}-${y}`;
  }

  return value;
}


function formatTimeLabel(value: string | null): string | null {
  if (!value) return null;

  // HH:mm:ss
  if (/^\d{2}:\d{2}:\d{2}$/.test(value)) return value;

  // HH:mm -> HH:mm:00
  if (/^\d{2}:\d{2}$/.test(value)) return `${value}:00`;

  // ISO datetime -> HH:mm:ss
  const iso = value.match(/T(\d{2}):(\d{2}):(\d{2})/);
  if (iso) {
    const [, hh, mm, ss] = iso;
    return `${hh}:${mm}:${ss}`;
  }

  return value;
}


function buildDateSummary(resource: ListedResource): string {
  const frontmatter = resource.frontmatter as Record<string, unknown>;
  const label = readString(frontmatter.label);
  const dateType = readString(frontmatter.dateType);
  const date = readString(frontmatter.date);
  const from = readString(frontmatter.from);
  const to = readString(frontmatter.to);
  const time = readString(frontmatter.time);

  let base: string | null = null;

  if (dateType === "range" || (from && to)) {
    if (from && to) {
      base = `${formatIsoDate(from)} → ${formatIsoDate(to)}`;
    }
  } else if (date) {
    base = formatIsoDate(date);
  }

  // si `time` absent mais `date` est un ISO complet, on extrait l'heure depuis `date`
  const computedTime = time ? time : (date && date.includes("T") ? date : null);
  const timeLabel = formatTimeLabel(computedTime);

  // format demandé:
  // - DD-MM-YYYY
  // - DD-MM-YYYY |HH:MM:SS
  const when =
    base && timeLabel ? `${base} |${timeLabel}` : base;

  const parts = [when, label].filter(Boolean) as string[];
  return parts.join(" - ");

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
    typeSingular: "date",
    typePluralPath: "dates",
    label: "Dates",
    createLabel: "Creer une date",
    defaultTitle: "Nouvelle date",
    folderRelative: "resources/dates",
    vaultFolder: "resources/dates",
    summaryFields: ["label", "at", "kind"],
    buildSummary: buildDateSummary,
  },
  {
    typeKey: "user",
    typePath: "users",
    typeSingular: "user",
    typePluralPath: "users",
    label: "Users",
    createLabel: "Creer un user",
    defaultTitle: "Nouveau user",
    folderRelative: "resources/users",
    vaultFolder: "resources/users",
    summaryFields: ["name"],
    buildSummary: buildUserSummary,
  },
  {
    typeKey: "decision",
    typePath: "decisions",
    typeSingular: "decision",
    typePluralPath: "decisions",
    label: "Decisions",
    createLabel: "Creer une decision",
    defaultTitle: "Nouvelle decision",
    folderRelative: "resources/decisions",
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

export function isWhitelistedType(type: string): type is ResourceType {
  return RESOURCE_REGISTRY.some((entry) => entry.typeKey === type);
}

export function resolveTypeFromMention(input: string): ResourceType | null {
  const normalized = input.trim().toLowerCase();
  if (!normalized) return null;
  const entry = RESOURCE_REGISTRY.find(
    (candidate) =>
      candidate.typeSingular === normalized ||
      candidate.typePluralPath === normalized
  );
  return entry?.typeSingular ?? null;
}
