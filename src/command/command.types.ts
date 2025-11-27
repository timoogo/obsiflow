type CommandScopeDefinition = "global" | "board" | "card";
type CommandContextDefinition = "none" | "board" | "card";

type CommandVisualKindDefinition =
  | "create"   // +  (Plus)
  | "open"     // 👁 (Eye)
  | "search"   // 🔍 (Search)
  | "external" // 🔗 (Link)
  ;

type CommandExecutionContextDefinition = {
  context: CommandContextDefinition;
  currentProjectId: string | null;
  currentBoardId: string | null;
  activeCardId: string | null;
  currentTemplateId: string | null;
};

type CommandActionDefinition = {
  id: string;
  label: string;
  description?: string;
  scope: CommandScopeDefinition;
  keywords?: string[];
  autoClose?: boolean;
  kind?: CommandVisualKindDefinition; // <-- ici
  run: (
    executionContext: CommandExecutionContextDefinition
  ) => void | Promise<void>;
};

type SearchableCardDefinition = {
  id: string;
  title: string;
  path?: string | null;
  columnName?: string | null;
};

export type CommandScope = CommandScopeDefinition;
export type CommandContext = CommandContextDefinition;
export type CommandExecutionContext = CommandExecutionContextDefinition;
export type CommandVisualKind = CommandVisualKindDefinition;
export type CommandAction = CommandActionDefinition;
export type SearchableCard = SearchableCardDefinition;
