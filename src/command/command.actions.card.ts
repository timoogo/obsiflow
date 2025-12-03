import { CommandExecutionContext, CommandAction } from "./command.types";

const CARD_ACTION_GROUP = "Actions de la card";

function getCardActions(executionContext: CommandExecutionContext): CommandAction[] {
  const cardActionHandlers = executionContext.cardActionHandlers;
  if (executionContext.context !== "card" || !cardActionHandlers) {
    return [];
  }

  return [
    {
      id: "card.mode_inside_toggle",
      label: cardActionHandlers.isInsideModule
        ? "Revenir en mode navigation"
        : "Activer le mode inside-module",
      description: "Basculer le mode clavier pour le module sélectionné.",
      scope: "card",
      group: CARD_ACTION_GROUP,
      run: () => {
        cardActionHandlers.toggleInsideModule();
      },
    },
    {
      id: "card.add_checklist",
      label: "Ajouter une checklist",
      scope: "card",
      group: CARD_ACTION_GROUP,
      kind: "create",
      run: () => {
        cardActionHandlers.addChecklist();
      },
    },
    {
      id: "card.add_meeting_notes",
      label: "Ajouter des meeting notes",
      scope: "card",
      group: CARD_ACTION_GROUP,
      kind: "create",
      run: () => {
        cardActionHandlers.addMeetingNotes();
      },
    },
    {
      id: "card.add_textarea",
      label: "Ajouter un textarea",
      scope: "card",
      group: CARD_ACTION_GROUP,
      kind: "create",
      run: () => {
        cardActionHandlers.addTextarea();
      },
    },
    {
      id: "card.add_file_context",
      label: "Ajouter un contexte fichier",
      scope: "card",
      group: CARD_ACTION_GROUP,
      kind: "create",
      run: () => {
        cardActionHandlers.addFileContext();
      },
    },
    {
      id: "card.checklist.add_task",
      label: "Checklist · Ajouter une tâche",
      scope: "card",
      group: CARD_ACTION_GROUP,
      kind: "create",
      run: () => {
        cardActionHandlers.addChecklistTask();
      },
    },
    {
      id: "card.checklist.add_subtask",
      label: "Checklist · Ajouter une sous-tâche",
      scope: "card",
      group: CARD_ACTION_GROUP,
      kind: "create",
      run: () => {
        cardActionHandlers.addChecklistSubTask();
      },
    },
    {
      id: "card.checklist.remove_task",
      label: "Checklist · Supprimer la tâche",
      scope: "card",
      group: CARD_ACTION_GROUP,
      run: () => {
        cardActionHandlers.removeChecklistTask();
      },
    },
    {
      id: "card.toggle_metadata",
      label: cardActionHandlers.isMetadataVisible
        ? "Masquer YAML / _sys"
        : "Afficher YAML / _sys",
      scope: "card",
      group: CARD_ACTION_GROUP,
      run: () => {
        cardActionHandlers.toggleMetadata();
      },
    },
    {
      id: "card.save_template",
      label: "Enregistrer la card comme template",
      description: "Sauvegarde la structure actuelle pour la réutiliser.",
      scope: "card",
      group: CARD_ACTION_GROUP,
      kind: "external",
      run: () => {
        return cardActionHandlers.saveTemplate();
      },
    },
    {
      id: "card.open_in_obsidian",
      label: "Ouvrir cette card dans Obsidian",
      description: "Ouvre le fichier Markdown de cette card dans Obsidian.",
      scope: "card",
      group: CARD_ACTION_GROUP,
      kind: "external",
      run: (executionContext) => {
        const handlers = executionContext.cardActionHandlers;
        if (!handlers) return;
        handlers.openInObsidian();
      },
    }
    
  ];
}

export { getCardActions };
