"use client";

import * as React from "react";
import { ChevronsUpDown, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export type PathSuggestion = {
  value: string;
  label?: string;
  tag?: string;
  description?: string;
};

type PathValidationState =
  | { status: "idle" }
  | { status: "checking" }
  | { status: "valid"; gitRepo?: boolean }
  | { status: "invalid"; reason?: string };

type PathComboboxProps = {
  value: string;
  onChange: (value: string) => void;
  suggestions?: PathSuggestion[];
  placeholder?: string;
  kind?: "directory" | "file";
  inputId?: string;
  name?: string;
  disabled?: boolean;
  className?: string;
};

const REASON_MESSAGES: Record<string, string> = {
  not_found: "Chemin introuvable.",
  not_directory: "Ce chemin n'est pas un dossier.",
  not_file: "Ce chemin n'est pas un fichier.",
  not_accessible: "Accès refusé.",
  invalid_input: "Chemin invalide.",
  server_error: "Validation impossible.",
};

export function PathCombobox({
  value,
  onChange,
  suggestions = [],
  placeholder,
  kind = "directory",
  inputId,
  name,
  disabled,
  className,
}: PathComboboxProps) {
  const [open, setOpen] = React.useState(false);
  const [validation, setValidation] = React.useState<PathValidationState>({
    status: "idle",
  });
  const controllerRef = React.useRef<AbortController | null>(null);

  React.useEffect(() => {
    const trimmed = value.trim();
    controllerRef.current?.abort();
    if (!trimmed) {
      setValidation({ status: "idle" });
      return;
    }
    const controller = new AbortController();
    controllerRef.current = controller;
    setValidation({ status: "checking" });
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch("/api/fs/validate-path", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ path: trimmed, kind }),
          signal: controller.signal,
        });
        const payload = await response.json().catch(() => null);
        if (!payload) {
          setValidation({ status: "invalid", reason: "server_error" });
          return;
        }
        if (payload.ok) {
          setValidation({
            status: "valid",
            gitRepo: Boolean(payload.gitRepo),
          });
          return;
        }
        const fallbackReason =
          typeof payload.reason === "string"
            ? payload.reason
            : response.ok
              ? "not_accessible"
              : "server_error";
        setValidation({
          status: "invalid",
          reason: fallbackReason,
        });
      } catch (error) {
        if ((error as Error).name === "AbortError") {
          return;
        }
        setValidation({ status: "invalid", reason: "server_error" });
      }
    }, 500);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [value, kind]);

  React.useEffect(() => {
    return () => {
      controllerRef.current?.abort();
    };
  }, []);

  const validationMessage =
    validation.status === "invalid" && validation.reason
      ? REASON_MESSAGES[validation.reason] ?? REASON_MESSAGES.server_error
      : null;

  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="flex items-center gap-2">
        <Input
          id={inputId}
          name={name}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          spellCheck={false}
          autoComplete="off"
          className="font-mono text-xs sm:text-sm"
          disabled={disabled}
        />
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="whitespace-nowrap"
              disabled={suggestions.length === 0}
            >
              Suggestions
              <ChevronsUpDown className="ml-2 h-4 w-4 opacity-60" />
            </Button>
          </PopoverTrigger>
          <PopoverContent
            className="p-0 w-[320px]"
            align="end"
            sideOffset={8}
            data-obsiflow-editing="true"
          >
            <Command>
              <CommandInput
                placeholder="Filtrer un chemin connu..."
              />
              <CommandList>
                <CommandEmpty>Aucune suggestion disponible</CommandEmpty>
                <CommandGroup heading="Chemins connus">
                  {suggestions.map((suggestion, index) => {
                    const isSelected = suggestion.value === value;
                    return (
                      <CommandItem
                        key={`${suggestion.value}-${suggestion.tag ?? "path"}-${index}`}
                        onSelect={() => {
                          onChange(suggestion.value);
                          setOpen(false);
                        }}
                      >
                        <div className="flex flex-col">
                          <span className="text-sm">{suggestion.value}</span>
                          {(suggestion.label || suggestion.description) && (
                            <span className="text-[11px] text-slate-500">
                              {suggestion.label ?? suggestion.description}
                            </span>
                          )}
                        </div>
                        {suggestion.tag && (
                          <Badge
                            variant="secondary"
                            className="ml-auto text-[10px] uppercase"
                          >
                            {suggestion.tag}
                          </Badge>
                        )}
                        {isSelected && (
                          <span className="ml-2 text-xs text-emerald-600">
                            Sélectionné
                          </span>
                        )}
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
      </div>

      {validation.status === "checking" && (
        <p className="flex items-center gap-2 text-[11px] text-slate-500">
          <Loader2 className="h-3 w-3 animate-spin" />
          Vérification du chemin...
        </p>
      )}

      {validation.status === "valid" && (
        <p className="flex items-center gap-2 text-[11px] text-emerald-600">
          <span className="inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
          Chemin valide
          {validation.gitRepo && (
            <Badge
              variant="outline"
              className="border-emerald-500/60 text-[10px] uppercase text-emerald-700"
            >
              Repo Git
            </Badge>
          )}
        </p>
      )}

      {validation.status === "invalid" && (
        <p className="text-[11px] text-rose-600">
          {validationMessage ?? REASON_MESSAGES.server_error}
        </p>
      )}
    </div>
  );
}
