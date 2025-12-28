"use client";

import React from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label, Separator } from "@radix-ui/react-context-menu";
import { ScrollArea } from "@radix-ui/react-scroll-area";
import { Copy } from "lucide-react";
import { HOME_OPEN_BOARD_PICKER_EVENT, HOME_OPEN_WORKSPACE_EVENT } from "@/command/command.home.dialogs";
import { useCommandCenterStore } from "@/store/command-center.store";
import type { ResolvedWorkspace } from "@/lib/workspaces/types";
import { PathCombobox, type PathSuggestion } from "@/components/PathCombobox";

type Workspace = ResolvedWorkspace;

const BOARD_LINK_PARAM = "projectId";
type HomePageClientProps = {
  workspaces: Workspace[];
};

function resolveWorkspaceLabel(workspace: Workspace): string {
  return (
    workspace.label ||
    workspace.projectId ||
    workspace.id ||
    "Board sans nom"
  );
}

function resolveWorkspaceDescription(workspace: Workspace): string {
  if (workspace.description) return workspace.description;
  const repo = workspace.repo?.rootPath;
  const vaultRoot = workspace.vault?.rootPath ?? workspace.vault?.resolvedRootPath;
  const vaultSettings =
    workspace.vault?.settingsPath ?? workspace.vault?.resolvedSettingsPath;
  if (repo && vaultRoot) {
    return `${repo} · ${vaultRoot}`;
  }
  if (repo && vaultSettings) {
    return `${repo} · ${vaultSettings}`;
  }
  if (vaultRoot) return vaultRoot;
  if (repo) return repo;
  if (vaultSettings) return vaultSettings;
  return "Aucun détail configuré dans workspaces.json";
}

function resolveWorkspaceHref(workspace: Workspace): string {
  if (!workspace.id) return "/board";
  const value = workspace.id;
return `/board?projectId=${encodeURIComponent(value)}`;
}

function deriveDirectoryFromFilePath(filePath?: string): string | null {
  if (!filePath) return null;
  const normalized = filePath.replace(/\\/g, "/");
  const lastSlash = normalized.lastIndexOf("/");
  if (lastSlash <= 0) {
    return null;
  }
  return normalized.slice(0, lastSlash);
}

function buildPathSuggestions(workspaces: Workspace[] = []): {
  repoSuggestions: PathSuggestion[];
  vaultSuggestions: PathSuggestion[];
} {
  const repoMap = new Map<string, PathSuggestion>();
  const vaultMap = new Map<string, PathSuggestion>();

  for (const workspace of workspaces) {
    const sourceLabel = resolveWorkspaceLabel(workspace);
    const repoRoot = workspace.repo?.rootPath ?? "";
    if (repoRoot && !repoMap.has(repoRoot)) {
      repoMap.set(repoRoot, {
        value: repoRoot,
        label: sourceLabel,
        tag: "repo.rootPath",
      });
    }

    const explicitVaultRoot = workspace.vault?.rootPath ?? "";
    if (explicitVaultRoot && !vaultMap.has(explicitVaultRoot)) {
      vaultMap.set(explicitVaultRoot, {
        value: explicitVaultRoot,
        label: sourceLabel,
        tag: "vault.rootPath",
      });
    }

    const resolvedVaultRoot = workspace.vault?.resolvedRootPath ?? "";
    if (resolvedVaultRoot && !vaultMap.has(resolvedVaultRoot)) {
      vaultMap.set(resolvedVaultRoot, {
        value: resolvedVaultRoot,
        label: sourceLabel,
        tag: "vault.rootPath",
      });
    }

    const settingsPath =
      workspace.vault?.settingsPath ?? workspace.vault?.resolvedSettingsPath ?? "";
    const derivedRoot = deriveDirectoryFromFilePath(settingsPath);
    if (derivedRoot && !vaultMap.has(derivedRoot)) {
      vaultMap.set(derivedRoot, {
        value: derivedRoot,
        label: sourceLabel,
        tag: "vault.settingsPath",
      });
    }
  }

  return {
    repoSuggestions: Array.from(repoMap.values()),
    vaultSuggestions: Array.from(vaultMap.values()),
  };
}

const hasIncompleteRepo = (workspace: Workspace): boolean =>
  !workspace.repo?.rootPath;

const hasIncompleteVault = (workspace: Workspace): boolean =>
  !workspace.vault?.resolvedSettingsPath;

