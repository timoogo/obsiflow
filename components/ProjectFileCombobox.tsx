"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  CheckIcon,
  ChevronsUpDownIcon,
  Loader2Icon,
  XIcon,
} from "lucide-react";
import type { KeyboardEvent } from "react";

const DEFAULT_PLACEHOLDER = "@components/theme-toggle.tsx";
const FETCH_LIMIT = 50;
const FETCH_DEBOUNCE_MS = 200;

export type FileRole = "route" | "component" | "hook" | "page" | "layout";

type FileEntry = {
  path: string;
  category: FileRole;
};

type RawFileEntry = {
  path: string;
};

type ParsedQuery = {
  role: FileRole | null;
  needle: string;
};

const FILTER_REGEX = /^(r|route|c|component|h|hook|p|page|l|layout):\s*(.*)$/i;

const FILTER_PREFIX_TO_ROLE: Record<string, FileRole> = {
  r: "route",
  route: "route",
  c: "component",
  component: "component",
  h: "hook",
  hook: "hook",
  p: "page",
  page: "page",
  l: "layout",
  layout: "layout",
};

const ROLE_BADGE_TEXT: Record<FileRole, string> = {
  route: "ROUTE",
  component: "COMP",
  hook: "HOOK",
  page: "PAGE",
  layout: "LAYOUT",
};

const ROLE_GROUP_TITLES: Record<FileRole, string> = {
  route: "Routes",
  component: "Composants",
  hook: "Hooks",
  page: "Pages",
  layout: "Layouts",
};

const ROLE_FILTER_LABELS: Record<FileRole, string> = {
  route: "Route",
  component: "Composant",
  hook: "Hook",
  page: "Page",
  layout: "Layout",
};

const ROLE_RENDER_ORDER: FileRole[] = [
  "route",
  "page",
  "layout",
  "component",
  "hook",
];

export function getCategory(path: string): FileRole {
  const normalizedPath = path.replace(/^@\/?/, "");
  const lowerPath = normalizedPath.toLowerCase();
  const fileName = lowerPath.slice(lowerPath.lastIndexOf("/") + 1);

  if (lowerPath.endsWith("/route.ts") || fileName === "route.ts") {
    return "route";
  }

  if (lowerPath.endsWith("/page.tsx") || fileName === "page.tsx") {
    return "page";
  }

  if (lowerPath.endsWith("/layout.tsx") || fileName === "layout.tsx") {
    return "layout";
  }

  if (
    lowerPath.includes("/hooks/") ||
    lowerPath.startsWith("hooks/") ||
    (fileName.startsWith("use") &&
      (fileName.endsWith(".ts") || fileName.endsWith(".tsx")))
  ) {
    return "hook";
  }

  if (
    lowerPath.includes("/components/") ||
    lowerPath.startsWith("components/") ||
    lowerPath.includes("/component/")
  ) {
    return "component";
  }

  return "component";
}

function parseQuery(value: string): ParsedQuery {
  const match = value.match(FILTER_REGEX);
  if (!match) {
    return { role: null, needle: value };
  }

  const role = FILTER_PREFIX_TO_ROLE[match[1]!.toLowerCase()] ?? null;
  return {
    role,
    needle: match[2] ?? "",
  };
}

function removeFilterPrefix(value: string): string {
  const parsed = parseQuery(value);
  if (!parsed.role) {
    return value;
  }
  return parsed.needle;
}

type ProjectFileComboboxProps = {
  projectId: string;
  value: string | null;
  onChange: (next: string) => void;
  placeholder?: string;
  disabled?: boolean;
  id?: string;
};

