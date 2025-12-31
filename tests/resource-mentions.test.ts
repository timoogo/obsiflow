import { test } from "node:test";
import assert from "node:assert/strict";

import {
  findAtMention,
  detectMentionMode,
} from "../lib/resources/resource-mentions";

test("findAtMention detects bare at mention", () => {
  const text = "@";
  const match = findAtMention(text, text.length);
  assert.deepEqual(match, { start: 0, end: 1, query: "" });
});

test("findAtMention detects mention inside sentence", () => {
  const text = "hello @d world";
  const caret = "hello @d".length;
  const match = findAtMention(text, caret);
  assert.deepEqual(match, { start: 6, end: caret, query: "d" });
});

test("findAtMention detects type shorthand", () => {
  const text = "Mention @dates here";
  const caret = "Mention @dates".length;
  const match = findAtMention(text, caret);
  assert.deepEqual(match, { start: 8, end: caret, query: "dates" });
});

test("findAtMention ignores canonical resource tokens", () => {
  const text = "Use @[[date_x8fk2a]] in text";
  const caret = "Use @[[date_x8fk2a".length;
  const match = findAtMention(text, caret);
  assert.equal(match, null);
});

test("findAtMention ignores emails", () => {
  const text = "Contact a@b.com";
  const caret = "Contact a@b".length;
  const match = findAtMention(text, caret);
  assert.equal(match, null);
});

test("findAtMention respects caret position", () => {
  const text = "Hello @user world";
  const caret = "Hello @us".length;
  const match = findAtMention(text, caret);
  assert.deepEqual(match, { start: 6, end: caret, query: "us" });
});

test("detectMentionMode returns type mode for empty query", () => {
  assert.deepEqual(detectMentionMode(""), { mode: "type", type: null });
});

test("detectMentionMode returns resource mode for singular type", () => {
  assert.deepEqual(detectMentionMode("user"), {
    mode: "resource",
    type: "user",
  });
});

test("detectMentionMode returns resource mode for plural type", () => {
  assert.deepEqual(detectMentionMode("dates"), {
    mode: "resource",
    type: "date",
  });
});
