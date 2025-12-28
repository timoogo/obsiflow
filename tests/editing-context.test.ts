import { test } from "node:test";
import assert from "node:assert/strict";

import { isEditableTarget } from "../app/shared/is-editable-target";
import { eventHasEditingUiInPath } from "../app/shared/editing-context";

class FakeElement {
  tagName: string;
  isContentEditable: boolean;
  private attributes: Record<string, string>;

  constructor(
    tagName = "div",
    attributes: Record<string, string> = {},
    isContentEditable = false
  ) {
    this.tagName = tagName;
    this.attributes = attributes;
    this.isContentEditable = isContentEditable;
  }

  getAttribute(name: string): string | null {
    return Object.prototype.hasOwnProperty.call(this.attributes, name)
      ? this.attributes[name]
      : null;
  }

  hasAttribute(name: string): boolean {
    return Object.prototype.hasOwnProperty.call(this.attributes, name);
  }
}

globalThis.HTMLElement = FakeElement as unknown as typeof HTMLElement;

function makeEventWithPath(nodes: unknown[]) {
  return {
    composedPath: () => nodes as EventTarget[],
  };
}

test("isEditableTarget detects form controls and contenteditable", () => {
  assert.equal(
    isEditableTarget(new FakeElement("INPUT") as unknown as EventTarget),
    true
  );
  assert.equal(
    isEditableTarget(new FakeElement("TEXTAREA") as unknown as EventTarget),
    true
  );
  assert.equal(
    isEditableTarget(new FakeElement("SELECT") as unknown as EventTarget),
    true
  );
  assert.equal(
    isEditableTarget(new FakeElement("DIV", {}, true) as unknown as EventTarget),
    true
  );
});

test("isEditableTarget detects role=textbox", () => {
  assert.equal(
    isEditableTarget(
      new FakeElement("DIV", { role: "textbox" }) as unknown as EventTarget
    ),
    true
  );
});

test("eventHasEditingUiInPath detects role=combobox", () => {
  const event = makeEventWithPath([new FakeElement("DIV", { role: "combobox" })]);
  assert.equal(eventHasEditingUiInPath(event), true);
});

test("eventHasEditingUiInPath detects role=textbox", () => {
  const event = makeEventWithPath([new FakeElement("DIV", { role: "textbox" })]);
  assert.equal(eventHasEditingUiInPath(event), true);
});

test("eventHasEditingUiInPath detects radix popper wrapper", () => {
  const event = makeEventWithPath([
    new FakeElement("DIV", { "data-radix-popper-content-wrapper": "" }),
  ]);
  assert.equal(eventHasEditingUiInPath(event), true);
});

test("eventHasEditingUiInPath detects cmdk root", () => {
  const event = makeEventWithPath([new FakeElement("DIV", { "cmdk-root": "" })]);
  assert.equal(eventHasEditingUiInPath(event), true);
});

test("eventHasEditingUiInPath detects obsiflow escape hatch", () => {
  const event = makeEventWithPath([
    new FakeElement("DIV", { "data-obsiflow-editing": "true" }),
  ]);
  assert.equal(eventHasEditingUiInPath(event), true);
});

test("eventHasEditingUiInPath detects project file combobox compat", () => {
  const event = makeEventWithPath([
    new FakeElement("DIV", { "data-project-file-combobox": "true" }),
  ]);
  assert.equal(eventHasEditingUiInPath(event), true);
});
