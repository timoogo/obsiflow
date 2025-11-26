export type BoardColumnId = string;
export type CardId = string;


  export type InvalidCard = {
  path: string;
  trace?: {
    from?: string;
    date?: string;
    reason?: string[];
  };
  rawYaml?: Record<string, unknown>;
};

export type BoardDTO = {
  workspace: string;
  projectId: string;
  projectName: string;

  columnsOrder: BoardColumnId[];

  columns: {
    [columnId: string]: {
      id: BoardColumnId;
      path:string;
      kind: "core" | "custom";
      settings: any;
      cardIds: CardId[];
    };
  };

  cards: {
    [cardId: string]: {
      id: CardId;
      columnId: BoardColumnId;
      path: string;
      yaml: Record<string, unknown>;
      sys: {
        id: string;
        createdAt: string;
        updatedAt: string;
        lastColumn?: string;
        _fromName?: string;
        _toName?: string;
        _fromType?: string;
        _toType?: string;
        lastEditor?: {
          source: "ui" | "obsidian";
          at: string;
        };
      };
      content: string;
      corrected?: boolean;
    };
  };

  invalidCards: InvalidCard[];
};
