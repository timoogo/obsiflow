// app/page.tsx
"use client";

type Workspace = {
  id?: string;
  projectId?: string;
  label?: string;
  projectName?: string;
  description?: string;
  settingsPath?: string;
  repoPath?: string;
  projectRoot?: string;
  branchDefault?: string;
};

const BOARD_LINK_PARAM = "projectId";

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
import { Input } from "@/components/ui/input";
// À importer côté toi : workspaces depuis "@/workspaces.json"
import workspaces from "@/workspaces.json";
import { Label, Separator } from "@radix-ui/react-context-menu";
import { ScrollArea } from "@radix-ui/react-scroll-area";
import { Copy } from "lucide-react";
import React from "react";
const boards: Workspace[] = Array.isArray(workspaces as any)
  ? (workspaces as Workspace[])
  : [];

function resolveWorkspaceLabel(workspace: Workspace): string {
  return (
    workspace.label ||
    workspace.projectName ||
    workspace.projectId ||
    workspace.id ||
    "Board sans nom"
  );
}

function resolveWorkspaceDescription(workspace: Workspace): string {
  if (workspace.description) return workspace.description;
  if (workspace.settingsPath) return workspace.settingsPath;
  if (workspace.repoPath && workspace.projectRoot) {
    return `${workspace.repoPath} · ${workspace.projectRoot}`;
  }
  if (workspace.repoPath) return workspace.repoPath;
  if (workspace.projectRoot) return workspace.projectRoot;
  return "Aucun détail configuré dans workspaces.json";
}

function resolveWorkspaceHref(workspace: Workspace): string {
  const value = workspace.projectId || workspace.id;
  if (!value) return "/board";
  const param = encodeURIComponent(String(value));
  return `/board?${BOARD_LINK_PARAM}=${param}`;
}

export default function HomePage() {
  const hasBoards = boards.length > 0;

  return (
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
                            {workspace.branchDefault && (
                              <Badge
                                variant="outline"
                                className="border-slate-200 bg-white/60 text-[11px] font-normal text-slate-600 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-200"
                              >
                                branche:{" "}
                                <span className="ml-1 text-slate-900 dark:text-slate-100">
                                  {workspace.branchDefault}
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
                  Générer un bloc JSON pour <code>workspaces.json</code>
                </CardTitle>
                <CardDescription className="text-xs text-slate-600 dark:text-slate-400">
                  Colonne gauche&nbsp;: identifiants côté code. Colonne
                  droite&nbsp;: lien vers ton vault Obsidian.
                </CardDescription>
              </CardHeader>
              <Separator className="bg-slate-200 dark:bg-slate-800" />
              <CardContent className="pt-4">
                <NewWorkspaceForm />
              </CardContent>
            </Card>
          </section>
        </div>
      </div>
    </main>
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

function NewWorkspaceForm() {
  const [id, setId] = React.useState("therese-v3");
  const [label, setLabel] = React.useState("Mon projet exemple");
  const [settingsPath, setSettingsPath] = React.useState(
    "/home/timogo/Documents/obsiflow-vaults/therese-gaultier.com-v3/_global_settings.md"
  );
  const [snippet, setSnippet] = React.useState("");
  const [error, setError] = React.useState("");
  const [copied, setCopied] = React.useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(snippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleGenerate = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!id.trim()) {
      setError("id / projectId est obligatoire.");
      return;
    }
    if (!settingsPath.trim()) {
      setError("settingsPath est obligatoire.");
      return;
    }

    const obj: Record<string, string> = {
      id: id.trim(),
      settingsPath: settingsPath.trim(),
    };

    if (label.trim()) {
      obj.label = label.trim();
    }

    setSnippet(JSON.stringify(obj, null, 2));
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
        </div>

        <div className="space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/90 p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900/50">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-300">
            Côté vault
          </p>

          <div className="space-y-1.5">
            <Label className="text-xs text-slate-700 dark:text-slate-200">
              settingsPath
            </Label>
            <Input
              value={settingsPath}
              onChange={(e) => setSettingsPath(e.target.value)}
              className="h-9 border-slate-200 bg-white/80 text-sm text-slate-900 placeholder:text-slate-400 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-100"
              placeholder="/chemin/vers/_global_settings.md"
            />
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Chemin absolu vers{" "}
              <code className="text-[11px]">_global_settings.md</code> dans ton
              vault Obsidian.
            </p>
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Obsiflow lit le reste de la config (repoPath, projectRoot, etc.)
            directement dans ce fichier.
          </p>
        </div>
      </div>

      {error && (
        <Alert className="border border-rose-200 bg-rose-50/90 py-2 text-rose-900 dark:border-rose-500/40 dark:bg-rose-950/40 dark:text-rose-100">
          <AlertDescription className="text-xs">{error}</AlertDescription>
        </Alert>
      )}

      <div className="flex items-center gap-3">
        <Button
          type="submit"
          size="sm"
          className="bg-gradient-to-r from-emerald-500 to-teal-500 px-4 text-sm font-semibold text-white shadow-lg hover:from-emerald-500 hover:to-emerald-400 dark:from-emerald-400 dark:to-teal-400"
        >
          Générer le bloc JSON
        </Button>
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          Tu colleras le résultat dans le tableau de{" "}
          <code className="text-[11px]">workspaces.json</code>.
        </p>
      </div>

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
    </form>
  );
}
