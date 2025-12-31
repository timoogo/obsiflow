"use client";

import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { ResourceListItem } from "@/lib/server/resources/resource-mentions";
import {
  getResourceRegistryEntryByKey,
  listResourceRegistryEntries,
  resolveTypeFromMention,
  type ResourceRegistryEntry,
  type ResourceType,
} from "@/lib/resources/resources.registry";
import type { MentionMatch } from "@/lib/resources/resource-mentions";
import { findAtMention } from "@/lib/resources/resource-mentions";

type MentionInput =
  | HTMLInputElement
  | HTMLTextAreaElement;

type MentionChangeEvent =
  | React.ChangeEvent<HTMLInputElement>
  | React.ChangeEvent<HTMLTextAreaElement>;

type MentionKeyEvent =
  | React.KeyboardEvent<HTMLInputElement>
  | React.KeyboardEvent<HTMLTextAreaElement>;

type MentionMouseEvent =
  | React.MouseEvent<HTMLInputElement>
  | React.MouseEvent<HTMLTextAreaElement>;

type UseResourceMentionInput = {
  value: string;
  onChange: (nextValue: string) => void;
  inputRef: React.RefObject<MentionInput>;
  projectId?: string;
  disabled?: boolean;
};

type MentionMode = "type" | "resource";

export type ResourceMentionState = {
  isOpen: boolean;
  popoverProps: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
  };
  mode: MentionMode;
  mention: MentionMatch | null;
  activeEntry: ResourceRegistryEntry | null;
  filteredTypes: ResourceRegistryEntry[];
  resources: ResourceListItem[];
  isLoading: boolean;
  commandValue: string;
  setCommandValue: (value: string) => void;
  resourceSearch: string;
  setResourceSearch: (value: string) => void;
  onChange: (event: MentionChangeEvent) => void;
  onKeyDown: (event: MentionKeyEvent) => void;
  onClick: (event: MentionMouseEvent) => void;
  onSelectType: (type: ResourceType) => void;
  onSelectResource: (id: string) => void;
  onCreateResource: () => void;
  createDialog: {
    open: boolean;
    type: ResourceType | null;
    initialTitle: string;
    onCancel: () => void;
    onSuccess: (resourceId: string) => void;
  };
};

const ARROW_KEYS = new Set(["ArrowDown", "ArrowUp"]);

function clampIndex(value: number, max: number) {
  if (max <= 0) return -1;
  if (value < 0) return 0;
  if (value >= max) return max - 1;
  return value;
}

