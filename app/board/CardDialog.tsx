"use client";

import {
  useEffect,
  useMemo,
  useState,
  useCallback,
  type FormEvent,
} from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import type { BoardDTO } from "@/lib/vault/types";
import { Checkbox } from "@/components/ui/checkbox";
import {
  ContextMenu,
  ContextMenuTrigger,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSub,
  ContextMenuSubTrigger,
  ContextMenuSubContent,
  ContextMenuSeparator,
} from "@/components/ui/context-menu";

type Card = BoardDTO["cards"][string];

type ChecklistNode = {
  id: string;
  label: string;
  checked: boolean;
  children: ChecklistNode[];
  note?: string;
};

type ParsedChecklist = {
  nodes: ChecklistNode[];
  extras: string;
};

const generateId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2, 9);

function cloneNodes(nodes: ChecklistNode[]): ChecklistNode[] {
  return nodes.map((node) => ({
    ...node,
    children: cloneNodes(node.children),
  }));
}

function parseChecklist(markdown: string): ParsedChecklist {
  const lines = markdown.split(/\r?\n/);
  const roots: ChecklistNode[] = [];
  const parents: ChecklistNode[] = [];
  const lastAtDepth: Array<ChecklistNode | undefined> = [];
  const extras: string[] = [];

  for (const line of lines) {
    const checklistMatch = line.match(/^(\s*)-\s*\[( |x|X)\]\s(.+)$/);
    if (checklistMatch) {
      const [, spaces, status, label] = checklistMatch;
      const depth = Math.floor(spaces.length / 2);
      const node: ChecklistNode = {
        id: generateId(),
        label: label.trim(),
        checked: status.toLowerCase() === "x",
        children: [],
      };

      if (depth === 0) {
        roots.push(node);
      } else {
        const parent = parents[depth - 1];
        if (parent) {
          parent.children = [...parent.children, node];
        } else {
          roots.push(node);
        }
      }

      parents[depth] = node;
      parents.length = depth + 1;
      lastAtDepth[depth] = node;
      continue;
    }

    const noteMatch = line.match(/^(\s*)>\s?(.*)$/);
    if (noteMatch) {
      const [, spaces, text] = noteMatch;
      const depth = Math.floor(spaces.length / 2);
      for (let d = depth; d >= 0; d -= 1) {
        const target = lastAtDepth[d];
        if (target) {
          target.note = target.note
            ? `${target.note}\n${text.trim()}`
            : text.trim();
          break;
        }
      }
      continue;
    }

    if (line.trim().length > 0) {
      extras.push(line);
    }
  }

  return { nodes: roots, extras: extras.join("\n") };
}

function stringifyChecklist(nodes: ChecklistNode[], depth = 0): string {
  const lines: string[] = [];
  const indent = "  ".repeat(depth);

  for (const node of nodes) {
    lines.push(`${indent}- [${node.checked ? "x" : " "}] ${node.label}`);

    if (node.note?.trim()) {
      const noteLines = node.note.split(/\r?\n/);
      for (const noteLine of noteLines) {
        lines.push(`${indent}> ${noteLine}`);
      }
    }

    if (node.children.length > 0) {
      lines.push(stringifyChecklist(node.children, depth + 1));
    }
  }

  return lines.join("\n");
}

function updateNode(
  nodes: ChecklistNode[],
  nodeId: string,
  updater: (node: ChecklistNode) => ChecklistNode
): ChecklistNode[] {
  return nodes.map((node) => {
    if (node.id === nodeId) {
      return updater({ ...node, children: cloneNodes(node.children) });
    }
    return {
      ...node,
      children: updateNode(node.children, nodeId, updater),
    };
  });
}

function toggleNodeChecked(nodes: ChecklistNode[], nodeId: string) {
  return updateNode(nodes, nodeId, (node) => ({
    ...node,
    checked: !node.checked,
  }));
}

function updateNodeNote(
  nodes: ChecklistNode[],
  nodeId: string,
  note: string
) {
  return updateNode(nodes, nodeId, (node) => ({
    ...node,
    note,
  }));
}

type RemovalResult = {
  nodes: ChecklistNode[];
  removed: ChecklistNode | null;
};

function removeNode(nodes: ChecklistNode[], nodeId: string): RemovalResult {
  const result: ChecklistNode[] = [];
  let removed: ChecklistNode | null = null;

  for (const node of nodes) {
    if (node.id === nodeId) {
      removed = { ...node, children: cloneNodes(node.children) };
      continue;
    }
    const childResult = removeNode(node.children, nodeId);
    if (childResult.removed) {
      removed = childResult.removed;
      result.push({ ...node, children: childResult.nodes });
    } else {
      result.push({ ...node, children: cloneNodes(node.children) });
    }
  }

  return { nodes: result, removed };
}

