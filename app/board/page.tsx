import BoardShell from "@/components/board/BoardShell";
import { getBoard } from "@/lib/vault/getBoard";
import { BoardDTO } from "@/lib/vault/types";

async function loadBoard(): Promise<BoardDTO> {
  return getBoard();
}

export default async function BoardPage() {
  const board = await loadBoard();

  return (
    <div className="flex min-h-screen flex-col">
      {/* BoardShell gère tout le rendu UI + états client */}
      <BoardShell initialBoard={board} />
    </div>
  );
}
