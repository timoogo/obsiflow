import type { ChecklistItem } from "./card-modules.logic";

export type ChecklistTreeUpdateResult = {
  items: ChecklistItem[];
  changed: boolean;
};

type ChecklistRemovalResult = {
  items: ChecklistItem[];
  removed?: ChecklistItem;
  changed: boolean;
};

function syncChecklistCompletion(items: ChecklistItem[]): ChecklistTreeUpdateResult {
  let changed = false;
  const next = items.map((item) => {
    let nextItem = item;
    if (item.children?.length) {
      const childResult = syncChecklistCompletion(item.children);
      if (childResult.changed) {
        nextItem = {
          ...nextItem,
          children: childResult.items,
        };
        changed = true;
      }
      const derivedChecked =
        childResult.items.length > 0 && childResult.items.every((child) => child.checked);
      if (nextItem.checked !== derivedChecked) {
        nextItem = nextItem === item ? { ...item } : nextItem;
        nextItem.checked = derivedChecked;
        changed = true;
      }
    }
    return nextItem;
  });
  return { items: changed ? next : items, changed };
}

export function flattenChecklistItems(items: ChecklistItem[]): ChecklistItem[] {
  const list: ChecklistItem[] = [];
  const visit = (entries: ChecklistItem[]) => {
    entries.forEach((entry) => {
      list.push(entry);
      if (entry.children?.length) {
        visit(entry.children);
      }
    });
  };
  visit(items);
  return list;
}

export function findChecklistNeighborIds(items: ChecklistItem[], targetId: string) {
  const flat = flattenChecklistItems(items);
  const index = flat.findIndex((item) => item.id === targetId);
  if (index === -1) {
    return { previous: null, next: null };
  }
  return {
    previous: index > 0 ? flat[index - 1].id : null,
    next: index < flat.length - 1 ? flat[index + 1].id : null,
  };
}

function toggleChecklistItemInternal(
  items: ChecklistItem[],
  itemId: string,
): { items: ChecklistItem[]; changed: boolean; handled: boolean } {
  let changed = false;
  let handled = false;
  const next = items.map((item) => {
    if (handled) {
      return item;
    }
    if (item.id === itemId) {
      handled = true;
      changed = true;
      if (item.children?.length) {
        const allChildrenChecked = item.children.every((child) => child.checked);
        const targetState = !allChildrenChecked;
        const nextChildren = item.children.map((child) =>
          child.checked === targetState ? child : { ...child, checked: targetState },
        );
        return {
          ...item,
          children: nextChildren,
        };
      }
      return {
        ...item,
        checked: !item.checked,
      };
    }
    if (item.children?.length) {
      const childResult = toggleChecklistItemInternal(item.children, itemId);
      if (childResult.changed) {
        changed = true;
        handled = childResult.handled;
        return {
          ...item,
          children: childResult.items,
        };
      }
    }
    return item;
  });
  return { items: changed ? next : items, changed, handled };
}

function updateChecklistItem(
  items: ChecklistItem[],
  itemId: string,
  updater: (item: ChecklistItem) => ChecklistItem,
): ChecklistTreeUpdateResult {
  let changed = false;
  const next = items.map((item) => {
    if (item.id === itemId) {
      changed = true;
      return updater(item);
    }
    if (item.children?.length) {
      const childResult = updateChecklistItem(item.children, itemId, updater);
      if (childResult.changed) {
        changed = true;
        return {
          ...item,
          children: childResult.items,
        };
      }
    }
    return item;
  });

  return { items: changed ? next : items, changed };
}

export function toggleChecklistItem(
  items: ChecklistItem[],
  itemId: string,
): ChecklistTreeUpdateResult {
  const toggleResult = toggleChecklistItemInternal(items, itemId);
  if (!toggleResult.changed) {
    return { items, changed: false };
  }
  const syncResult = syncChecklistCompletion(toggleResult.items);
  return { items: syncResult.items, changed: true };
}

