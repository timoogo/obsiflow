import type { ReactNode } from "react";
import type { BoardState } from "@/domain/card.domain";

type CommandScopeDefinition = "global" | "board" | "card";
type CommandContextDefinition = "none" | "board" | "card";

type CommandVisualKindDefinition =
  | "create" // +  (Plus)
  | "open" // 👁 (Eye)
  | "search" // 🔍 (Search)
  | "external"; // 🔗 (Link)

type CommandExecutionContextDefinition = {
  scope: "home" | "board" | "card";
  context: CommandContextDefinition;
  currentProjectId: string | null;
  currentBoardId: string | null;
  activeCardId: string | null;
  focusedCardId: string | null;
  currentTemplateId: string | null;
  cardActionHandlers?: CardActionHandlers | null;
  boardDomainGateway?: BoardDomainGateway;
};

type CommandActionResultDefinition = {
  kind: "card";
  cardId: string;
  fsPath: string;
  boardPath: string;
};

type CommandActionDefinition = {
  id: string;
  label: string;
  group: string;
  description?: string;
  scope: CommandScopeDefinition;
  keywords?: string[];
  autoClose?: boolean;
  kind?: CommandVisualKindDefinition;
  shortcut?: string;
  icon?: ReactNode;
  run: (
    executionContext: CommandExecutionContextDefinition
  ) =>
    | void
    | null
    | CommandActionResultDefinition
    | Promise<void | null | CommandActionResultDefinition>;
};

type SearchableCardDefinition = {
  id: string;
  title: string;
  path?: string | null;
  columnName?: string | null;
  columnId?: string | null;
};

type CardActionHandlers = {
  isInsideModule: boolean;
  isMetadataVisible: boolean;
  toggleInsideModule: () => void;
  addChecklist: () => void;
  addMeetingNotes: () => void;
  addTextarea: () => void;
  addFileContext: () => void;
  addChecklistTask: () => void;
  addChecklistSubTask: () => void;
  removeChecklistTask: () => void;
  toggleMetadata: () => void;
  saveTemplate: () => Promise<void> | void;

  openInObsidian: () => void;
};

type BoardDomainGateway = {
  getBoardState(): BoardState;
  updateBoardState(next: BoardState): void;
};

export type CommandScope = CommandScopeDefinition;
export type CommandContext = CommandContextDefinition;
export type CommandExecutionContext = CommandExecutionContextDefinition;
export type CommandVisualKind = CommandVisualKindDefinition;
export type CommandAction = CommandActionDefinition;
export type CommandActionResult = CommandActionResultDefinition;
export type SearchableCard = SearchableCardDefinition;
export type { CardActionHandlers, BoardDomainGateway };
