import { NextResponse } from "next/server";
import { descriptorFromPayload, descriptorFromQuery } from "@/lib/obsiflow/board.identity";
import {
  listCardTemplates,
  type TemplateModuleInstance,
} from "@/core/template-renderer";
import { saveTemplateFromCard } from "@/lib/obsiflow/board.service";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const descriptor = descriptorFromQuery(searchParams);
    const templates = await listCardTemplates(descriptor);
    return NextResponse.json({ templates });
  } catch (error) {
    console.error("[CardTemplates] Failed to list templates", error);
    return NextResponse.json(
      { error: "Impossible de récupérer la liste des templates." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      label,
      projectId,
      branch,
      mode,
      slug,
      modules,
      content,
      layout,
      variables,
      description,
      type,
    } = body ?? {};

    const missing: string[] = [];
    if (!label) missing.push("label");
    if (!projectId) missing.push("projectId");
    if (!branch) missing.push("branch");
    if (!mode) missing.push("mode");
    if (!Array.isArray(modules) || modules.length === 0) missing.push("modules");
    const layoutSource =
      typeof layout === "string" && layout.trim().length > 0
        ? layout
        : typeof content === "string"
          ? content
          : "";
    if (!layoutSource) missing.push("layout");

    if (missing.length > 0) {
      console.error("[CardTemplates] Missing parameters", {
        missing,
        payload: body,
      });
      return NextResponse.json(
        {
          success: false,
          error: `Paramètres manquants pour enregistrer le template: ${missing.join(", ")}`,
        },
        { status: 400 }
      );
    }

    const descriptor = descriptorFromPayload({
      projectId,
      branch,
      mode,
      slug,
    });

    const normalizedModules = modules as TemplateModuleInstance[];
    const normalizedVariables = Array.isArray(variables) ? variables : [];
    const layoutContent = layoutSource.includes("## default")
      ? layoutSource
      : `## default\n\n${layoutSource}`;

    const templateId = await saveTemplateFromCard(descriptor, {
      name: label,
      modules: normalizedModules,
      layout: layoutContent,
      variables: normalizedVariables,
      description,
      type,
    });

    return NextResponse.json({
      success: true,
      template: {
        id: templateId,
        label,
        description,
      },
    });
  } catch (error) {
    console.error("[CardTemplates] Failed to save template", error);
    return NextResponse.json(
      { success: false, error: "Impossible d’enregistrer le template." },
      { status: 500 }
    );
  }
}
