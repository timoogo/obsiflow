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
]);

const ALLOWED_EXTS = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".md",
  ".json",
]);

let cachedAliases: string[] | null = null;
let cachePromise: Promise<string[]> | null = null;

async function walk(dir: string, acc: string[]) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name.startsWith(".")) {
      if (IGNORED_DIRS.has(entry.name)) continue;
    }

    const fullPath = path.join(dir, entry.name);
    const relativePath = path.relative(process.cwd(), fullPath).replace(/\\/g, "/");

    if (entry.isDirectory()) {
      if (IGNORED_DIRS.has(entry.name)) continue;
      await walk(fullPath, acc);
    } else {
      const ext = path.extname(entry.name);
      if (!ALLOWED_EXTS.has(ext)) continue;
      acc.push(`@${relativePath}`);
    }
  }
}

async function loadAliases(): Promise<string[]> {
  if (cachedAliases) return cachedAliases;
  if (cachePromise) return cachePromise;

  cachePromise = (async () => {
    const collected: string[] = [];
    await walk(process.cwd(), collected);
    collected.sort((a, b) => a.localeCompare(b));
    cachedAliases = collected;
    cachePromise = null;
    return collected;
  })();

  return cachePromise;
}

export async function POST(request: Request) {
  try {
    const { query } = await request.json();
    if (!query || typeof query !== "string") {
      return NextResponse.json(
        { success: false, error: "Missing query" },
        { status: 400 }
      );
    }

    const aliases = await loadAliases();
    const needle = query.replace(/^@\/*/, "").toLowerCase();
    const matches = aliases
      .filter((alias) => alias.toLowerCase().includes(needle))
      .slice(0, 20);

    return NextResponse.json({ success: true, matches });
  } catch (error) {
    console.error("[files/search]", error);
    const message =
      error instanceof Error ? error.message : "Unable to search files";
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 }
    );
  }
}