function insertNode(
  nodes: ChecklistNode[],
  targetId: string | null,
  newNode: ChecklistNode
): ChecklistNode[] {
  if (targetId === null) {
    return [...nodes, newNode];
  }

  return nodes.map((node) => {
    if (node.id === targetId) {
      return {
        ...node,
        children: [...node.children, newNode],
      };
    }
    return {
      ...node,
      children: insertNode(node.children, targetId, newNode),
    };
  });
}

function collectIds(node: ChecklistNode, acc: Set<string>) {
  acc.add(node.id);
  for (const child of node.children) {
    collectIds(child, acc);
  }
}

type FlatNode = {
  id: string;
  label: string;
  depth: number;
};

function flattenNodes(
  nodes: ChecklistNode[],
  depth = 0,
  exclude?: Set<string>
): FlatNode[] {
  const result: FlatNode[] = [];
  for (const node of nodes) {
    if (!exclude?.has(node.id)) {
      result.push({ id: node.id, label: node.label, depth });
      result.push(...flattenNodes(node.children, depth + 1, exclude));
    }
  }
  return result;
}

export type CardDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  card: Card | null;
  projectId: string | null;
  onSaved: () => Promise<void> | void;
  onAddonAdded: () => Promise<void> | void;
};

export function CardDialog({
  open,
  onOpenChange,
  card,
  projectId,
  onSaved,
  onAddonAdded,
}: CardDialogProps) {
  const [title, setTitle] = useState<string>(card?.yaml?.title ?? "");
  const [checklist, setChecklist] = useState<ChecklistNode[]>([]);
  const [extraNotes, setExtraNotes] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isAddonLoading, setIsAddonLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showMetadata, setShowMetadata] = useState(false);
  const [showDescriptionEditor, setShowDescriptionEditor] = useState(false);
  const [newChecklistItem, setNewChecklistItem] = useState("");
  const [expandedNotes, setExpandedNotes] = useState<Set<string>>(
    () => new Set()
  );

  useEffect(() => {
    setTitle(card?.yaml?.title ?? "");
    const parsed = parseChecklist(card?.content ?? "");
    setChecklist(parsed.nodes);
    setExtraNotes(parsed.extras);
    setError(null);
    setShowMetadata(false);
    setShowDescriptionEditor(false);
    setNewChecklistItem("");
    setExpandedNotes(new Set());
  }, [card]);

  const finalContent = useMemo(() => {
    const checklistMarkdown = stringifyChecklist(checklist);
    return [checklistMarkdown, extraNotes.trim()]
      .filter((segment) => segment.length > 0)
      .join("\n\n");
  }, [checklist, extraNotes]);

  const disabled = !card || !projectId || isSaving || isAddonLoading;

  const yamlInfo = useMemo(() => {
    if (!card) return "{}";
    const payload = {
      yaml: card.yaml,
      sys: card.sys,
    };
    try {
      return JSON.stringify(payload, null, 2);
    } catch {
      return String(payload);
    }
  }, [card]);

  const handleSave = useCallback(async () => {
    if (!card || !projectId) return;
    setIsSaving(true);
    setError(null);
    try {
      const response = await fetch("/api/cards/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          path: card.path,
          title,
          content: finalContent,
        }),
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok || payload?.success === false) {
        throw new Error(payload?.error ?? "Erreur lors de la sauvegarde");
      }

      await onSaved?.();
      onOpenChange(false);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Erreur lors de l’enregistrement"
      );
    } finally {
      setIsSaving(false);
    }
  }, [card, projectId, title, finalContent, onSaved, onOpenChange]);

  const handleAddon = useCallback(
    async (addon: "checklist" | "meeting-notes") => {
      if (!card || !projectId) return;
      setIsAddonLoading(true);
      setError(null);
      try {
        const response = await fetch("/api/cards/add-addon", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            projectId,
            path: card.path,
            addon,
          }),
        });

        const payload = await response.json().catch(() => ({}));
        if (!response.ok || payload?.success === false) {
          throw new Error(payload?.error ?? "Échec de l’ajout de l’addon");
        }

        await onAddonAdded?.();
      } catch (e) {
        setError(
          e instanceof Error ? e.message : "Erreur lors de l’ajout de l’addon"
        );
      } finally {
        setIsAddonLoading(false);
      }
    },
    [card, projectId, onAddonAdded]
  );

  const handleChecklistSubmit = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const trimmed = newChecklistItem.trim();
      if (!trimmed) return;
      setChecklist((prev) => [
        ...prev,
        { id: generateId(), label: trimmed, checked: false, children: [] },
      ]);
      setNewChecklistItem("");
    },
    [newChecklistItem]
  );

  const handleToggleNode = useCallback((nodeId: string) => {
    setChecklist((prev) => toggleNodeChecked(prev, nodeId));
  }, []);

  const handleNoteToggle = useCallback((nodeId: string) => {
    setExpandedNotes((prev) => {
      const next = new Set(prev);
      if (next.has(nodeId)) {
        next.delete(nodeId);
      } else {
        next.add(nodeId);
      }
      return next;
    });
  }, []);

  const handleNoteChange = useCallback((nodeId: string, note: string) => {
    setChecklist((prev) => updateNodeNote(prev, nodeId, note));
  }, []);

  const handleMoveNode = useCallback((nodeId: string, targetId: string | null) => {
    setChecklist((prev) => {
      const { nodes: withoutNode, removed } = removeNode(prev, nodeId);
      if (!removed) return prev;
      return insertNode(withoutNode, targetId, removed);
    });
  }, []);

  const renderChecklist = useCallback(
    (nodes: ChecklistNode[], depth = 0): JSX.Element[] => {
      return nodes.map((node) => {
        const excluded = new Set<string>();
        collectIds(node, excluded);
        const moveTargets = flattenNodes(checklist, 0, excluded);

        return (
          <div key={node.id} className="space-y-2">
            <ContextMenu>
              <ContextMenuTrigger asChild>
                <div
                  className="rounded border px-3 py-2"
                  style={{ marginLeft: depth * 16 }}
                >
                  <div className="flex items-center gap-3">
                    <Checkbox
                      checked={node.checked}
                      onCheckedChange={() => handleToggleNode(node.id)}
                    />
                    <span className="flex-1 text-sm">{node.label}</span>
                  </div>
                  {expandedNotes.has(node.id) && (
                    <textarea
                      className="mt-2 w-full rounded border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                      placeholder="Infos liées à cette tâche..."
                      value={node.note ?? ""}
                      onChange={(event) =>
                        handleNoteChange(node.id, event.target.value)
                      }
                    />
                  )}
                </div>
              </ContextMenuTrigger>
              <ContextMenuContent>
                <ContextMenuSub>
                  <ContextMenuSubTrigger>
                    Déplacer sous…
                  </ContextMenuSubTrigger>
                  <ContextMenuSubContent className="max-h-60 overflow-y-auto">
                    <ContextMenuItem
                      inset
                      onSelect={(event) => {
                        event.preventDefault();
                        handleMoveNode(node.id, null);
                      }}
                    >
                      À la racine
                    </ContextMenuItem>
                    <ContextMenuSeparator />
                    {moveTargets.length === 0 ? (
                      <ContextMenuItem disabled>
                        Aucun autre élément
                      </ContextMenuItem>
                    ) : (
                      moveTargets.map((target) => (
                        <ContextMenuItem
                          key={target.id}
                          inset
                          onSelect={(event) => {
                            event.preventDefault();
                            handleMoveNode(node.id, target.id);
                          }}
                        >
                          {"‣ ".repeat(target.depth)}
                          {target.label}
                        </ContextMenuItem>
                      ))
                    )}
                  </ContextMenuSubContent>
                </ContextMenuSub>
                <ContextMenuSeparator />
                <ContextMenuItem
                  inset
                  onSelect={(event) => {
                    event.preventDefault();
                    handleNoteToggle(node.id);
                  }}
                >
                  {expandedNotes.has(node.id)
                    ? "Masquer les infos"
                    : "Ajouter des infos"}
                </ContextMenuItem>
              </ContextMenuContent>
            </ContextMenu>
            {node.children.length > 0 && (
              <div className="space-y-2">
                {renderChecklist(node.children, depth + 1)}
              </div>
            )}
          </div>
        );
      });
    },
    [checklist, expandedNotes, handleMoveNode, handleNoteChange, handleNoteToggle, handleToggleNode]
  );

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 bg-black/50" />
        <DialogPrimitive.Content className="fixed left-1/2 top-1/2 z-50 h-[90vh] w-full max-w-5xl -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-lg border bg-background shadow-xl">
          <div className="flex h-full flex-col">
            <header className="border-b px-6 py-4">
              {card ? (
                <div className="space-y-1">
                  <div className="flex items-center gap-3 text-xs uppercase tracking-wide text-muted-foreground">
                    <span className="rounded bg-primary/10 px-2 py-1 text-primary">
                      {card.yaml?.type ?? "—"}
                    </span>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {card.id}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <input
                      type="text"
                      className="w-full rounded-md border px-3 py-2 text-lg font-semibold focus:outline-none focus:ring-2 focus:ring-primary"
                      placeholder="Titre de la carte"
                      value={title}
                      onChange={(event) => setTitle(event.target.value)}
                      disabled={!card}
                    />
                    <p className="font-mono text-xs text-muted-foreground">
                      {card.path}
                    </p>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Sélectionne une carte pour démarrer.
                </p>
              )}
            </header>

            <div className="flex-1 overflow-y-auto px-6 py-4">
              {error && (
                <p className="mb-4 rounded border border-destructive bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {error}
                </p>
              )}

              <div className="flex flex-col gap-6 lg:flex-row">
                <section className="flex-1 space-y-6">
                  <div>
                    <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                      Checklist
                    </h3>
                    <div className="mt-2 space-y-3">
                      {checklist.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                          Aucun élément pour l’instant.
                        </p>
                      ) : (
                        renderChecklist(checklist)
                      )}
                    </div>
                  </div>

                  <div className="rounded border bg-muted/20 p-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Ajouter une tâche
                    </p>
                    <form
                      className="mt-2 flex flex-col gap-2 sm:flex-row"
                      onSubmit={handleChecklistSubmit}
                    >
                      <input
                        type="text"
                        className="flex-1 rounded border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                        placeholder="Ex: Rédiger la doc"
                        value={newChecklistItem}
                        onChange={(event) => setNewChecklistItem(event.target.value)}
                        disabled={disabled}
                      />
                      <button
                        type="submit"
                        className="rounded bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
                        disabled={disabled}
                      >
                        Ajouter
                      </button>
                    </form>
                  </div>

                  {showDescriptionEditor && (
                    <div className="rounded border bg-muted/20 p-3">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Description complémentaire
                      </p>
                      <textarea
                        className="mt-2 min-h-[160px] w-full rounded border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                        placeholder="Ajoute du contexte général à la carte..."
                        value={extraNotes}
                        onChange={(event) => setExtraNotes(event.target.value)}
                      />
                    </div>
                  )}
                </section>

                <aside className="lg:w-72 lg:flex-shrink-0">
                  <div className="rounded border bg-muted/30 p-4">
                    <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                      Actions (style Trello)
                    </h3>
                    <div className="mt-3 flex flex-col gap-2">
                      <button
                        type="button"
                        className="rounded border bg-background px-3 py-2 text-sm font-medium transition hover:bg-muted"
                        disabled={disabled}
                        onClick={() => handleAddon("checklist")}
                      >
                        Ajouter une checklist
                      </button>
                      <button
                        type="button"
                        className="rounded border bg-background px-3 py-2 text-sm font-medium transition hover:bg-muted"
                        disabled={disabled}
                        onClick={() => handleAddon("meeting-notes")}
                      >
                        Ajouter des meeting notes
                      </button>
                      <button
                        type="button"
                        className="rounded border bg-background px-3 py-2 text-sm font-medium transition hover:bg-muted"
                        disabled={disabled}
                        onClick={() =>
                          setShowDescriptionEditor((prev) => !prev)
                        }
                      >
                        {showDescriptionEditor
                          ? "Masquer la description"
                          : "Ajouter un textarea"}
                      </button>
                      <button
                        type="button"
                        className="rounded border bg-background px-3 py-2 text-sm font-medium transition hover:bg-muted"
                        onClick={() => setShowMetadata((prev) => !prev)}
                      >
                        {showMetadata
                          ? "Masquer les métadonnées"
                          : "Afficher YAML / _sys"}
                      </button>
                    </div>
                  </div>

                  {showMetadata && (
                    <div className="mt-4 rounded border bg-muted/20 p-3">
                      <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        Métadonnées
                      </h4>
                      <pre className="mt-2 max-h-[240px] overflow-y-auto rounded border bg-background/70 px-3 py-2 text-xs">
                        {yamlInfo}
                      </pre>
                    </div>
                  )}
                </aside>
              </div>
            </div>

            <footer className="flex flex-col gap-2 border-t px-6 py-4 sm:flex-row sm:justify-end">
              <DialogPrimitive.Close asChild>
                <button
                  type="button"
                  className="rounded border px-4 py-2 text-sm"
                  onClick={() => onOpenChange(false)}
                >
                  Annuler
                </button>
              </DialogPrimitive.Close>
              <button
                type="button"
                className="rounded bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
                onClick={handleSave}
                disabled={disabled}
              >
                {isSaving ? "Enregistrement…" : "Enregistrer"}
              </button>
            </footer>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
