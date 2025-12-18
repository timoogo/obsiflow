"use client";

import React from "react";
import { CommandBubble } from "@/components/CommandBubble";
import { Alert, AlertDescription } from "@/components/ui/alert";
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
  const value = workspace.projectId || workspace.id;
  if (!value) return "/board";
  const param = encodeURIComponent(String(value));
  return `/board?${BOARD_LINK_PARAM}=${param}`;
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

function buildPathSuggestions(workspaces: Workspace[]): {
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
  const boards = React.useMemo(() => workspaces ?? [], [workspaces]);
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
          <section className="space-y-4">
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
                                variant="outline"
                                size="sm"
                                className="border border-emerald-400/50 bg-emerald-500/10 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-500/20 hover:text-emerald-900 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-100"
                              >
                                Ouvrir le board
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
              <CardContent className="pt-4">
                <NewWorkspaceForm workspaces={workspaces} />
              </CardContent>
            </Card>
          </section>
        </div>
      </div>
      </main>
      <CommandBubble />
      <BoardPickerDialog open={isBoardPickerOpen} onOpenChange={setIsBoardPickerOpen} boards={boards} />
      <NewWorkspaceDialog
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
    </div>
  );
}

type NewWorkspaceFormProps = {
  workspaces: Workspace[];
};