export default function HomePageClient({ workspaces }: HomePageClientProps) {
  const setHomeScope = useCommandCenterStore((state) => state.setHomeScope);
  const [isBoardPickerOpen, setIsBoardPickerOpen] = React.useState(false);
  const [isWorkspaceDialogOpen, setIsWorkspaceDialogOpen] = React.useState(false);
  const boards = React.useMemo(
    () => (Array.isArray(workspaces) ? workspaces : []),
    [workspaces]
  );
  const hasBoards = boards.length > 0;

  React.useEffect(() => {
    setHomeScope();
  }, [setHomeScope]);

  React.useEffect(() => {
    const handleOpenBoardPicker = () => setIsBoardPickerOpen(true);
    const handleOpenWorkspaceDialog = () => setIsWorkspaceDialogOpen(true);

    window.addEventListener(HOME_OPEN_BOARD_PICKER_EVENT, handleOpenBoardPicker);
    window.addEventListener(HOME_OPEN_WORKSPACE_EVENT, handleOpenWorkspaceDialog);

    return () => {
      window.removeEventListener(HOME_OPEN_BOARD_PICKER_EVENT, handleOpenBoardPicker);
      window.removeEventListener(HOME_OPEN_WORKSPACE_EVENT, handleOpenWorkspaceDialog);
    };
  }, []);

  return (
    <div className="relative min-h-screen">
      <main className=" mt-8 min-h-screen bg-gradient-to-b from-slate-50 via-white to-slate-100 text-slate-900 transition-colors dark:from-slate-950 dark:via-slate-950/90 dark:to-slate-900 dark:text-slate-50">
      <div className="mx-auto max-w-5xl ~px-4/8 ~py-6/10 space-y-8 rounded-[32px] border border-white/50 bg-white/80 shadow-[0_20px_80px_rgba(15,23,42,0.15)] backdrop-blur-lg transition-colors dark:border-white/10 dark:bg-slate-950/40">
        <Header />

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
          <section className="space-y-4" id="workspaces-list">
            <div className="flex items-center justify-between gap-2">
              <h2 className="p-4 text-sm font-semibold text-slate-900 dark:text-slate-100">
                Boards existants
              </h2>
              {hasBoards && (
                <Badge
                  variant="outline"
                  className="border-emerald-200 bg-emerald-50/80 text-[11px] text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-950/40 dark:text-emerald-200"
                >
                  {boards.length} configuré{boards.length > 1 ? "s" : ""}
                </Badge>
              )}
            </div>

            {!hasBoards && (
              <Card className="px-4 ml-8 border border-emerald-100 bg-gradient-to-br from-white to-emerald-50/70 text-slate-600 shadow-inner dark:border-emerald-500/30 dark:from-slate-900 dark:to-slate-900/40 dark:text-slate-300">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm text-slate-900 dark:text-slate-100">
                    Aucun workspace détecté
                  </CardTitle>
                  <CardDescription className="text-xs text-slate-600 dark:text-slate-400">
                    Ajoute au moins un objet dans{" "}
                    <code className="rounded bg-slate-200/70 px-1 py-0.5 text-[11px] text-slate-800 dark:bg-slate-800/60 dark:text-slate-100">
                      workspaces.json
                    </code>{" "}
                    avec un <code className="text-[11px]">id</code> ou un{" "}
                    <code className="text-[11px]">projectId</code>.
                  </CardDescription>
                </CardHeader>
              </Card>
            )}

            {hasBoards && (
              <div className="px-4 space-y-3">
                {boards.map((workspace) => {
                  const label = resolveWorkspaceLabel(workspace);
                  const description = resolveWorkspaceDescription(workspace);
                  const href = resolveWorkspaceHref(workspace);

                  return (
                    <a
                      key={workspace.id || workspace.projectId || label}
                      href={href}
                      className="block"
                    >
                      <Card className="group border border-slate-200/80 bg-gradient-to-br from-white to-slate-100/70 shadow-lg transition-all hover:-translate-y-0.5 hover:border-emerald-400/70 hover:shadow-xl dark:border-slate-800 dark:from-slate-900 dark:to-slate-900/40">
                        <CardHeader className="pb-2">
                          <div className="flex items-start justify-between gap-3">
                            <div className="space-y-1">
                              <div className="flex items-center gap-2">
                                <span className="inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(16,185,129,0.5)]" />
                                <CardTitle className="text-sm text-slate-900 sm:text-base dark:text-slate-50">
                                  {label}
                                </CardTitle>
                              </div>
                              <CardDescription className="text-xs text-slate-600 sm:text-sm dark:text-slate-400 line-clamp-2">
                                {description}
                              </CardDescription>
                              {(hasIncompleteRepo(workspace) ||
                                hasIncompleteVault(workspace)) && (
                                <p className="text-[11px] text-amber-600 dark:text-amber-400">
                                  Configuration incomplète (
                                  {[
                                    hasIncompleteRepo(workspace)
                                      ? "repo.rootPath"
                                      : null,
                                    hasIncompleteVault(workspace)
                                      ? "vault.settingsPath/rootPath"
                                      : null,
                                  ]
                                    .filter(Boolean)
                                    .join(", ")}
                                  )
                                </p>
                              )}
                            </div>
                            <div className="flex flex-col items-end gap-1">
                              <Button
                                asChild
                                variant="outline"
                                size="sm"
                                className="border border-emerald-400/50 bg-emerald-500/10 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-500/20 hover:text-emerald-900 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-100"
                              >
                                <span>Ouvrir le board</span>
                              </Button>
                              <span className="text-lg leading-none text-slate-400 transition-colors group-hover:text-emerald-400">
                                →
                              </span>
                            </div>
                          </div>
                        </CardHeader>
                        <CardFooter className="pt-0">
                          <div className="flex flex-wrap gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                            {(workspace.projectId || workspace.id) && (
                              <Badge
                                variant="outline"
                                className="border-slate-200 bg-white/60 text-[11px] font-normal text-slate-600 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-200"
                              >
                                projectId:{" "}
                                <span className="ml-1 text-slate-900 dark:text-slate-100">
                                  {workspace.projectId || workspace.id}
                                </span>
                              </Badge>
                            )}
                          </div>
                        </CardFooter>
                      </Card>
                    </a>
                  );
                })}
              </div>
            )}
          </section>

          <section className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Ajouter un projet
              </h2>
            </div>

            <Card className="border border-slate-200/80 bg-white/90 shadow-xl dark:border-slate-800 dark:bg-slate-900/70">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm text-slate-900 dark:text-slate-100">
                  Déclarer un nouveau workspace
                </CardTitle>
                <CardDescription className="text-xs text-slate-600 dark:text-slate-400">
                  Remplis les identifiants côté code et le lien vers ton vault : l’entrée est écrite automatiquement dans{" "}
                  <code className="text-[11px]">workspaces.json</code>. Le JSON en bas sert d’aperçu.
                </CardDescription>
              </CardHeader>
              <Separator className="bg-slate-200 dark:bg-slate-800" />
              <CardContent className="pt-4 space-y-4">
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Utilise l’assistant pour déclarer un workspace via un parcours guidé. Chaque étape vérifie les champs requis avant de passer à la suivante.
                </p>
                <div className="flex flex-wrap gap-3">
                  <Button
                    onClick={() => setIsWorkspaceDialogOpen(true)}
                    className="bg-gradient-to-r from-emerald-500 to-teal-500 px-4 text-sm font-semibold text-white shadow-lg hover:from-emerald-500 hover:to-emerald-400 dark:from-emerald-400 dark:to-teal-400"
                  >
                    Lancer l’assistant
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => setIsBoardPickerOpen(true)}
                    className="text-sm"
                  >
                    Voir les boards existants
                  </Button>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  L’assistant écrit toujours dans <code className="text-[11px]">workspaces.json</code> et réutilise les suggestions de chemins déjà déclarées.
                </p>
              </CardContent>
            </Card>
          </section>
        </div>
      </div>
      </main>
      <BoardPickerDialog open={isBoardPickerOpen} onOpenChange={setIsBoardPickerOpen} boards={boards} />
      <NewWorkspaceWizardDialog
        open={isWorkspaceDialogOpen}
        onOpenChange={setIsWorkspaceDialogOpen}
        workspaces={boards}
      />
    </div>
  );
}

