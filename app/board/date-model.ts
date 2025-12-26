import type { DateType } from "./DateDialog";

export type CardDateEntry = {
  date: string;
  time?: string;
  label?: string;
};

export type CardDateRangeEntry = {
  from: string;
  to: string;
  label?: string;
};

export type CardDates = {
  due?: CardDateEntry;
  milestones: CardDateEntry[];
  scheduled: CardDateEntry[];
  ranges: CardDateRangeEntry[];
};

export type DateAnnotation = {
  type: DateType;
  date?: string;
  time?: string;
  from?: string;
  to?: string;
  label?: string;
  createdAt?: string;
  updatedAt?: string;
};

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

function normalizeDateEntry(raw: unknown): CardDateEntry | null {
  if (!raw || typeof raw !== "object") return null;
  const candidate = raw as { date?: unknown; time?: unknown; label?: unknown };
  if (typeof candidate.date !== "string" || !ISO_DATE_REGEX.test(candidate.date)) {
    return null;
  }
  const entry: CardDateEntry = { date: candidate.date };
  if (typeof candidate.time === "string" && TIME_REGEX.test(candidate.time)) {
    entry.time = candidate.time;
  }
  if (typeof candidate.label === "string" && candidate.label.trim()) {
    entry.label = candidate.label.trim();
  }
  return entry;
}

function normalizeRangeEntry(raw: unknown): CardDateRangeEntry | null {
  if (!raw || typeof raw !== "object") return null;
  const candidate = raw as { from?: unknown; to?: unknown; label?: unknown };
  if (typeof candidate.from !== "string" || !ISO_DATE_REGEX.test(candidate.from)) {
    return null;
  }
  if (typeof candidate.to !== "string" || !ISO_DATE_REGEX.test(candidate.to)) {
    return null;
  }
  const entry: CardDateRangeEntry = { from: candidate.from, to: candidate.to };
  if (typeof candidate.label === "string" && candidate.label.trim()) {
    entry.label = candidate.label.trim();
  }
  return entry;
}

export function normalizeCardDates(raw: unknown): CardDates {
  const fallback: CardDates = {
    milestones: [],
    scheduled: [],
    ranges: [],
  };
  if (!raw || typeof raw !== "object") return fallback;
  const candidate = raw as {
    due?: unknown;
    milestones?: unknown;
    scheduled?: unknown;
    ranges?: unknown;
  };

  const dueEntry = normalizeDateEntry(candidate.due ?? null) ?? undefined;
  const milestones = Array.isArray(candidate.milestones)
    ? candidate.milestones.map(normalizeDateEntry).filter(Boolean)
    : [];
  const scheduled = Array.isArray(candidate.scheduled)
    ? candidate.scheduled.map(normalizeDateEntry).filter(Boolean)
    : [];
  const ranges = Array.isArray(candidate.ranges)
    ? candidate.ranges.map(normalizeRangeEntry).filter(Boolean)
    : [];

  return {
    due: dueEntry,
    milestones: milestones as CardDateEntry[],
    scheduled: scheduled as CardDateEntry[],
    ranges: ranges as CardDateRangeEntry[],
  };
}