export function updateChecklistItemLabel(
  items: ChecklistItem[],
  itemId: string,
  label: string,
): ChecklistTreeUpdateResult {
  const result = updateChecklistItem(items, itemId, (item) => ({
    ...item,
    label,
  }));
  if (!result.changed) {
    return { items, changed: false };
  }
  const syncResult = syncChecklistCompletion(result.items);
  return { items: syncResult.items, changed: true };
}

export function removeChecklistItem(
  items: ChecklistItem[],
  itemId: string,
): ChecklistTreeUpdateResult {
  let changed = false;
  const filtered = items
    .map((item) => {
      if (item.id === itemId) {
        changed = true;
        return null;
      }
      if (item.children?.length) {
        const childResult = removeChecklistItem(item.children, itemId);
        if (childResult.changed) {
          changed = true;
          return {
            ...item,
            children: childResult.items,
          };
        }
      }
      return item;
    })
    .filter((item): item is ChecklistItem => Boolean(item));

  if (!changed) {
    return { items, changed: false };
  }
  const syncResult = syncChecklistCompletion(filtered);
  return { items: syncResult.items, changed: true };
}

export function insertChecklistSibling(
  items: ChecklistItem[],
  targetId: string,
  newItem: ChecklistItem,
): ChecklistTreeUpdateResult {
  for (let index = 0; index < items.length; index += 1) {
    const current = items[index];
    if (current.id === targetId) {
      const next = [...items];
      next.splice(index + 1, 0, newItem);
      const syncResult = syncChecklistCompletion(next);
      return { items: syncResult.items, changed: true };
    }
    if (current.children?.length) {
      const childResult = insertChecklistSibling(current.children, targetId, newItem);
      if (childResult.changed) {
        const next = [...items];
        next[index] = {
          ...current,
          children: childResult.items,
        };
        const syncResult = syncChecklistCompletion(next);
        return { items: syncResult.items, changed: true };
      }
    }
  }

  return { items, changed: false };
}

export function insertChecklistChild(
  items: ChecklistItem[],
  targetId: string,
  newItem: ChecklistItem,
): ChecklistTreeUpdateResult {
  for (let index = 0; index < items.length; index += 1) {
    const current = items[index];
    if (current.id === targetId) {
      const children = current.children?.length
        ? [...current.children, newItem]
        : [newItem];
      const next = [...items];
      next[index] = {
        ...current,
        children,
      };
      const syncResult = syncChecklistCompletion(next);
      return { items: syncResult.items, changed: true };
    }
    if (current.children?.length) {
      const childResult = insertChecklistChild(current.children, targetId, newItem);
      if (childResult.changed) {
        const next = [...items];
        next[index] = {
          ...current,
          children: childResult.items,
        };
        const syncResult = syncChecklistCompletion(next);
        return { items: syncResult.items, changed: true };
      }
    }
  }

  return { items, changed: false };
}

export function findChecklistPath(
  items: ChecklistItem[],
  targetId: string,
  currentPath: number[] = [],
): number[] | null {
  for (let index = 0; index < items.length; index += 1) {
    const item = items[index];
    const nextPath = [...currentPath, index];
    if (item.id === targetId) {
      return nextPath;
    }
    if (item.children?.length) {
      const childPath = findChecklistPath(item.children, targetId, nextPath);
      if (childPath) {
        return childPath;
      }
    }
  }
  return null;
}

function removeChecklistItemByPath(
  items: ChecklistItem[],
  path: number[],
): ChecklistRemovalResult {
  if (path.length === 0) {
    return { items, changed: false };
  }
  const [index, ...rest] = path;
  if (index < 0 || index >= items.length) {
    return { items, changed: false };
  }
  const next = [...items];
  if (rest.length === 0) {
    const [removed] = next.splice(index, 1);
    return { items: next, removed, changed: Boolean(removed) };
  }
  const current = items[index];
  const childResult = removeChecklistItemByPath(current.children ?? [], rest);
  if (!childResult.changed) {
    return { items, changed: false };
  }
  next[index] = {
    ...current,
    children: childResult.items,
  };
  return { items: next, removed: childResult.removed, changed: true };
}