function Header() {
  return (
    <div className="p-4 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-200 bg-gradient-to-br from-emerald-400 to-teal-500 text-sm font-semibold uppercase tracking-tight text-white shadow-lg dark:border-emerald-500/40">
          OF
        </div>
        <div>
          <h1 className="text-lg sm:text-xl font-semibold tracking-tight">
            Obsiflow
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Choisis un board ou déclare un nouveau projet Obsidian.
          </p>
        </div>
      </div>
      <Button asChild variant="outline" size="sm">
        <Link href="/resources/dates">Resources</Link>
      </Button>
    </div>
  );
}

type BoardPickerDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  boards: Workspace[];
};

function BoardPickerDialog({ open, onOpenChange, boards }: BoardPickerDialogProps) {
  const hasBoards = boards.length > 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Ouvrir un board</DialogTitle>
          <DialogDescription>Choisis un board déclaré dans ton fichier workspaces.json.</DialogDescription>
        </DialogHeader>
        {!hasBoards && (
          <p className="text-sm text-slate-500">
            Aucun board déclaré pour le moment. Ajoute un objet dans <code>workspaces.json</code>.
          </p>
        )}
        {hasBoards && (
          <div className="space-y-3">
            {boards.map((workspace) => {
              const label = resolveWorkspaceLabel(workspace);
              const description = resolveWorkspaceDescription(workspace);
              const href = resolveWorkspaceHref(workspace);
              const incompleteFields = [
                hasIncompleteRepo(workspace) ? "repo.rootPath" : null,
                hasIncompleteVault(workspace) ? "vault.settingsPath/rootPath" : null,
              ].filter(Boolean);
              return (
                <a
                  key={workspace.id || workspace.projectId || label}
                  href={href}
                  className="block rounded-lg border border-slate-200/70 bg-white/80 p-3 transition hover:border-emerald-400 hover:bg-emerald-50/60 dark:border-slate-700 dark:bg-slate-900/40 dark:hover:border-emerald-400/50 dark:hover:bg-slate-900/70"
                >
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-50">{label}</p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{description}</p>
                  {incompleteFields.length > 0 && (
                    <p className="text-[11px] text-amber-600 dark:text-amber-400">
                      Incomplet: {incompleteFields.join(", ")}
                    </p>
                  )}
                </a>
              );
            })}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

type NewWorkspaceWizardDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaces: Workspace[];
};

type WizardFormState = {
  id: string;
  label: string;
  description: string;
  repoRootPath: string;
  vaultMode: "rootPath" | "settingsPath";
  vaultRootPath: string;
  vaultSettingsPath: string;
};

type WizardFieldErrors = Partial<
  Pick<
    WizardFormState,
    "id" | "repoRootPath" | "vaultRootPath" | "vaultSettingsPath"
  >
>;

const WIZARD_INITIAL_STATE: WizardFormState = {
  id: "",
  label: "",
  description: "",
  repoRootPath: "",
  vaultMode: "rootPath",
  vaultRootPath: "",
  vaultSettingsPath: "",
};

const NEW_WORKSPACE_STEPS = [
  {
    title: "Identité",
    description: "Définis l’id utilisé dans l’URL du board.",
  },
  {
    title: "Dépôt",
    description: "Associe ton repository Git.",
  },
  {
    title: "Vault",
    description: "Choisis la configuration vault.",
  },
  {
    title: "Récap",
    description: "Vérifie avant création.",
  },
  {
    title: "Succès",
    description: "Workspace ajouté.",
  },
];

function NewWorkspaceWizardDialog({
  open,
  onOpenChange,
  workspaces,
}: NewWorkspaceWizardDialogProps) {
  const safeWorkspaces = React.useMemo(
    () => (Array.isArray(workspaces) ? workspaces : []),
    [workspaces]
  );
  const { repoSuggestions, vaultSuggestions } = React.useMemo(
    () => buildPathSuggestions(safeWorkspaces),
    [safeWorkspaces]
  );
  const [currentStep, setCurrentStep] = React.useState(0);
  const [formState, setFormState] = React.useState<WizardFormState>(WIZARD_INITIAL_STATE);
  const [fieldErrors, setFieldErrors] = React.useState<WizardFieldErrors>({});
  const [showStepErrors, setShowStepErrors] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [creationError, setCreationError] = React.useState("");
  const [resultSnippet, setResultSnippet] = React.useState("");
  const [copiedPreview, setCopiedPreview] = React.useState(false);
  const [copiedResult, setCopiedResult] = React.useState(false);
  const [createdWorkspaceId, setCreatedWorkspaceId] = React.useState<string | null>(null);
  const repoPathId = React.useId();
  const vaultPathId = React.useId();

  const previewPayload = React.useMemo(
    () => JSON.stringify(buildWorkspacePayload(formState), null, 2),
    [formState]
  );

  const validateStep = React.useCallback(
    (stepIndex: number, state: WizardFormState) => {
      const errors: WizardFieldErrors = {};
      const trimmedId = state.id.trim();
      const trimmedRepoRoot = state.repoRootPath.trim();
      const trimmedVaultRoot = state.vaultRootPath.trim();
      const trimmedVaultSettings = state.vaultSettingsPath.trim();

      if (stepIndex === 0 && !trimmedId) {
        errors.id = "L’id est obligatoire.";
      }
      if (stepIndex === 1 && !trimmedRepoRoot) {
        errors.repoRootPath = "Déclare un repo.rootPath.";
      }
      if (stepIndex === 2) {
        if (state.vaultMode === "rootPath" && !trimmedVaultRoot) {
          errors.vaultRootPath = "Déclare un vault.rootPath.";
        }
        if (state.vaultMode === "settingsPath" && !trimmedVaultSettings) {
          errors.vaultSettingsPath = "Déclare un vault.settingsPath.";
        }
      }

      return errors;
    },
    []
  );

  const validateAllSteps = React.useCallback(
    (state: WizardFormState) => {
      return {
        ...validateStep(0, state),
        ...validateStep(1, state),
        ...validateStep(2, state),
      };
    },
    [validateStep]
  );

  const resetWizard = React.useCallback(() => {
    setCurrentStep(0);
    setFormState(WIZARD_INITIAL_STATE);
    setFieldErrors({});
    setShowStepErrors(false);
    setIsSubmitting(false);
    setCreationError("");
    setResultSnippet("");
    setCopiedPreview(false);
    setCopiedResult(false);
    setCreatedWorkspaceId(null);
  }, []);

  React.useEffect(() => {
    if (!open) {
      resetWizard();
    }
  }, [open, resetWizard]);

  React.useEffect(() => {
    if (showStepErrors) {
      setFieldErrors(validateStep(currentStep, formState));
    }
  }, [currentStep, formState, showStepErrors, validateStep]);

  const goToStep = (stepIndex: number) => {
    setShowStepErrors(false);
    setFieldErrors({});
    setCreationError("");
    setCurrentStep(stepIndex);
  };

  const handleNext = () => {
    if (isSubmitting || currentStep >= NEW_WORKSPACE_STEPS.length - 2) return;
    const errors = validateStep(currentStep, formState);
    if (Object.keys(errors).length > 0) {
      setShowStepErrors(true);
      setFieldErrors(errors);
      return;
    }
    goToStep(currentStep + 1);
  };

  const handlePrevious = () => {
    if (currentStep === 0 || isSubmitting) return;
    goToStep(currentStep - 1);
  };

  const handleSubmit = async () => {
    if (isSubmitting) return;
    const errors = validateAllSteps(formState);
    if (Object.keys(errors).length > 0) {
      setShowStepErrors(true);
      setFieldErrors(errors);
      return;
    }

    setIsSubmitting(true);
    setCreationError("");
    setResultSnippet("");

    const payload = buildWorkspacePayload(formState);

    try {
      const response = await fetch("/api/workspaces", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });
      let data: unknown = null;
      try {
        data = await response.json();
      } catch {
        data = null;
      }

      if (!response.ok) {
        const message =
          data &&
          typeof data === "object" &&
          "error" in data &&
          typeof (data as { error?: unknown }).error === "string"
            ? ((data as { error: string }).error ?? "Erreur lors de la création du workspace.")
            : "Erreur lors de la création du workspace.";
        setCreationError(message);
        setResultSnippet(JSON.stringify(payload, null, 2));
        return;
      }

      const serialized =
        data && typeof data === "object"
          ? JSON.stringify(data, null, 2)
          : JSON.stringify(payload, null, 2);
      setResultSnippet(serialized);
      const responseId =
        data && typeof data === "object"
          ? (() => {
              const projectIdValue = (data as { projectId?: unknown }).projectId;
              if (typeof projectIdValue === "string" && projectIdValue.trim()) {
                return projectIdValue.trim();
              }
              const idValue = (data as { id?: unknown }).id;
              if (typeof idValue === "string" && idValue.trim()) {
                return idValue.trim();
              }
              return null;
            })()
          : null;
      const fallbackId = formState.id.trim();
      const createdId = responseId ?? fallbackId;
      setCreatedWorkspaceId(createdId);
      goToStep(4);
    } catch (networkError) {
      console.error("[NewWorkspaceWizardDialog] Impossible de créer le workspace", networkError);
      setCreationError("Erreur réseau ou serveur.");
      setResultSnippet(JSON.stringify(payload, null, 2));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyPreview = () => {
    navigator.clipboard.writeText(previewPayload);
    setCopiedPreview(true);
    setTimeout(() => setCopiedPreview(false), 1500);
  };

  const handleCopyResult = () => {
    if (!resultSnippet) return;
    navigator.clipboard.writeText(resultSnippet);
    setCopiedResult(true);
    setTimeout(() => setCopiedResult(false), 1500);
  };

  const handleOpenBoard = () => {
    const trimmedId = createdWorkspaceId?.trim();
    if (!trimmedId) {
      window.location.href = "/board";
      return;
    }
    const param = encodeURIComponent(trimmedId);
    window.location.href = `/board?${BOARD_LINK_PARAM}=${param}`;
  };

  const handleViewWorkspacesList = () => {
    onOpenChange(false);
    window.requestAnimationFrame(() => {
      const section = document.getElementById("workspaces-list");
      section?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  const renderStepContent = () => {
    switch (currentStep) {
      case 0:
        return (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs text-slate-700 dark:text-slate-200">id / projectId</Label>
              <Input
                value={formState.id}
                onChange={(event) => setFormState((prev) => ({ ...prev, id: event.target.value }))}
                placeholder="ex: therese-v3"
                className="h-9 border-slate-200 bg-white/80 text-sm text-slate-900 placeholder:text-slate-400 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-100"
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Utilisé comme paramètre <code className="text-[11px]">projectId</code> dans l’URL `/board`.
              </p>
              {fieldErrors.id && showStepErrors && (
                <p className="text-xs text-rose-600">{fieldErrors.id}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-slate-700 dark:text-slate-200">label (optionnel)</Label>
              <Input
                value={formState.label}
                onChange={(event) => setFormState((prev) => ({ ...prev, label: event.target.value }))}
                placeholder="Nom lisible du projet"
                className="h-9 border-slate-200 bg-white/80 text-sm text-slate-900 placeholder:text-slate-400 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-100"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-slate-700 dark:text-slate-200">description (optionnel)</Label>
              <Textarea
                value={formState.description}
                onChange={(event) => setFormState((prev) => ({ ...prev, description: event.target.value }))}
                placeholder="Quelques mots sur ce workspace"
                className="min-h-[72px] border-slate-200 bg-white/80 text-sm text-slate-900 placeholder:text-slate-400 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-100"
              />
            </div>
          </div>
        );
      case 1:
        return (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-xs text-slate-700 dark:text-slate-200">repo.rootPath</Label>
              <PathCombobox
                inputId={repoPathId}
                value={formState.repoRootPath}
                onChange={(value) => setFormState((prev) => ({ ...prev, repoRootPath: value }))}
                placeholder="/chemin/vers/mon/repo"
                suggestions={repoSuggestions}
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Chemin absolu vers le dépôt. Recommandé : un dossier Git racine.
              </p>
              {fieldErrors.repoRootPath && showStepErrors && (
                <p className="text-xs text-rose-600">{fieldErrors.repoRootPath}</p>
              )}
            </div>
          </div>
        );
      case 2:
        return (
          <div className="space-y-4">
            <div className="grid gap-2 sm:grid-cols-2">
              {[
                { key: "rootPath", label: "vault.rootPath (recommandé)", helper: "Obsiflow crée/maintient _global_settings.md" },
                { key: "settingsPath", label: "vault.settingsPath (legacy)", helper: "Pointe vers _global_settings.md existant" },
              ].map((option) => {
                const active = formState.vaultMode === option.key;
                return (
                  <button
                    key={option.key}
                    type="button"
                    onClick={() => setFormState((prev) => ({ ...prev, vaultMode: option.key as WizardFormState["vaultMode"] }))}
                    className={`rounded-lg border px-3 py-2 text-left text-sm transition ${
                      active
                        ? "border-emerald-400 bg-emerald-50 text-emerald-900 dark:border-emerald-400/60 dark:bg-emerald-400/10 dark:text-emerald-100"
                        : "border-slate-200 bg-white text-slate-700 hover:border-emerald-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    }`}
                  >
                    <p className="font-semibold">{option.label}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{option.helper}</p>
                  </button>
                );
              })}
            </div>
            {formState.vaultMode === "rootPath" ? (
              <div className="space-y-1.5">
                <Label className="text-xs text-slate-700 dark:text-slate-200">vault.rootPath</Label>
                <PathCombobox
                  inputId={vaultPathId}
                  value={formState.vaultRootPath}
                  onChange={(value) => setFormState((prev) => ({ ...prev, vaultRootPath: value }))}
                  placeholder="/chemin/vers/mon/vault"
                  suggestions={vaultSuggestions}
                />
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Obsiflow utilisera/initialisera <code className="text-[11px]">_global_settings.md</code> dans ce dossier.
                </p>
                {fieldErrors.vaultRootPath && showStepErrors && (
                  <p className="text-xs text-rose-600">{fieldErrors.vaultRootPath}</p>
                )}
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label className="text-xs text-slate-700 dark:text-slate-200">vault.settingsPath</Label>
                <Input
                  value={formState.vaultSettingsPath}
                  onChange={(event) =>
                    setFormState((prev) => ({ ...prev, vaultSettingsPath: event.target.value }))
                  }
                  placeholder="/chemin/vers/_global_settings.md"
                  className="h-9 border-slate-200 bg-white/80 text-sm text-slate-900 placeholder:text-slate-400 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-100"
                />
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Doit pointer directement vers <code className="text-[11px]">_global_settings.md</code>.
                </p>
                {fieldErrors.vaultSettingsPath && showStepErrors && (
                  <p className="text-xs text-rose-600">{fieldErrors.vaultSettingsPath}</p>
                )}
              </div>
            )}
          </div>
        );
      case 3:
        return (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 text-sm dark:border-slate-800 dark:bg-slate-950/40">
              <p>
                <strong>id :</strong> {formState.id || "—"}
              </p>
              {formState.label && (
                <p>
                  <strong>label :</strong> {formState.label}
                </p>
              )}
              <p>
                <strong>repo.rootPath :</strong> {formState.repoRootPath || "—"}
              </p>
              <p>
                <strong>{formState.vaultMode === "rootPath" ? "vault.rootPath" : "vault.settingsPath"} :</strong>{" "}
                {formState.vaultMode === "rootPath" ? formState.vaultRootPath || "—" : formState.vaultSettingsPath || "—"}
              </p>
            </div>
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-300">
                Aperçu JSON
              </p>
              <div className="relative group">
                <div className="pointer-events-none absolute right-2 top-2 z-10">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={handleCopyPreview}
                    className="pointer-events-auto h-7 w-16 rounded-md border border-slate-300 bg-white/70 text-slate-700 hover:bg-white dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200"
                  >
                    {copiedPreview ? (
                      <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-300">Copié</span>
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                  </Button>
                </div>
                <ScrollArea className="max-h-48 rounded-xl border border-slate-200 bg-white/80 p-3 pr-10 text-xs shadow-inner dark:border-slate-800 dark:bg-slate-950/60">
                  <pre className="whitespace-pre-wrap break-words font-mono text-slate-800 dark:text-slate-100">
                    {previewPayload}
                  </pre>
                </ScrollArea>
              </div>
            </div>
            {creationError && (
              <p className="text-sm text-rose-600 dark:text-rose-400">{creationError}</p>
            )}
          </div>
        );
      case 4:
        return (
          <div className="space-y-4">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-4 text-sm text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-950/20 dark:text-emerald-100">
              Workspace créé et ajouté à <code className="text-[11px]">workspaces.json</code>.
            </div>
            {resultSnippet && (
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-300">
                  Résultat JSON
                </p>
                <div className="relative group">
                  <div className="pointer-events-none absolute right-2 top-2 z-10">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={handleCopyResult}
                      className="pointer-events-auto h-7 w-16 rounded-md border border-slate-300 bg-white/70 text-slate-700 hover:bg-white dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200"
                    >
                      {copiedResult ? (
                        <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-300">Copié</span>
                      ) : (
                        <Copy className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                  <ScrollArea className="max-h-48 rounded-xl border border-slate-200 bg-white/80 p-3 pr-10 text-xs shadow-inner dark:border-slate-800 dark:bg-slate-950/60">
                    <pre className="whitespace-pre-wrap break-words font-mono text-slate-800 dark:text-slate-100">
                      {resultSnippet}
                    </pre>
                  </ScrollArea>
                </div>
              </div>
            )}
            <div className="flex flex-wrap gap-3">
              <Button onClick={handleOpenBoard} className="bg-gradient-to-r from-emerald-500 to-teal-500 px-4 text-sm font-semibold text-white shadow-lg hover:from-emerald-500 hover:to-emerald-400 dark:from-emerald-400 dark:to-teal-400">
                Ouvrir
              </Button>
              <Button variant="outline" onClick={handleViewWorkspacesList} className="text-sm">
                Voir la liste des workspaces
              </Button>
            </div>
          </div>
        );
      default:
        return null;
    }
  };

  const showNavigation = currentStep < NEW_WORKSPACE_STEPS.length - 1;
  const isReviewStep = currentStep === 3;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Assistant de création d’un workspace</DialogTitle>
          <DialogDescription>Accompagnement étape par étape avec validations et récapitulatif final.</DialogDescription>
        </DialogHeader>
        <div className="space-y-6 py-2">
          <WizardStepIndicator steps={NEW_WORKSPACE_STEPS} currentStep={currentStep} />
          {renderStepContent()}
          {showNavigation && (
            <div className="flex items-center justify-between border-t border-slate-200 pt-4 dark:border-slate-800">
              <Button
                type="button"
                variant="outline"
                onClick={handlePrevious}
                disabled={currentStep === 0 || isSubmitting}
              >
                Précédent
              </Button>
              {!isReviewStep ? (
                <Button type="button" onClick={handleNext} disabled={isSubmitting}>
                  Suivant
                </Button>
              ) : (
                <Button
                  type="button"
                  onClick={handleSubmit}
                  disabled={isSubmitting}
                  className="bg-gradient-to-r from-emerald-500 to-teal-500 px-4 text-sm font-semibold text-white shadow-lg hover:from-emerald-500 hover:to-emerald-400 dark:from-emerald-400 dark:to-teal-400"
                >
                  {isSubmitting ? "Création..." : "Créer le workspace"}
                </Button>
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

type WizardStepIndicatorProps = {
  steps: { title: string; description: string }[];
  currentStep: number;
};

function WizardStepIndicator({ steps, currentStep }: WizardStepIndicatorProps) {
  return (
    <ol className="grid gap-3 sm:grid-cols-5">
      {steps.map((step, index) => {
        const isActive = currentStep === index;
        const isCompleted = currentStep > index;
        return (
          <li
            key={step.title}
            className={`rounded-xl border p-3 text-sm ${
              isActive
                ? "border-emerald-400 bg-emerald-50 text-emerald-900 dark:border-emerald-400/60 dark:bg-emerald-400/10 dark:text-emerald-100"
                : isCompleted
                  ? "border-slate-200 bg-white text-slate-900 dark:border-slate-700 dark:bg-slate-900/40 dark:text-slate-100"
                  : "border-slate-200 bg-white text-slate-500 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-400"
            }`}
          >
            <p className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Étape {index + 1}
            </p>
            <p className="font-semibold">{step.title}</p>
            <p className="text-xs">{step.description}</p>
          </li>
        );
      })}
    </ol>
  );
}

function buildWorkspacePayload(state: WizardFormState): Record<string, unknown> {
  const trimmedId = state.id.trim();
  const trimmedLabel = state.label.trim();
  const trimmedDescription = state.description.trim();
  const trimmedRepo = state.repoRootPath.trim();
  const trimmedVaultRoot = state.vaultRootPath.trim();
  const trimmedSettings = state.vaultSettingsPath.trim();

  const payload: Record<string, unknown> = {
    id: trimmedId,
    repo: { rootPath: trimmedRepo },
    vault:
      state.vaultMode === "rootPath"
        ? { rootPath: trimmedVaultRoot }
        : { settingsPath: trimmedSettings },
  };

  if (trimmedLabel) {
    payload.label = trimmedLabel;
  }
  if (trimmedDescription) {
    payload.description = trimmedDescription;
  }

  return payload;
}