export function normalizeAnnotationsDates(raw: unknown): Record<string, DateAnnotation> {
  if (!raw || typeof raw !== "object") return {};
  const record = raw as Record<string, unknown>;
  const normalized: Record<string, DateAnnotation> = {};

  Object.entries(record).forEach(([key, value]) => {
    if (!value || typeof value !== "object") return;
    const candidate = value as DateAnnotation;
    if (
      candidate.type !== "due" &&
      candidate.type !== "milestone" &&
      candidate.type !== "scheduled" &&
      candidate.type !== "range"
    ) {
      return;
    }
    const entry: DateAnnotation = { type: candidate.type };
    if (candidate.type === "range") {
      if (typeof candidate.from === "string" && ISO_DATE_REGEX.test(candidate.from)) {
        entry.from = candidate.from;
      }
      if (typeof candidate.to === "string" && ISO_DATE_REGEX.test(candidate.to)) {
        entry.to = candidate.to;
      }
    } else {
      if (typeof candidate.date === "string" && ISO_DATE_REGEX.test(candidate.date)) {
        entry.date = candidate.date;
      }
      if (typeof candidate.time === "string" && TIME_REGEX.test(candidate.time)) {
        entry.time = candidate.time;
      }
    }
    if (typeof candidate.label === "string" && candidate.label.trim()) {
      entry.label = candidate.label.trim();
    }
    if (typeof candidate.createdAt === "string") {
      entry.createdAt = candidate.createdAt;
    }
    if (typeof candidate.updatedAt === "string") {
      entry.updatedAt = candidate.updatedAt;
    }
    normalized[key] = entry;
  });

  return normalized;
}

export function formatIsoDate(value?: string): string {
  if (!value || !ISO_DATE_REGEX.test(value)) return value ?? "";
  const [year, month, day] = value.split("-");
  return [day, month, year].join("/");
}

export function buildCardDatesPayload(dates: CardDates) {
  const payload: Record<string, unknown> = {};
  if (dates.due) {
    payload.due = {
      date: dates.due.date,
      ...(dates.due.time ? { time: dates.due.time } : {}),
      ...(dates.due.label ? { label: dates.due.label } : {}),
    };
  }
  if (dates.milestones.length > 0) {
    payload.milestones = dates.milestones.map((entry) => ({
      date: entry.date,
      ...(entry.time ? { time: entry.time } : {}),
      ...(entry.label ? { label: entry.label } : {}),
    }));
  }
  if (dates.scheduled.length > 0) {
    payload.scheduled = dates.scheduled.map((entry) => ({
      date: entry.date,
      ...(entry.time ? { time: entry.time } : {}),
      ...(entry.label ? { label: entry.label } : {}),
    }));
  }
  if (dates.ranges.length > 0) {
    payload.ranges = dates.ranges.map((entry) => ({
      from: entry.from,
      to: entry.to,
      ...(entry.label ? { label: entry.label } : {}),
    }));
  }
  return payload;
}

export function getYamlDates(yaml: Record<string, unknown>): CardDates {
  return normalizeCardDates((yaml as { dates?: unknown }).dates);
}

export function setYamlDates(
  yaml: Record<string, unknown>,
  nextDates: CardDates
): Record<string, unknown> {
  const payload = buildCardDatesPayload(nextDates);
  const next = { ...yaml } as Record<string, unknown>;
  if (Object.keys(payload).length === 0) {
    delete (next as { dates?: unknown }).dates;
  } else {
    next.dates = payload;
  }
  return next;
}

export function getYamlDateAnnotations(yaml: Record<string, unknown>): Record<string, DateAnnotation> {
  const annotations = (yaml as { annotations?: unknown }).annotations;
  if (!annotations || typeof annotations !== "object") return {};
  const dates = (annotations as { dates?: unknown }).dates;
  return normalizeAnnotationsDates(dates);
}

export function setYamlDateAnnotations(
  yaml: Record<string, unknown>,
  nextDates: Record<string, DateAnnotation>
): Record<string, unknown> {
  const next = { ...yaml } as Record<string, unknown>;
  if (Object.keys(nextDates).length === 0) {
    if (next.annotations && typeof next.annotations === "object") {
      const annotations = { ...(next.annotations as Record<string, unknown>) };
      delete annotations.dates;
      if (Object.keys(annotations).length === 0) {
        delete (next as { annotations?: unknown }).annotations;
      } else {
        next.annotations = annotations;
      }
    }
    return next;
  }

  const annotations =
    next.annotations && typeof next.annotations === "object"
      ? { ...(next.annotations as Record<string, unknown>) }
      : {};

  annotations.dates = nextDates;
  next.annotations = annotations;
  return next;
}
