import { BoardDTO } from "./types";
import { getBoardFromFs } from "./board-loader";

/**
 * Main function to get the board data.
 * Currently, it fetches the board from the filesystem for the 'mon-projet' project.
 *
 * @returns A BoardDTO object.
 */
export function getBoard(): Promise<BoardDTO> {
  // The mock implementation is now replaced by the filesystem loader.
  // As per instructions, we are loading "mon-projet" by default.
  return getBoardFromFs("mon-projet");
}
