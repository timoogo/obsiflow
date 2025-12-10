import type { ChecklistItem, Module } from "@/app/board/card-modules.logic";

const PREVIEW_MAX_LENGTH = 80;

type ChecklistStats = {
  total: number;
  checked: number;
};

type PreviewCandidate =
  | { type: "textarea"; text: string }
  | { type: "checklist"; stats: ChecklistStats };

export function getCardPreviewFromModules(modules: Module[] | null | undefined): string {
  if (!modules || modules.length === 0) {
    return "";
  }

  const candidate = extractPreviewCandidate(modules);
  if (!candidate) {
    return "";
  }

  if (candidate.type === "checklist") {
    const { total, checked } = candidate.stats;
    return [
      "Checklist",
      `${total} ${pluralize(total, "élément", "éléments")}`,
      `${checked} ${pluralize(checked, "coché", "cochés")}`,
    ].join(" · ");
  }

  const content = truncate(candidate.text, PREVIEW_MAX_LENGTH);
  return content ? `Note · ${content}` : "";
}

function extractPreviewCandidate(modules: Module[]): PreviewCandidate | null {
  for (const module of modules) {
    const candidate = buildCandidateForModule(module);
    if (candidate) {
      return candidate;
    }
  }
  return null;
}

function buildCandidateForModule(module: Module): PreviewCandidate | null {
  if (module.kind === "textarea") {
    const firstLine = extractFirstMeaningfulLine(module.config.content);
    if (firstLine) {
      return { type: "textarea", text: firstLine };
    }
  } else if (module.kind === "checklist") {
    const stats = computeChecklistStats(module.config.items);
    if (stats.total > 0) {
      return { type: "checklist", stats };
    }
  }

  if (module.children?.length) {
    return extractPreviewCandidate(module.children);
  }

  return null;
}

function extractFirstMeaningfulLine(content: string): string {
  if (!content) {
    return "";
  }
  const lines = content.split(/\r?\n/);
  for (const line of lines) {
    const cleaned = cleanMarkdownLine(line);
    if (cleaned.length > 0) {
      return cleaned;
    }
  }
  return "";
}

function cleanMarkdownLine(line: string): string {
  if (!line) {
    return "";
  }
  let cleaned = line.trim();
  cleaned = cleaned.replace(/^>{1,}\s*/, "");
  cleaned = cleaned.replace(/^#{1,6}\s+/, "");
  cleaned = cleaned.replace(/^\s*[-*+]\s+\[(?: |x|X)\]\s+/, "");
  cleaned = cleaned.replace(/^\s*[-*+]\s+/, "");
  cleaned = cleaned.replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1");
  cleaned = cleaned.replace(/[`*_~]/g, "");
  cleaned = cleaned.replace(/\s+/g, " ");
  return cleaned.trim();
}

function truncate(value: string, maxLength: number): string {
  if (value.length <= maxLength) {
    return value;
  }
  return `${value.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…`;
}

function computeChecklistStats(items: ChecklistItem[] | undefined): ChecklistStats {
  if (!items || items.length === 0) {
    return { total: 0, checked: 0 };
  }

  let total = 0;
  let checked = 0;
  const stack = [...items];

  while (stack.length > 0) {
    const current = stack.pop();
    if (!current) continue;
    total += 1;
    if (current.checked) {
      checked += 1;
    }
    if (current.children?.length) {
      stack.push(...current.children);
    }
  }

  return { total, checked };
}

function pluralize(count: number, singular: string, plural: string): string {
  return count === 1 ? singular : plural;
}
