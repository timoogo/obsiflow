export type DateToken = {
  raw: string;
  id?: string;
  start: number;
  end: number;
};

export type DateTokenPart =
  | { type: "text"; value: string }
  | { type: "token"; token: DateToken; index: number };

const TOKEN_REGEX = /@date(?::([a-zA-Z0-9_-]+))?/g;

export function parseDateTokens(text: string): DateToken[] {
  const tokens: DateToken[] = [];
  if (!text) return tokens;

  for (const match of text.matchAll(TOKEN_REGEX)) {
    const raw = match[0];
    const id = match[1];
    const start = match.index ?? 0;
    tokens.push({ raw, id, start, end: start + raw.length });
  }

  return tokens;
}

export function splitDateTokens(text: string): DateTokenPart[] {
  if (!text) return [{ type: "text", value: "" }];
  const parts: DateTokenPart[] = [];
  let cursor = 0;
  let index = 0;

  for (const match of text.matchAll(TOKEN_REGEX)) {
    const raw = match[0];
    const id = match[1];
    const start = match.index ?? 0;

    if (start > cursor) {
      parts.push({ type: "text", value: text.slice(cursor, start) });
    }

    const token: DateToken = {
      raw,
      id,
      start,
      end: start + raw.length,
    };

    parts.push({ type: "token", token, index });
    index += 1;
    cursor = start + raw.length;
  }

  if (cursor < text.length) {
    parts.push({ type: "text", value: text.slice(cursor) });
  }

  return parts;
}

export function replaceDateTokenAtIndex(
  text: string,
  tokenIndex: number,
  replacementId: string,
  options?: { unresolvedOnly?: boolean }
): { nextText: string; replaced: boolean } {
  const tokens = parseDateTokens(text);
  const target = tokens[tokenIndex];
  if (!target) return { nextText: text, replaced: false };
  if (options?.unresolvedOnly && target.id) {
    return { nextText: text, replaced: false };
  }
  const replacement = `@date:${replacementId}`;
  const nextText = [text.slice(0, target.start), replacement, text.slice(target.end)].join("");
  return { nextText, replaced: true };
}
