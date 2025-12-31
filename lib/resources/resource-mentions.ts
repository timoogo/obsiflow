import type { ResourceType } from "./resources.registry";
import { resolveTypeFromMention } from "./resources.registry";

export type MentionMatch = {
  start: number;
  end: number;
  query: string;
};

export type MentionMode =
  | { mode: "type"; type: null }
  | { mode: "resource"; type: ResourceType };

const WORD_CHAR_PATTERN = /[A-Za-z0-9_]/;

function isWordChar(value: string | undefined): boolean {
  if (!value) return false;
  return WORD_CHAR_PATTERN.test(value);
}

function isInsideCanonicalMention(text: string, caret: number): boolean {
  const lastOpen = text.lastIndexOf("@[[", Math.max(caret - 1, 0));
  if (lastOpen === -1) return false;
  const lastClose = text.lastIndexOf("]]", Math.max(caret - 1, 0));
  return lastOpen > lastClose;
}

export function findAtMention(
  text: string,
  caret: number
): MentionMatch | null {
  const safeCaret = Math.max(0, Math.min(caret, text.length));

  if (isInsideCanonicalMention(text, safeCaret)) {
    return null;
  }

  let index = safeCaret - 1;
  while (index >= 0 && isWordChar(text[index])) {
    index -= 1;
  }

  if (index < 0 || text[index] !== "@") {
    return null;
  }

  if (isWordChar(text[index - 1])) {
    return null;
  }

  return {
    start: index,
    end: safeCaret,
    query: text.slice(index + 1, safeCaret),
  };
}

export function detectMentionMode(query: string): MentionMode {
  if (!query) {
    return { mode: "type", type: null };
  }

  const resolved = resolveTypeFromMention(query);
  if (resolved) {
    return { mode: "resource", type: resolved };
  }

  return { mode: "type", type: null };
}