function getChecklistChildrenAtPath(
  items: ChecklistItem[],
  path: number[],
): ChecklistItem[] {
  if (path.length === 0) {
    return items;
  }
  let currentItems = items;
  let currentItem: ChecklistItem | undefined;
  for (const index of path) {
    currentItem = currentItems[index];
    if (!currentItem) {
      return [];
    }
    currentItems = currentItem.children ?? [];
  }
  return currentItem?.children ?? [];
}

function setChecklistChildrenAtPath(
  items: ChecklistItem[],
  path: number[],
  children: ChecklistItem[],
): ChecklistItem[] {
  if (path.length === 0) {
    return children;
  }
  const [index, ...rest] = path;
  if (index < 0 || index >= items.length) {
    return items;
  }
  const next = [...items];
  const target = items[index];
  if (rest.length === 0) {
    next[index] = {
      ...target,
      children,
    };
    return next;
  }
  next[index] = {
    ...target,
    children: setChecklistChildrenAtPath(target.children ?? [], rest, children),
  };
  return next;
}

function insertChecklistItemAtPath(
  items: ChecklistItem[],
  path: number[],
  index: number,
  newItem: ChecklistItem,
): ChecklistItem[] {
  if (path.length === 0) {
    const next = [...items];
    const clampedIndex = Math.min(Math.max(index, 0), next.length);
    next.splice(clampedIndex, 0, newItem);
    return next;
  }
  const [head, ...rest] = path;
  if (head < 0 || head >= items.length) {
    return items;
  }
  const target = items[head];
  const next = [...items];
  next[head] = {
    ...target,
    children: insertChecklistItemAtPath(target.children ?? [], rest, index, newItem),
  };
  return next;
}

export function indentChecklistItem(
  items: ChecklistItem[],
  targetId: string,
): ChecklistTreeUpdateResult {
  const path = findChecklistPath(items, targetId);
  if (!path) {
    return { items, changed: false };
  }
  const lastIndex = path[path.length - 1];
  if (lastIndex <= 0) {
    return { items, changed: false };
  }
  const parentPath = path.slice(0, -1);
  const previousSiblingPath = [...parentPath, lastIndex - 1];
  const removal = removeChecklistItemByPath(items, path);
  if (!removal.changed || !removal.removed) {
    return { items, changed: false };
  }
  const previousChildren = getChecklistChildrenAtPath(removal.items, previousSiblingPath);
  const nextChildren = [...previousChildren, removal.removed];
  const updatedItems = setChecklistChildrenAtPath(
    removal.items,
    previousSiblingPath,
    nextChildren,
  );
  const syncResult = syncChecklistCompletion(updatedItems);
  return { items: syncResult.items, changed: true };
}

export function outdentChecklistItem(
  items: ChecklistItem[],
  targetId: string,
): ChecklistTreeUpdateResult {
  const path = findChecklistPath(items, targetId);
  if (!path || path.length === 1) {
    return { items, changed: false };
  }
  const parentPath = path.slice(0, -1);
  const parentIndex = parentPath[parentPath.length - 1] ?? 0;
  const grandParentPath = parentPath.slice(0, -1);
  const removal = removeChecklistItemByPath(items, path);
  if (!removal.changed || !removal.removed) {
    return { items, changed: false };
  }
  const updatedItems = insertChecklistItemAtPath(
    removal.items,
    grandParentPath,
    parentIndex + 1,
    removal.removed,
  );
  const syncResult = syncChecklistCompletion(updatedItems);
  return { items: syncResult.items, changed: true };
}
