import type { Module } from "./card-modules.logic";

export function updateModuleTree(
  modules: Module[],
  moduleId: string,
  updater: (module: Module) => Module,
): { modules: Module[]; changed: boolean } {
  let changed = false;
  const next = modules.map((mod) => {
    if (mod.id === moduleId) {
      changed = true;
      return updater(mod);
    }
    if (mod.children?.length) {
      const childResult = updateModuleTree(mod.children, moduleId, updater);
      if (childResult.changed) {
        changed = true;
        return {
          ...mod,
          children: childResult.modules,
        } as Module;
      }
    }
    return mod;
  });

  return { modules: changed ? next : modules, changed };
}

export function removeModuleFromTree(
  modules: Module[],
  moduleId: string,
): { modules: Module[]; removed: boolean } {
  let removed = false;
  const filtered = modules
    .map((mod) => {
      if (mod.id === moduleId) {
        removed = true;
        return null;
      }
      if (mod.children?.length) {
        const childResult = removeModuleFromTree(mod.children, moduleId);
        if (childResult.removed) {
          removed = true;
          return {
            ...mod,
            children: childResult.modules,
          } as Module;
        }
      }
      return mod;
    })
    .filter((module): module is Module => module !== null);

  return { modules: removed ? filtered : modules, removed };
}

export function moveModuleWithinList(
  modules: Module[],
  moduleId: string,
  direction: -1 | 1,
): { modules: Module[]; moved: boolean } {
  const index = modules.findIndex((module) => module.id === moduleId);
  if (index !== -1) {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= modules.length) {
      return { modules, moved: false };
    }
    const next = [...modules];
    const [removed] = next.splice(index, 1);
    next.splice(targetIndex, 0, removed);
    return { modules: next, moved: true };
  }

  for (let i = 0; i < modules.length; i += 1) {
    const current = modules[i];
    if (current.children?.length) {
      const childResult = moveModuleWithinList(current.children, moduleId, direction);
      if (childResult.moved) {
        const next = [...modules];
        next[i] = {
          ...current,
          children: childResult.modules,
        } as Module;
        return { modules: next, moved: true };
      }
    }
  }

  return { modules, moved: false };
}

export function flattenModules(modules: Module[]): Module[] {
  const list: Module[] = [];
  const visit = (items: Module[]) => {
    items.forEach((mod) => {
      list.push(mod);
      if (mod.children?.length) {
        visit(mod.children);
      }
    });
  };
  visit(modules);
  return list;
}

export function findModulePath(
  modules: Module[],
  targetId: string,
  currentPath: number[] = [],
): number[] | null {
  for (let index = 0; index < modules.length; index += 1) {
    const current = modules[index];
    const path = [...currentPath, index];
    if (current.id === targetId) {
      return path;
    }
    if (current.children?.length) {
      const childPath = findModulePath(current.children, targetId, path);
      if (childPath) {
        return childPath;
      }
    }
  }
  return null;
}

export function getChildrenAtPath(modules: Module[], path: number[]): Module[] {
  if (path.length === 0) {
    return modules;
  }
  let currentModules = modules;
  let currentModule: Module | undefined;
  for (let i = 0; i < path.length; i += 1) {
    currentModule = currentModules[path[i]];
    if (!currentModule) {
      return [];
    }
    currentModules = currentModule.children ?? [];
  }
  return currentModule?.children ?? [];
}

export function setChildrenAtPath(
  modules: Module[],
  path: number[],
  newChildren: Module[],
): Module[] {
  if (path.length === 0) {
    return newChildren;
  }
  return modules.map((module, index) => {
    if (index !== path[0]) {
      return module;
    }
    if (path.length === 1) {
      return {
        ...module,
        children: newChildren,
      };
    }
    const childChildren = module.children ?? [];
    return {
      ...module,
      children: setChildrenAtPath(childChildren, path.slice(1), newChildren),
    };
  });
}

export function reorderModules(
  modules: Module[],
  sourceId: string,
  targetId: string,
): { modules: Module[]; moved: boolean } {
  const sourcePath = findModulePath(modules, sourceId);
  const targetPath = findModulePath(modules, targetId);
  if (!sourcePath || !targetPath) {
    return { modules, moved: false };
  }
  const sourceParentPath = sourcePath.slice(0, -1);
  const targetParentPath = targetPath.slice(0, -1);
  if (
    sourceParentPath.length !== targetParentPath.length ||
    sourceParentPath.some((value, index) => value !== targetParentPath[index])
  ) {
    return { modules, moved: false };
  }

  const siblings = [...getChildrenAtPath(modules, sourceParentPath)];
  const sourceIndex = sourcePath[sourcePath.length - 1];
  const targetIndex = targetPath[targetPath.length - 1];
  if (sourceIndex === targetIndex) {
    return { modules, moved: false };
  }

  const [movedModule] = siblings.splice(sourceIndex, 1);
  let insertIndex = targetIndex;
  if (sourceIndex < targetIndex) {
    insertIndex -= 1;
  }
  siblings.splice(insertIndex, 0, movedModule);

  const updatedModules = setChildrenAtPath(modules, sourceParentPath, siblings);
  return { modules: updatedModules, moved: true };
}
