import { isEditableTarget } from "./is-editable-target";

type PathEvent = Pick<KeyboardEvent, "composedPath">;

export function eventHasEditingUiInPath(event: PathEvent): boolean {
  const path = typeof event.composedPath === "function" ? event.composedPath() : [];
  return path.some((node) => {
    if (!(node instanceof HTMLElement)) {
      return false;
    }
    if (node.getAttribute("data-obsiflow-editing") === "true") {
      return true;
    }
    const role = node.getAttribute("role");
    if (role === "combobox" || role === "textbox") {
      return true;
    }
    if (node.hasAttribute("data-radix-popper-content-wrapper")) {
      return true;
    }
    if (node.hasAttribute("cmdk-root")) {
      return true;
    }
    if (node.getAttribute("data-project-file-combobox") === "true") {
      return true;
    }
    return false;
  });
}

export function isEditingContext(event: KeyboardEvent): boolean {
  return isEditableTarget(event.target) || eventHasEditingUiInPath(event);
}
