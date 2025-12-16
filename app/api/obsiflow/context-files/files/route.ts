import { NextResponse } from "next/server";
import path from "path";
import { promises as fs } from "fs";

const IGNORED_DIRS = new Set([
  "node_modules",
  ".git",
  ".next",
  "dist",
  "build",
  ".turbo",
  "coverage",
  "out",
  "tmp",
]);

const ALLOWED_EXTENSIONS = new Set([".ts", ".tsx"]);
const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

let cachedFiles: string[] | null = null;
let loadingPromise: Promise<string[]> | null = null;

async function walk(dir: string, acc: string[]): Promise<void> {
  const entries = await fs.readdir(dir, { withFileTypes: true });

  for (const entry of entries) {
    if (entry.name.startsWith(".")) {
      if (IGNORED_DIRS.has(entry.name)) {
        continue;
      }
    }

    const fullPath = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      if (IGNORED_DIRS.has(entry.name)) {
        continue;
      }
      await walk(fullPath, acc);
      continue;
    }

    const extension = path.extname(entry.name);
    if (!ALLOWED_EXTENSIONS.has(extension)) {
      continue;
    }

    const relativePath = path
      .relative(process.cwd(), fullPath)
      .replace(/\\/g, "/");
    acc.push(toAlias(relativePath));
  }
}

function toAlias(relativePath: string): string {
  const trimmed = relativePath.replace(/^\.\//, "");
  return relativePath.startsWith("@") ? relativePath : `@/${trimmed}`;
}

async function loadFiles(): Promise<string[]> {
  if (cachedFiles) {
    return cachedFiles;
  }

  if (loadingPromise) {
    return loadingPromise;
  }

  loadingPromise = (async () => {
    const acc: string[] = [];
    await walk(process.cwd(), acc);
    acc.sort((a, b) => a.localeCompare(b));
    cachedFiles = acc;
    loadingPromise = null;
    return acc;
  })();

  return loadingPromise;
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
    const query = url.searchParams.get("query")?.trim() ?? "";
    const limit = clampLimit(url.searchParams.get("limit"));

    const allFiles = await loadFiles();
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
