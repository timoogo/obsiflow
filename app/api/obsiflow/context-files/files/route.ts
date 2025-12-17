import { NextResponse } from "next/server";
import path from "path";
import { promises as fs } from "fs";
import { getRepoRootPath } from "@/lib/workspaces/registry";

const EXCLUDED_DIRS = new Set([
  "node_modules",
  ".git",
  ".next",
  "dist",
  "build",
  ".turbo",
  ".cache",
  "coverage",
  "out",
  "tmp",
  ".vercel",
]);

const ALLOWED_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".jsx"]);
const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;
const CACHE_TTL_MS = 60_000;

type ProjectFilesCache = {
  files: string[];
  timestamp: number;
};

const projectFilesCache = new Map<string, ProjectFilesCache>();
const loadingPromises = new Map<string, Promise<string[]>>();

function toAlias(relativePath: string): string {
  const normalized = relativePath.replace(/\\/g, "/").replace(/^\.\//, "");
  return normalized.startsWith("@") ? normalized : `@/${normalized}`;
}

function shouldSkipDirectory(name: string): boolean {
  return EXCLUDED_DIRS.has(name);
}

function shouldIncludeFile(fileName: string): boolean {
  if (fileName.endsWith(".d.ts")) {
    return false;
  }
  const extension = path.extname(fileName).toLowerCase();
  return ALLOWED_EXTENSIONS.has(extension);
}

async function walk(dir: string, repoRoot: string, acc: string[]): Promise<void> {
  const entries = await fs.readdir(dir, { withFileTypes: true });

  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (shouldSkipDirectory(entry.name)) {
        continue;
      }
      await walk(path.join(dir, entry.name), repoRoot, acc);
      continue;
    }

    if (!shouldIncludeFile(entry.name)) {
      continue;
    }

    const relativePath = path.relative(repoRoot, path.join(dir, entry.name));
    acc.push(toAlias(relativePath));
  }
}

async function loadFiles(
  projectId: string,
  repoRoot: string
): Promise<string[]> {
  const now = Date.now();
  const cached = projectFilesCache.get(projectId);
  if (cached && now - cached.timestamp < CACHE_TTL_MS) {
    return cached.files;
  }

  if (loadingPromises.has(projectId)) {
    return loadingPromises.get(projectId)!;
  }

  const promise = (async () => {
    const acc: string[] = [];
    await walk(repoRoot, repoRoot, acc);
    acc.sort((a, b) => a.localeCompare(b));
    const entry = { files: acc, timestamp: Date.now() };
    projectFilesCache.set(projectId, entry);
    return entry.files;
  })();

  loadingPromises.set(projectId, promise);
  try {
    return await promise;
  } finally {
    loadingPromises.delete(projectId);
  }
}

function clampLimit(raw: string | null): number {
  if (!raw) {
    return DEFAULT_LIMIT;
  }

  const parsed = Number.parseInt(raw, 10);
  if (Number.isNaN(parsed) || parsed <= 0) {
    return DEFAULT_LIMIT;
  }

  return Math.min(parsed, MAX_LIMIT);
}

function rankPath(pathValue: string, query: string): number {
  if (!query) {
    return 0;
  }

  const lowerPath = pathValue.toLowerCase();
  const lowerQuery = query.toLowerCase();

  if (lowerPath.startsWith(`@/${lowerQuery}`)) {
    return 0;
  }

  const fileName = lowerPath.slice(lowerPath.lastIndexOf("/") + 1);
  if (fileName.startsWith(lowerQuery)) {
    return 1;
  }

  if (lowerPath.includes(lowerQuery)) {
    return 2;
  }

  return 3;
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const projectId = url.searchParams.get("projectId")?.trim() ?? "";
    if (!projectId) {
      return NextResponse.json(
        { error: "Le paramètre projectId est requis." },
        { status: 400 }
      );
    }

    const query = url.searchParams.get("query")?.trim() ?? "";
    const limit = clampLimit(url.searchParams.get("limit"));

    let repoRoot: string;
    try {
      repoRoot = getRepoRootPath(projectId);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Impossible de résoudre le repo du projet.";
      return NextResponse.json({ error: message }, { status: 400 });
    }

    const allFiles = await loadFiles(projectId, repoRoot);
    const normalizedQuery = query.toLowerCase();

    const filtered = query
      ? allFiles.filter((file) => file.toLowerCase().includes(normalizedQuery))
      : allFiles.slice();

    filtered.sort((a, b) => {
      const rankA = rankPath(a, query);
      const rankB = rankPath(b, query);
      if (rankA !== rankB) {
        return rankA - rankB;
      }
      return a.localeCompare(b);
    });

    const limited = filtered.slice(0, limit).map((pathValue) => ({ path: pathValue }));

    return NextResponse.json({ files: limited });
  } catch (error) {
    console.error("[obsiflow/context-files]", error);
    const message =
      error instanceof Error ? error.message : "Unable to list context files";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
