import { NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import ts from "typescript";

type OutlineEntry = {
  name: string;
  kind: string;
  startLine: number;
  endLine: number;
  children: OutlineEntry[];
};

function resolveAliasPath(alias: string): string {
  if (!alias || !alias.startsWith("@")) {
    throw new Error("Alias must start with '@'");
  }

  const trimmed = alias.slice(1).replace(/^\/+/, "");
  if (!trimmed) {
    throw new Error("Alias path is empty");
  }
  if (trimmed.includes("..")) {
    throw new Error("Alias path must not contain '..'");
  }

  return path.join(process.cwd(), trimmed);
}

function getLine(source: ts.SourceFile, position: number): number {
  return source.getLineAndCharacterOfPosition(position).line + 1;
}

function extractOutline(source: ts.SourceFile): OutlineEntry[] {
  const entries: OutlineEntry[] = [];

  function visit(node: ts.Node, container: OutlineEntry[]) {
    if (
      ts.isFunctionDeclaration(node) ||
      ts.isClassDeclaration(node) ||
      ts.isInterfaceDeclaration(node) ||
      ts.isEnumDeclaration(node)
    ) {
      const name = node.name ? node.name.getText(source) : "(anonymous)";
      const entry: OutlineEntry = {
        name,
        kind: ts.SyntaxKind[node.kind] ?? "Declaration",
        startLine: getLine(source, node.getStart(source, false)),
        endLine: getLine(source, node.end),
        children: [],
      };

      if (ts.isClassDeclaration(node)) {
        node.members.forEach((member) => {
          if (
            ts.isMethodDeclaration(member) ||
            ts.isGetAccessor(member) ||
            ts.isSetAccessor(member) ||
            ts.isConstructorDeclaration(member)
          ) {
            const memberName = member.name
              ? member.name.getText(source)
              : "(anonymous)";
            entry.children.push({
              name: memberName,
              kind: ts.SyntaxKind[member.kind] ?? "Member",
              startLine: getLine(source, member.getStart(source, false)),
              endLine: getLine(source, member.end),
              children: [],
            });
          }
        });
      }

      container.push(entry);
    }

    node.forEachChild((child) => visit(child, container));
  }

  visit(source, entries);
  return entries;
}

export async function POST(request: Request) {
  try {
    const { path: alias } = await request.json();
    if (!alias) {
      return NextResponse.json(
        { success: false, error: "Missing 'path' alias" },
        { status: 400 }
      );
    }

    const resolvedPath = resolveAliasPath(alias);
    const fileContent = await fs.readFile(resolvedPath, "utf8");
    const linesCount = fileContent.split(/\r?\n/).length;
    const sourceFile = ts.createSourceFile(
      resolvedPath,
      fileContent,
      ts.ScriptTarget.Latest,
      true
    );

    const outline = extractOutline(sourceFile);

    return NextResponse.json({
      success: true,
      alias,
      linesCount,
      outline,
    });
  } catch (error) {
    console.error("[files/context]", error);
    const message =
      error instanceof Error ? error.message : "Unable to load file context";
    return NextResponse.json(
      { success: false, error: message },
      { status: 400 }
    );
  }
}
