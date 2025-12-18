import { NextResponse } from "next/server";
import fs from "fs/promises";
import { constants as fsConstants } from "fs";
import path from "path";

type ValidatePathPayload = {
  path?: string;
  kind?: "directory" | "file";
};

type ValidationReason =
  | "not_found"
  | "not_directory"
  | "not_file"
  | "not_accessible"
  | "invalid_input";

function createErrorResponse(
  reason: ValidationReason,
  status = 200
): NextResponse {
  return NextResponse.json({ ok: false, reason }, { status });
}

export async function POST(request: Request) {
  let payload: ValidatePathPayload;
  try {
    payload = (await request.json()) as ValidatePathPayload;
  } catch {
    return createErrorResponse("invalid_input", 400);
  }

  const rawPath = typeof payload.path === "string" ? payload.path.trim() : "";
  const kind: "directory" | "file" =
    payload.kind === "file" ? "file" : "directory";

  if (!rawPath || !path.isAbsolute(rawPath)) {
    return createErrorResponse("invalid_input", 400);
  }

  const normalized = path.normalize(rawPath);

  try {
    const stats = await fs.stat(normalized);
    if (kind === "directory" && !stats.isDirectory()) {
      return createErrorResponse("not_directory");
    }
    if (kind === "file" && !stats.isFile()) {
      return createErrorResponse("not_file");
    }

    try {
      await fs.access(normalized, fsConstants.R_OK);
    } catch {
      return createErrorResponse("not_accessible");
    }

    let gitRepo = false;
    if (kind === "directory") {
      try {
        const gitStats = await fs.stat(path.join(normalized, ".git"));
        gitRepo = gitStats.isDirectory();
      } catch {
        gitRepo = false;
      }
    }

    return NextResponse.json({ ok: true, gitRepo });
  } catch {
    return createErrorResponse("not_found");
  }
}
