import { NextResponse } from "next/server";
import { getBoard } from "@/lib/vault/getBoard";

export async function GET() {
  const board = await getBoard();
  return NextResponse.json(board);
}
