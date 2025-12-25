import { NextResponse } from "next/server";
import { descriptorFromPayload } from "@/lib/obsiflow/board.identity";
import { createCardInColumn } from "@/lib/obsiflow/board.service";
import { getCardIdFromPath } from "@/lib/vault/card-id";

type TemplateCreatePayload = {
  templateId: string;
  variables?: Record<string, unknown>;
};

export async function POST(request: Request) {
  try {
    const {
      projectId,
      branch,
      mode,
      slug,
      columnId,
      type,
      title,
      content,
      metadata,
      templateId,
      variables,
    } = await request.json();
    if (!projectId || !branch || !columnId) {
      return NextResponse.json(
        {
          success: false,
          error: "Missing projectId, branch or columnId",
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
    let created;
    if (templateId) {
      created = await createCardInColumn(descriptor, {
        columnId,
        templateId,
        variables,
        metadata,
      });
    } else {
      if (!type) {
        return NextResponse.json(
          {
            success: false,
            error: "type is required when no template is provided",
          },
          { status: 400 }
        );
      }
      created = await createCardInColumn(descriptor, {
        columnId,
        type,
        title,
        content,
        metadata,
      });
    }
    const expectedCardId = getCardIdFromPath(created.path);
    const cardId = expectedCardId ?? created.cardId;
    if (expectedCardId && expectedCardId !== created.cardId) {
      console.warn("[CreateCard] cardId mismatch", {
        returned: created.cardId,
        expected: expectedCardId,
        path: created.path,
      });
    }
    return NextResponse.json({
      success: true,
      cardId,
      columnId: created.columnId,
      path: created.path,
    });
  } catch (e: any) {
    console.error("Failed to create card:", e);
    return NextResponse.json(
      { success: false, error: e.message },
      { status: 500 }
    );
  }
}