export function ProjectFileCombobox({
  projectId,
  value,
  onChange,
  placeholder = DEFAULT_PLACEHOLDER,
  disabled,
  id,
}: ProjectFileComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<FileEntry[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fetchCounterRef = useRef(0);

  const triggerLabel = value && value.trim().length > 0 ? value : null;
  const { role: activeRoleFilter, needle } = useMemo(
    () => parseQuery(query),
    [query],
  );

  const fetchFiles = useCallback(async (needle: string) => {
    const requestId = ++fetchCounterRef.current;
    setIsLoading(true);
    setError(null);

    try {
      const trimmedProjectId = projectId.trim();
      if (!trimmedProjectId) {
        if (fetchCounterRef.current === requestId) {
          setItems([]);
          setError("projectId manquant.");
          setIsLoading(false);
        }
        return;
      }

      const params = new URLSearchParams();
      if (needle.trim().length > 0) {
        params.set("query", needle.trim());
      }
      params.set("limit", FETCH_LIMIT.toString());
      params.set("projectId", trimmedProjectId);

      const response = await fetch(
        `/api/obsiflow/context-files/files?${params.toString()}`,
      );

      let payload: { files?: RawFileEntry[]; error?: string } | null = null;
      try {
        payload = await response.json();
      } catch (parseError) {
        payload = null;
      }

      if (!response.ok) {
        const message =
          (payload && typeof payload.error === "string"
            ? payload.error
            : "Impossible de charger les fichiers.") ||
          "Impossible de charger les fichiers.";
        throw new Error(message);
      }

      if (fetchCounterRef.current === requestId) {
        const nextItems = (payload?.files ?? []).map((entry) => ({
          path: entry.path,
          category: getCategory(entry.path),
        }));
        setItems(nextItems);
      }
    } catch (err) {
      if (fetchCounterRef.current === requestId) {
        setItems([]);
        const message =
          err instanceof Error
            ? err.message
            : "Impossible de charger les fichiers.";
        setError(message);
      }
    } finally {
      if (fetchCounterRef.current === requestId) {
        setIsLoading(false);
      }
    }
  }, [projectId]);

  useEffect(() => {
    const trimmedProjectId = projectId?.trim();
    if (!trimmedProjectId) {
      setItems([]);
      setError("projectId manquant.");
    } else {
      setError((previous) =>
        previous === "projectId manquant." ? null : previous
      );
    }
  }, [projectId]);

  useEffect(() => {
    if (!open) {
      return;
    }

    setQuery("");
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }

    const handler = setTimeout(() => {
      fetchFiles(needle);
    }, FETCH_DEBOUNCE_MS);

    return () => clearTimeout(handler);
  }, [open, needle, fetchFiles]);

  const handleSelect = useCallback(
    (path: string) => {
      onChange(path);
      setOpen(false);
    },
    [onChange],
  );

  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (disabled && nextOpen) {
        return;
      }
      setOpen(nextOpen);
    },
    [disabled],
  );

  const filteredItems = useMemo(() => {
    if (!activeRoleFilter) {
      return items;
    }
    return items.filter((item) => item.category === activeRoleFilter);
  }, [items, activeRoleFilter]);

  const groupedItems = useMemo(() => {
    const map = new Map<FileRole, FileEntry[]>();
    filteredItems.forEach((item) => {
      const bucket = map.get(item.category);
      if (bucket) {
        bucket.push(item);
      } else {
        map.set(item.category, [item]);
      }
    });

    const rolesToRender = activeRoleFilter ? [activeRoleFilter] : ROLE_RENDER_ORDER;
    return rolesToRender
      .map((role) => ({ role, items: map.get(role) ?? [] }))
      .filter((group) => group.items.length > 0);
  }, [filteredItems, activeRoleFilter]);

  const hasItems = groupedItems.length > 0;

  const handleClearFilter = useCallback(() => {
    setQuery((prev) => removeFilterPrefix(prev));
  }, []);

  const handleInputKeyDown = useCallback(
    (event: KeyboardEvent<HTMLInputElement>) => {
      if (!activeRoleFilter) {
        return;
      }

      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setQuery((prev) => removeFilterPrefix(prev));
      }
    },
    [activeRoleFilter],
  );

  const activeFilterLabel = activeRoleFilter
    ? ROLE_FILTER_LABELS[activeRoleFilter]
    : null;

  const handleTriggerKeyDownCapture = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>) => {
      if (event.key === "Backspace" || event.key === "Delete") {
        event.stopPropagation();
      }
    },
    []
  );

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          role="combobox"
          aria-expanded={open}
          id={id}
          className="inline-flex w-full items-center justify-between rounded border px-3 py-1 text-left text-sm focus:outline-none focus:ring-2 focus:ring-primary disabled:cursor-not-allowed disabled:opacity-50"
          disabled={disabled}
          data-project-file-combobox="true"
          onKeyDownCapture={handleTriggerKeyDownCapture}
        >
          <span
            className={cn(
              "truncate",
              triggerLabel ? "text-foreground" : "text-muted-foreground",
            )}
          >
            {triggerLabel ?? placeholder}
          </span>
          <ChevronsUpDownIcon className="ml-2 h-4 w-4 shrink-0 text-muted-foreground" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        className="w-[var(--radix-popover-trigger-width)] p-0"
        data-project-file-combobox="true"
        data-obsiflow-editing="true"
      >
        <Command shouldFilter={false}>
          <CommandInput
            data-project-file-combobox="true"
            data-obsiflow-editing="true"
            value={query}
            onValueChange={setQuery}
            placeholder="Recherche un fichier..."
            autoFocus
            onKeyDown={handleInputKeyDown}
          />
          {activeRoleFilter && (
            <div className="flex items-center justify-between border-b px-3 py-2 text-xs">
              <div className="flex items-center gap-2 text-muted-foreground">
                <span>Filtre :</span>
                <Badge
                  variant="secondary"
                  className="text-[10px] font-semibold uppercase tracking-wide"
                >
                  {ROLE_BADGE_TEXT[activeRoleFilter]}
                </Badge>
                <span className="text-foreground">{activeFilterLabel}</span>
              </div>
              <button
                type="button"
                onClick={handleClearFilter}
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-muted-foreground transition hover:text-foreground"
                aria-label="Effacer le filtre"
              >
                <XIcon className="h-3.5 w-3.5" />
                <span>Retirer</span>
              </button>
            </div>
          )}
          <CommandList>
            {isLoading && (
              <div className="flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground">
                <Loader2Icon className="h-4 w-4 animate-spin" />
                Chargement…
              </div>
            )}

            {!isLoading && error && (
              <div className="px-3 py-2 text-sm text-destructive">
                {error}
              </div>
            )}

            {!isLoading && !error && !hasItems && (
              <CommandEmpty>Aucun fichier trouvé</CommandEmpty>
            )}

            {!isLoading && !error &&
              groupedItems.map((group) => (
                <CommandGroup
                  key={group.role}
                  heading={ROLE_GROUP_TITLES[group.role]}
                >
                  {group.items.map((item) => (
                    <CommandItem
                      key={item.path}
                      value={item.path}
                      onSelect={() => handleSelect(item.path)}
                    >
                      <CheckIcon
                        className={cn(
                          "mr-2 h-4 w-4",
                          value === item.path ? "opacity-100" : "opacity-0",
                        )}
                      />
                      <div className="flex w-full items-center gap-2">
                        <span className="flex-1 truncate font-mono text-xs">
                          {item.path}
                        </span>
                        <Badge
                          variant="secondary"
                          className="ml-2 shrink-0 text-[10px] font-semibold uppercase tracking-wide"
                        >
                          {ROLE_BADGE_TEXT[item.category]}
                        </Badge>
                      </div>
                    </CommandItem>
                  ))}
                </CommandGroup>
              ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
