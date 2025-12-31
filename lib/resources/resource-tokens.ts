import type { ResourceType } from "./resources.registry";
import { isWhitelistedType } from "./resources.registry";

export type ResourceToken = {
  raw: string;
  id: string;
  type: ResourceType;
  tags: string[];
  start: number;
  end: number;
};

export type ResourceTokenSegment =
  | { kind: "text"; value: string }
  | { kind: "resource"; token: ResourceToken; index: number };

const TOKEN_REGEX = /@\[\[([A-Za-z0-9_]+)\]\](?:#[A-Za-z0-9_-]+)*/g;
const TAG_REGEX = /#[A-Za-z0-9_-]+/g;

function buildToken(
  raw: string,
  id: string,
  start: number
): ResourceToken | null {
  const type = id.split("_")[0] ?? "";
  if (!isWhitelistedType(type)) {
    return null;
  }
  const tags = raw.match(TAG_REGEX)?.map((tag) => tag.slice(1)) ?? [];
  return {
    raw,
    id,
    type,
    tags,
    start,
    end: start + raw.length,
  };
}

export function parseResourceTokens(text: string): ResourceToken[] {
  const tokens: ResourceToken[] = [];
  if (!text) return tokens;

  for (const match of text.matchAll(TOKEN_REGEX)) {
    const raw = match[0];
    const id = match[1];
    const start = match.index ?? 0;
    const token = buildToken(raw, id, start);
    if (token) {
      tokens.push(token);
    }
  }

  return tokens;
}

export function splitResourceTokens(text: string): ResourceTokenSegment[] {
  if (!text) return [{ kind: "text", value: "" }];
  const segments: ResourceTokenSegment[] = [];
  let cursor = 0;
  let index = 0;

  for (const match of text.matchAll(TOKEN_REGEX)) {
    const raw = match[0];
    const id = match[1];
    const start = match.index ?? 0;
    const token = buildToken(raw, id, start);

    if (start > cursor) {
      segments.push({ kind: "text", value: text.slice(cursor, start) });
    }

    if (token) {
      segments.push({ kind: "resource", token, index });
      index += 1;
    } else {
      segments.push({ kind: "text", value: raw });
    }

    cursor = start + raw.length;
  }

  if (cursor < text.length) {
    segments.push({ kind: "text", value: text.slice(cursor) });
  }

  return segments;
}

export function removeResourceTokenAtCaret(
  text: string,
  caret: number,
  action: "backspace" | "delete"
): { nextText: string; removed: boolean; nextCaret: number } {
  const tokens = parseResourceTokens(text);
  if (!tokens.length) {
    return { nextText: text, removed: false, nextCaret: caret };
  }

  const target =
    action === "backspace"
      ? tokens.find((token) => token.end === caret)
      : tokens.find((token) => token.start === caret);

  if (!target) {
    return { nextText: text, removed: false, nextCaret: caret };
  }

  const nextText = `${text.slice(0, target.start)}${text.slice(target.end)}`;
  return { nextText, removed: true, nextCaret: target.start };
}