function NewWorkspaceForm({ workspaces }: NewWorkspaceFormProps) {
  const [id, setId] = React.useState("therese-v3");
  const [label, setLabel] = React.useState("Mon projet exemple");
  const [settingsPath, setSettingsPath] = React.useState("");
  const [vaultRootPath, setVaultRootPath] = React.useState(
    "/home/timogo/Documents/obsiflow-vaults/therese-gaultier.com-v3"
  );
  const [repoRootPath, setRepoRootPath] = React.useState(
    "/home/timogo/Documents/projects/therese-gaultier.com-v3"
  );
  const [snippet, setSnippet] = React.useState("");
  const [error, setError] = React.useState("");
  const [success, setSuccess] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const { repoSuggestions, vaultSuggestions } = React.useMemo(
    () => buildPathSuggestions(workspaces),
    [workspaces]
  );
  const vaultPathId = React.useId();
  const repoPathId = React.useId();

  const handleCopy = () => {
    navigator.clipboard.writeText(snippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess(null);
    setSnippet("");
    setIsSubmitting(true);

    const trimmedId = id.trim();
    const trimmedSettingsPath = settingsPath.trim();
    const trimmedVaultRootPath = vaultRootPath.trim();
    const trimmedRepoRootPath = repoRootPath.trim();
    const trimmedLabel = label.trim();
    const hasSettingsPath = trimmedSettingsPath.length > 0;
    const hasVaultRoot = trimmedVaultRootPath.length > 0;

    if (!trimmedId) {
      setError("id / projectId est obligatoire.");
      setIsSubmitting(false);
      return;
    }
    if (hasSettingsPath && hasVaultRoot) {
      setError("Ne remplis pas vault.settingsPath et vault.rootPath en même temps.");
      setIsSubmitting(false);
      return;
    }
    if (!hasSettingsPath && !hasVaultRoot) {
      setError("Déclare soit vault.rootPath, soit vault.settingsPath.");
      setIsSubmitting(false);
      return;
    }
    if (!trimmedRepoRootPath) {
      setError("repo.rootPath est obligatoire.");
      setIsSubmitting(false);
      return;
    }

    const payload: Record<string, unknown> = {
      id: trimmedId,
      vault: hasSettingsPath
        ? { settingsPath: trimmedSettingsPath }
        : { rootPath: trimmedVaultRootPath },
      repo: { rootPath: trimmedRepoRootPath },
    };
    if (trimmedLabel) {
      payload.label = trimmedLabel;
    }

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
        setError(message);
        setSnippet(JSON.stringify(payload, null, 2));
        return;
      }

      setSuccess("Workspace créé et ajouté à workspaces.json.");
      const serialized =
        data && typeof data === "object"
          ? JSON.stringify(data, null, 2)
          : JSON.stringify(payload, null, 2);
      setSnippet(serialized);
      setId("");
      setLabel("");
      setSettingsPath("");
      setVaultRootPath("");
      setRepoRootPath("");
    } catch (networkError) {
      console.error("[NewWorkspaceForm] Impossible de créer le workspace", networkError);
      setError("Erreur réseau ou serveur.");
      setSnippet(JSON.stringify(payload, null, 2));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleGenerate} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/90 p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900/50">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-300">
            Côté code
          </p>

          <div className="space-y-1.5">
            <Label className="text-xs text-slate-700 dark:text-slate-200">
              id / projectId
            </Label>
            <Input
              value={id}
              onChange={(e) => setId(e.target.value)}
              className="h-9 border-slate-200 bg-white/80 text-sm text-slate-900 placeholder:text-slate-400 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-100"
              placeholder="ex: therese-v3"
            />
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Utilisé comme paramètre{" "}
              <code className="text-[11px]">projectId</code> dans l’URL
              `/board`.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs text-slate-700 dark:text-slate-200">
              label (optionnel)
            </Label>
            <Input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              className="h-9 border-slate-200 bg-white/80 text-sm text-slate-900 placeholder:text-slate-400 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-100"
              placeholder="Nom lisible du projet"
            />
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Nom affiché dans la liste des boards.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs text-slate-700 dark:text-slate-200">
              Dossier racine du dépôt
            </Label>
            <PathCombobox
              inputId={repoPathId}
              value={repoRootPath}
              onChange={setRepoRootPath}
              placeholder="/chemin/vers/mon/repo"
              suggestions={repoSuggestions}
            />
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Chemin absolu vers ton dépôt (un dossier Git est recommandé pour toutes les features liées au code).
            </p>
          </div>
        </div>

        <div className="space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/90 p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900/50">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-300">
            Côté vault
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Renseigne <strong className="font-semibold">un seul</strong> champ : <code className="text-[11px]">vault.rootPath</code> (recommandé){" "}
            ou <code className="text-[11px]">vault.settingsPath</code> (legacy).
          </p>

          <div className="space-y-1.5">
            <Label className="text-xs text-slate-700 dark:text-slate-200">
              Dossier racine du vault
            </Label>
            <PathCombobox
              inputId={vaultPathId}
              value={vaultRootPath}
              onChange={setVaultRootPath}
              placeholder="/chemin/vers/mon/vault"
              suggestions={vaultSuggestions}
            />
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Contient (ou contiendra) <code className="text-[11px]">_global_settings.md</code> et les colonnes racine du projet.
            </p>
          </div>

          <p className="text-center text-[11px] font-semibold text-slate-400 dark:text-slate-500">
            — ou —
          </p>

          <div className="space-y-1.5">
            <Label className="text-xs text-slate-700 dark:text-slate-200">
              vault.settingsPath (legacy)
            </Label>
            <Input
              value={settingsPath}
              onChange={(e) => setSettingsPath(e.target.value)}
              className="h-9 border-slate-200 bg-white/80 text-sm text-slate-900 placeholder:text-slate-400 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-100"
              placeholder="/chemin/vers/_global_settings.md"
            />
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Chemin absolu vers{" "}
              <code className="text-[11px]">_global_settings.md</code> si tu utilises la configuration historique.
            </p>
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Obsiflow lit le reste de la config (projectRoot, colonnes, etc.) directement dans ce fichier.
          </p>
        </div>
      </div>

      <div className="space-y-2">
        {error && (
          <Alert className="border border-rose-200 bg-rose-50/90 py-2 text-rose-900 dark:border-rose-500/40 dark:bg-rose-950/40 dark:text-rose-100">
            <AlertDescription className="text-xs">{error}</AlertDescription>
          </Alert>
        )}
        {success && (
          <Alert className="border border-emerald-200 bg-emerald-50/80 py-2 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-950/30 dark:text-emerald-100">
            <AlertDescription className="text-xs">{success}</AlertDescription>
          </Alert>
        )}
      </div>

      <div className="flex items-center gap-3">
        <Button
          type="submit"
          size="sm"
          disabled={isSubmitting}
          className="bg-gradient-to-r from-emerald-500 to-teal-500 px-4 text-sm font-semibold text-white shadow-lg hover:from-emerald-500 hover:to-emerald-400 disabled:cursor-not-allowed disabled:opacity-60 dark:from-emerald-400 dark:to-teal-400"
        >
          {isSubmitting ? "Création..." : "Créer le workspace"}
        </Button>
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          Le workspace est automatiquement ajouté à la configuration.
        </p>
      </div>

      <div className="space-y-2">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-300">
          Aperçu du JSON enregistré
        </p>
        <div className="relative group">
          {/* Bouton Copy */}
          <div className="z-50 pointer-events-none absolute right-2 top-2">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handleCopy}
              className="pointer-events-auto h-7 w-16 rounded-md border border-slate-300 
               bg-white/60 text-slate-700 hover:bg-white 
               dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-800
               opacity-0 group-hover:opacity-100 transition-all duration-200 flex items-center justify-center"
            >
              {copied ? (
                <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-300">
                  Copié
                </span>
              ) : (
                <Copy className="h-4 w-4" />
              )}
            </Button>
          </div>

          {/* ScrollArea */}
          <ScrollArea className="max-h-40 rounded-xl border border-slate-200 bg-slate-50 p-3 pr-10 text-xs shadow-inner dark:border-slate-800 dark:bg-slate-950/60">
            <pre className="font-mono whitespace-pre-wrap break-words text-slate-800 dark:text-slate-100">
              {snippet}
            </pre>
          </ScrollArea>
        </div>
      </div>
    </form>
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

type NewWorkspaceDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaces: Workspace[];
};

function NewWorkspaceDialog({
  open,
  onOpenChange,
  workspaces,
}: NewWorkspaceDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Créer un board</DialogTitle>
          <DialogDescription>Ajoute un workspace et visualise immédiatement le JSON enregistré.</DialogDescription>
        </DialogHeader>
        <NewWorkspaceForm workspaces={workspaces} />
      </DialogContent>
    </Dialog>
  );
}