export function useResourceMention({
  value,
  onChange,
  inputRef,
  projectId,
  disabled,
}: UseResourceMentionInput): ResourceMentionState {
  const registry = useMemo(() => listResourceRegistryEntries(), []);
  const [mention, setMention] = useState<MentionMatch | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [selectedType, setSelectedType] = useState<ResourceType | null>(null);
  const [modeOverride, setModeOverride] = useState<"type" | null>(null);
  const [resources, setResources] = useState<ResourceListItem[]>([]);
  const [resourceSearch, setResourceSearch] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [commandValue, setCommandValue] = useState("");
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [createDialogType, setCreateDialogType] =
    useState<ResourceType | null>(null);
  const [createDialogInitialTitle, setCreateDialogInitialTitle] = useState("");
  const lastQueryRef = useRef("");
  const mentionRef = useRef<MentionMatch | null>(null);

  useEffect(() => {
    mentionRef.current = mention;
  }, [mention]);

  const query = mention?.query ?? "";

  const resolvedType = useMemo(() => {
    if (modeOverride === "type") return null;
    return resolveTypeFromMention(query);
  }, [modeOverride, query]);

  const activeType = selectedType ?? resolvedType;

  const mode: MentionMode = activeType ? "resource" : "type";

  const activeEntry = useMemo(
    () => (activeType ? getResourceRegistryEntryByKey(activeType) : null),
    [activeType]
  );

  const filteredTypes = useMemo(() => {
    if (!query) return registry;
    const lowered = query.toLowerCase();
    return registry.filter((entry) => {
      return (
        entry.typeSingular.includes(lowered) ||
        entry.typePluralPath.includes(lowered) ||
        entry.label.toLowerCase().includes(lowered)
      );
    });
  }, [query, registry]);

  const commandItems = useMemo(() => {
    if (mode === "type") {
      return filteredTypes.map((entry) => `type:${entry.typeSingular}`);
    }
    if (!activeEntry) return [];
    return [
      `create:${activeEntry.typeSingular}`,
      ...resources.map((resource) => `resource:${resource.id}`),
    ];
  }, [mode, filteredTypes, activeEntry, resources]);

  useEffect(() => {
    if (!isOpen) return;
    if (!commandItems.length) {
      if (commandValue) {
        setCommandValue("");
      }
      return;
    }
    if (!commandItems.includes(commandValue)) {
      setCommandValue(commandItems[0]);
    }
  }, [commandItems, commandValue, isOpen]);

  const updateMention = useCallback(
    (nextValue: string, caret: number) => {
      if (disabled) return;
      const nextMention = findAtMention(nextValue, caret);
      setMention(nextMention);
      setIsOpen(Boolean(nextMention));
      if (!nextMention) {
        setSelectedType(null);
        setModeOverride(null);
        setCommandValue("");
        setResourceSearch("");
        setCreateDialogOpen(false);
        setCreateDialogType(null);
        setCreateDialogInitialTitle("");
      }
    },
    [disabled]
  );

  useEffect(() => {
    if (query !== lastQueryRef.current) {
      setModeOverride(null);
      setCommandValue("");
      if (selectedType) {
        setSelectedType(null);
      }
      lastQueryRef.current = query;
    }
  }, [query, selectedType]);

  useEffect(() => {
    if (!isOpen || !activeEntry) {
      setResources([]);
      setIsLoading(false);
      return;
    }

    const controller = new AbortController();
    const params = new URLSearchParams();
    params.set("type", activeEntry.typeSingular);
    if (resourceSearch.trim()) {
      params.set("q", resourceSearch.trim());
    }
    if (projectId) {
      params.set("projectId", projectId);
    }

    setIsLoading(true);
    fetch(`/api/obsiflow/resources/list?${params.toString()}`, {
      signal: controller.signal,
    })
      .then((response) => response.json())
      .then((payload) => {
        if (!payload?.ok) {
          setResources([]);
          return;
        }
        setResources(payload.resources ?? []);
      })
      .catch((error) => {
        if ((error as Error).name === "AbortError") return;
        setResources([]);
      })
      .finally(() => {
        setIsLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, [activeEntry, isOpen, projectId, resourceSearch]);

  const insertToken = useCallback(
    (id: string) => {
      const activeMention = mentionRef.current;
      const input = inputRef.current;
      if (!activeMention || !input) return;
      const token = `@[[${id}]]`;
      const nextValue =
        value.slice(0, activeMention.start) +
        token +
        value.slice(activeMention.end);
      onChange(nextValue);
      setIsOpen(false);
      setMention(null);
      setSelectedType(null);
      setModeOverride(null);
      setCommandValue("");
      setResourceSearch("");
      const caret = activeMention.start + token.length;
      requestAnimationFrame(() => {
        input.setSelectionRange(caret, caret);
      });
    },
    [inputRef, onChange, value]
  );

  const onSelectResource = useCallback(
    (id: string) => {
      insertToken(id);
    },
    [insertToken]
  );

  const onCreateResource = useCallback(() => {
    if (!activeEntry) return;
    setCreateDialogType(activeEntry.typeSingular);
    setCreateDialogInitialTitle(resourceSearch.trim());
    setCreateDialogOpen(true);
  }, [activeEntry, resourceSearch]);

  const handleCreateCancel = useCallback(() => {
    setCreateDialogOpen(false);
  }, []);

  const handleCreateSuccess = useCallback(
    (resourceId: string) => {
      insertToken(resourceId);
      setCreateDialogOpen(false);
    },
    [insertToken]
  );

  const onSelectType = useCallback((type: ResourceType) => {
    setSelectedType(type);
    setModeOverride(null);
    setResourceSearch("");
    setCommandValue("");
  }, []);

  const handleOpenChange = useCallback(
    (open: boolean) => {
      if (createDialogOpen) {
        setIsOpen(true);
        return;
      }
      if (!mention) {
        setIsOpen(false);
        return;
      }
      setIsOpen(open);
    },
    [createDialogOpen, mention]
  );

  const onChangeHandler = useCallback(
    (event: MentionChangeEvent) => {
      const nextValue = event.target.value;
      onChange(nextValue);
      updateMention(nextValue, event.target.selectionStart ?? nextValue.length);
    },
    [onChange, updateMention]
  );

  const onClickHandler = useCallback(
    (event: MentionMouseEvent) => {
      const input = event.currentTarget;
      updateMention(input.value, input.selectionStart ?? input.value.length);
    },
    [updateMention]
  );

  const handleArrowNavigation = useCallback(
    (direction: -1 | 1) => {
      if (commandItems.length === 0) return;
      const currentIndex = commandItems.indexOf(commandValue);
      const nextIndex = clampIndex(currentIndex + direction, commandItems.length);
      setCommandValue(commandItems[nextIndex] ?? "");
    },
    [commandItems, commandValue]
  );

  const handleEnterSelection = useCallback(() => {
    if (!commandValue || !commandItems.includes(commandValue)) {
      return;
    }
    if (commandValue.startsWith("type:")) {
      const type = commandValue.replace("type:", "") as ResourceType;
      onSelectType(type);
      return;
    }
    if (commandValue.startsWith("resource:")) {
      const id = commandValue.replace("resource:", "");
      onSelectResource(id);
      return;
    }
    if (commandValue.startsWith("create:")) {
      onCreateResource();
    }
  }, [
    commandItems,
    commandValue,
    onCreateResource,
    onSelectResource,
    onSelectType,
  ]);

  const onKeyDownHandler = useCallback(
    (event: MentionKeyEvent) => {
      if (disabled) return;
      if (isOpen) {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          if (mode === "resource" && mention) {
            setModeOverride("type");
            setSelectedType(null);
            setCommandValue("");
            setResourceSearch("");
            return;
          }
          setIsOpen(false);
          return;
        }
        if (event.key === "Enter") {
          handleEnterSelection();
          if (commandValue) {
            event.preventDefault();
            event.stopPropagation();
          }
          return;
        }
        if (event.key === "ArrowDown") {
          event.preventDefault();
          handleArrowNavigation(1);
          return;
        }
        if (event.key === "ArrowUp") {
          event.preventDefault();
          handleArrowNavigation(-1);
          return;
        }
        if (ARROW_KEYS.has(event.key)) {
          return;
        }
      }
      requestAnimationFrame(() => {
        const input = inputRef.current;
        if (!input) return;
        updateMention(input.value, input.selectionStart ?? input.value.length);
      });
    },
    [
      commandValue,
      disabled,
      handleArrowNavigation,
      handleEnterSelection,
      inputRef,
      isOpen,
      mention,
      mode,
      updateMention,
    ]
  );

  return {
    isOpen,
    popoverProps: {
      open: isOpen,
      onOpenChange: handleOpenChange,
    },
    mode,
    mention,
    activeEntry,
    filteredTypes,
    resources,
    isLoading,
    commandValue,
    setCommandValue,
    resourceSearch,
    setResourceSearch,
    onChange: onChangeHandler,
    onKeyDown: onKeyDownHandler,
    onClick: onClickHandler,
    onSelectType,
    onSelectResource,
    onCreateResource,
    createDialog: {
      open: createDialogOpen,
      type: createDialogType,
      initialTitle: createDialogInitialTitle,
      onCancel: handleCreateCancel,
      onSuccess: handleCreateSuccess,
    },
  };
}
