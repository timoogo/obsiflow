"use client";

import { useCommandFocusController } from "@/app/shared/command-focus.controller";
import {
  type CommandScopeShortcutMap,
  useCommandScopeShortcuts,
} from "@/app/shared/command-shortcut.router";
import { CardActionHandlers } from "@/command/command.types";
import { formatKeyboardCombo } from "@/lib/keyboard/keyboard-hud";
import type { BoardDescriptor } from "@/lib/obsiflow/board.identity";
import { useCommandCenterStore } from "@/store/command-center.store";
import { pushKeyboardHudAction } from "@/store/keyboard-hud.store";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Card,
  ChecklistModule,
  Module,
  parseModulesFromCard,
  serializeModulesForYaml,
  sanitizeModules,
} from "./card-modules.logic";
import { ActionsPanel } from "./CardDialog.ActionsPanel";
import { ModulesPanel } from "./CardDialog.ModulesPanel";
import { findChecklistNeighborIds } from "./checklist.tree";
import { SaveTemplateDialog } from "./SaveTemplateDialog";
import { useCardModules } from "./useCardModules";
import { useCardSaving } from "./useCardSaving";
import { useModulesStructureController } from "./useModulesStructureController";
import { useModuleAutoCleanup } from "./useModuleAutoCleanup";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

const CARD_DIALOG_SCOPE = "card-dialog-modules";

function pushCardHudAction(event: KeyboardEvent, label: string) {
  pushKeyboardHudAction({
    combo: formatKeyboardCombo(event),
    label,
    ts: Date.now(),
    scope: "card",
    eventTimeStamp: event.timeStamp,
  });
}

export type CardDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  card: Card | null;
  projectId: string | null;
  relativePath: string | null;
  boardId: string | null;
  descriptor: BoardDescriptor | null;
  onSaved: () => Promise<void> | void;
  onOpenInObsidian?: () => void;
  autoFocus?: boolean;
};

export function CardDialog({
  open,
  onOpenChange,
  card,
  projectId,
  relativePath,
  boardId,
  descriptor,
  onSaved,
  onOpenInObsidian,
  autoFocus = false,
}: CardDialogProps) {
  const [title, setTitle] = useState<string>(
    typeof card?.yaml?.title === "string" ? card.yaml.title : ""
  );
  const [showMetadata, setShowMetadata] = useState(false);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [isSaveTemplateDialogOpen, setIsSaveTemplateDialogOpen] =
    useState(false);
  const [isTemplateSubmitting, setIsTemplateSubmitting] = useState(false);
  const [isConfirmCloseOpen, setIsConfirmCloseOpen] = useState(false);
  const [activeChecklistItem, setActiveChecklistItem] = useState<{
    moduleId: string;
    itemId: string;
  } | null>(null);
  const [checklistFocusRequest, setChecklistFocusRequest] = useState<{
    moduleId: string;
    itemId: string;
    nonce: number;
  } | null>(null);
  const resolvedProjectId = descriptor?.projectId ?? projectId ?? null;
  const currentCardId = card?.id ?? null;
  const canRenderModules = Boolean(resolvedProjectId && currentCardId);

  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const autoFocusHandledRef = useRef<string | null>(null);
  const setCommandCardContext = useCommandCenterStore(
    (state) => state.setCardContext
  );
  const setCommandBoardContext = useCommandCenterStore(
    (state) => state.setBoardContext
  );
  const registerCardActionHandlers = useCommandCenterStore(
    (state) => state.registerCardActionHandlers
  );
  const {
    modules,
    setModules,
    handleRemoveModule: baseRemoveModule,
    handleMoveModule: baseMoveModule,
    handleAddChecklistModule,
    handleAddTextareaModule,
    handleAddFileContextModule,
    handleAddMeetingNotesModule,
    handleAddDateModule,
    handleChecklistAddItem,
    handleChecklistInsertAfter,
    handleChecklistInsertChild,
    handleChecklistIndentItem,
    handleChecklistOutdentItem,
    handleChecklistToggleItem,
    handleChecklistRemoveItem,
    handleChecklistItemLabelChange,
    handleTextareaChange,
    handleFileContextChange,
    handleFileContextAddFile,
    handleFileContextRemoveFile,
    handleModuleDragStart,
    handleModuleDragOver,
    handleModuleDrop: baseHandleModuleDrop,
    handleModuleDragEnd,
  } = useCardModules();

  const requestChecklistItemFocus = useCallback(
    (moduleId: string, itemId: string) => {
      setChecklistFocusRequest({ moduleId, itemId, nonce: Date.now() });
    },
    []
  );

  const moduleRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const savedSnapshotRef = useRef<{
    cardId: string | null;
    title: string;
    modulesSerialized: string;
  }>({ cardId: null, title: "", modulesSerialized: "[]" });

  const registerModuleRef = useCallback(
    (moduleId: string, node: HTMLDivElement | null) => {
      if (node) {
        moduleRefs.current.set(moduleId, node);
      } else {
        moduleRefs.current.delete(moduleId);
      }
    },
    []
  );

  const focusModuleContainer = useCallback((moduleId: string | null) => {
    if (!moduleId) return;
    const target = moduleRefs.current.get(moduleId);
    target?.focus();
  }, []);

  const focusFirstInteractiveElement = useCallback(
    (moduleId: string | null) => {
      if (!moduleId) return false;
      const container = moduleRefs.current.get(moduleId);
      if (!container) return false;
      const selector =
        "input, textarea, button, select, [contenteditable='true'], [tabindex]";
      const first = container.querySelector<HTMLElement>(selector);
      if (first) {
        first.focus();
        return true;
      }
      return false;
    },
    []
  );

  const {
    activeScope,
    activeParticipantId,
    isInsideParticipant,
    setActiveScope,
    setActiveParticipant,
    enterInside,
    exitInside,
  } = useCommandFocusController();
  const setActiveScopeRef = useRef(setActiveScope);
  const setActiveParticipantRef = useRef(setActiveParticipant);
  const exitInsideRef = useRef(exitInside);
  useEffect(() => {
    setActiveScopeRef.current = setActiveScope;
  }, [setActiveScope]);
  useEffect(() => {
    setActiveParticipantRef.current = setActiveParticipant;
  }, [setActiveParticipant]);
  useEffect(() => {
    exitInsideRef.current = exitInside;
  }, [exitInside]);

  const isCardScopeActive = activeScope === CARD_DIALOG_SCOPE;
  const selectedModuleId = isCardScopeActive ? activeParticipantId : null; // Editable selection
  const isInsideMode = isCardScopeActive && isInsideParticipant;

  const { state: structureState, controller: structureController } =
    useModulesStructureController({
      modules,
      selectedModuleId,
      onMoveModule: baseMoveModule,
      focusModuleContainer,
      focusFirstInteractiveElement,
      resetKey: card?.id ?? null,
    }); // Structure-mode navigation state

  const handleStructureModeRequest = useCallback(
    (nextEnabled: boolean) => {
      const desiredState = Boolean(nextEnabled);
      if (desiredState === structureState.isStructureMode) {
        return;
      }
      setActiveScope(CARD_DIALOG_SCOPE);
      const nextState = structureController.toggleStructureMode();
      if (nextState.isStructureMode) {
        exitInside();
        return;
      }
      const targetId = selectedModuleId ?? nextState.currentModuleId;
      const entered = enterInside(targetId ?? undefined);
      if (!entered) {
        focusModuleContainer(targetId ?? null);
      }
    },
    [
      enterInside,
      exitInside,
      focusModuleContainer,
      selectedModuleId,
      setActiveScope,
      structureController,
      structureState.isStructureMode,
    ]
  );

  const handleModuleClick = useCallback(
    (moduleId: string) => {
      if (!isCardScopeActive) {
        setActiveScope(CARD_DIALOG_SCOPE);
      }
      setActiveParticipant(CARD_DIALOG_SCOPE, moduleId);
      exitInside();
    },
    [exitInside, isCardScopeActive, setActiveParticipant, setActiveScope]
  );

  const handleModuleFocus = useCallback(
    (moduleId: string) => {
      if (!isCardScopeActive) {
        setActiveScope(CARD_DIALOG_SCOPE);
      }
      if (selectedModuleId !== moduleId) {
        setActiveParticipant(CARD_DIALOG_SCOPE, moduleId);
      }
    },
    [isCardScopeActive, selectedModuleId, setActiveParticipant, setActiveScope]
  );

  const removeModule = useCallback(
    (moduleId: string) => {
      const result = baseRemoveModule(moduleId);
      if (result.removed && selectedModuleId === moduleId) {
        exitInside();
        setActiveScope(CARD_DIALOG_SCOPE);
        setActiveParticipant(CARD_DIALOG_SCOPE, result.fallbackSelectedId);
      }
    },
    [
      baseRemoveModule,
      exitInside,
      selectedModuleId,
      setActiveParticipant,
      setActiveScope,
    ]
  );

  const {
    keepModuleAlive,
    requestEmptyModuleCleanup,
    handleModuleInteractionChange,
  } = useModuleAutoCleanup({
    modules,
    selectedModuleId,
    isStructureMode: structureState.isStructureMode,
    onRemoveModule: removeModule,
  });

  const cardScopeShortcuts = useMemo<CommandScopeShortcutMap>(
    () => ({
      "delete-current": ({ activeParticipantId }) => {
        const targetId = activeParticipantId ?? selectedModuleId;
        if (!targetId) {
          return false;
        }
        removeModule(targetId);
        return true;
      },
      "toggle-structure-mode": () => {
        handleStructureModeRequest(!structureState.isStructureMode);
        return true;
      },
      "move-current-down": () => {
        if (!structureState.isStructureMode) {
          return false;
        }
        return structureController.selectNextModule();
      },
      "move-current-up": () => {
        if (!structureState.isStructureMode) {
          return false;
        }
        return structureController.selectPreviousModule();
      },
      "swap-current-down": () => {
        if (!structureState.isStructureMode) {
          return false;
        }
        return structureController.swapWithNext();
      },
      "swap-current-up": () => {
        if (!structureState.isStructureMode) {
          return false;
        }
        return structureController.swapWithPrevious();
      },
    }),
    [
      handleStructureModeRequest,
      removeModule,
      selectedModuleId,
      structureController,
      structureState.isStructureMode,
    ]
  );
  useCommandScopeShortcuts(CARD_DIALOG_SCOPE, cardScopeShortcuts);
  useEffect(() => {
    console.log("[Shortcuts] CardDialog register", {
      scopeId: CARD_DIALOG_SCOPE,
      actions: Object.keys(cardScopeShortcuts),
    });
  }, [cardScopeShortcuts]);

  const handleModuleSectionChange = (moduleId: string, newSection: string) => {
    setModules((prev) =>
      prev.map((m) => (m.id === moduleId ? { ...m, section: newSection } : m))
    );
  };

  const addChecklistModule = useCallback(() => {
    const newId = handleAddChecklistModule();
    if (newId) {
      keepModuleAlive(newId);
      exitInside();
      setActiveScope(CARD_DIALOG_SCOPE);
      setActiveParticipant(CARD_DIALOG_SCOPE, newId);
    }
  }, [
    exitInside,
    handleAddChecklistModule,
    keepModuleAlive,
    setActiveParticipant,
    setActiveScope,
  ]);

  const addTextareaModule = useCallback(() => {
    const newId = handleAddTextareaModule();
    if (newId) {
      keepModuleAlive(newId);
      exitInside();
      setActiveScope(CARD_DIALOG_SCOPE);
      setActiveParticipant(CARD_DIALOG_SCOPE, newId);
    }
  }, [
    exitInside,
    handleAddTextareaModule,
    keepModuleAlive,
    setActiveParticipant,
    setActiveScope,
  ]);

  const addFileContextModule = useCallback(() => {
    const newId = handleAddFileContextModule();
    if (newId) {
      keepModuleAlive(newId);
      exitInside();
      setActiveScope(CARD_DIALOG_SCOPE);
      setActiveParticipant(CARD_DIALOG_SCOPE, newId);
    }
  }, [
    exitInside,
    handleAddFileContextModule,
    keepModuleAlive,
    setActiveParticipant,
    setActiveScope,
  ]);

  const addMeetingNotesModule = useCallback(() => {
    const newId = handleAddMeetingNotesModule();
    if (newId) {
      keepModuleAlive(newId);
      exitInside();
      setActiveScope(CARD_DIALOG_SCOPE);
      setActiveParticipant(CARD_DIALOG_SCOPE, newId);
    }
  }, [
    exitInside,
    handleAddMeetingNotesModule,
    keepModuleAlive,
    setActiveParticipant,
    setActiveScope,
  ]);

  const addDateModule = useCallback(
    (config: Parameters<typeof handleAddDateModule>[0]) => {
      const newId = handleAddDateModule(config);
      if (newId) {
        keepModuleAlive(newId);
        exitInside();
        setActiveScope(CARD_DIALOG_SCOPE);
        setActiveParticipant(CARD_DIALOG_SCOPE, newId);
      }
    },
    [
      exitInside,
      handleAddDateModule,
      keepModuleAlive,
      setActiveParticipant,
      setActiveScope,
    ]
  );

  const {
    disabled,
    finalMarkdown,
    metadataPreview,
    isSaving,
    error,
    handleSave: saveCard,
    handleSaveTemplate,
    setError,
  } = useCardSaving({
    card,
    descriptor,
    title,
    modules,
    onSaved,
  });

  const isDirty = useMemo(() => {
    if (!card) {
      return false;
    }
    const snapshot = savedSnapshotRef.current;
    if (!snapshot.cardId || snapshot.cardId !== card.id) {
      return false;
    }
    if (snapshot.title !== title) {
      return true;
    }
    const currentSerialized = JSON.stringify(serializeModulesForYaml(modules));
    return currentSerialized !== snapshot.modulesSerialized;
  }, [card, modules, title]);

  const handleChecklistCommandInsertAfter = useCallback(() => {
    if (!activeChecklistItem || disabled) return;
    const newId = handleChecklistInsertAfter(
      activeChecklistItem.moduleId,
      activeChecklistItem.itemId
    );
    if (newId) {
      requestChecklistItemFocus(activeChecklistItem.moduleId, newId);
    }
  }, [
    activeChecklistItem,
    disabled,
    handleChecklistInsertAfter,
    requestChecklistItemFocus,
  ]);

  const handleChecklistCommandInsertChild = useCallback(() => {
    if (!activeChecklistItem || disabled) return;
    const newId = handleChecklistInsertChild(
      activeChecklistItem.moduleId,
      activeChecklistItem.itemId
    );
    if (newId) {
      requestChecklistItemFocus(activeChecklistItem.moduleId, newId);
    }
  }, [
    activeChecklistItem,
    disabled,
    handleChecklistInsertChild,
    requestChecklistItemFocus,
  ]);

  const handleChecklistCommandRemove = useCallback(() => {
    if (!activeChecklistItem || disabled) return;
    const checklistModule = modules.find(
      (entry): entry is ChecklistModule =>
        entry.id === activeChecklistItem.moduleId && entry.kind === "checklist"
    );
    if (!checklistModule) return;
    const { previous, next } = findChecklistNeighborIds(
      checklistModule.config.items,
      activeChecklistItem.itemId
    );
    handleChecklistRemoveItem(checklistModule.id, activeChecklistItem.itemId);
    const target = previous ?? next ?? null;
    if (target) {
      requestChecklistItemFocus(checklistModule.id, target);
    } else {
      setActiveChecklistItem(null);
    }
  }, [
    activeChecklistItem,
    disabled,
    modules,
    handleChecklistRemoveItem,
    requestChecklistItemFocus,
    setActiveChecklistItem,
  ]);

  useEffect(() => {
    const setScope = setActiveScopeRef.current;
    const setParticipant = setActiveParticipantRef.current;
    const exitFn = exitInsideRef.current;

    // Pas de card : on reset tout proprement
    if (!card) {
      setTitle("");
      setIsEditingTitle(false);
      setModules([]);
      savedSnapshotRef.current = {
        cardId: null,
        title: "",
        modulesSerialized: "[]",
      };
      setScope(CARD_DIALOG_SCOPE);
      setParticipant(CARD_DIALOG_SCOPE, null);
      exitFn();
      setError(null);
      setShowMetadata(false);
      setActiveChecklistItem(null);
      setChecklistFocusRequest(null);
      setIsConfirmCloseOpen(false);
      return;
    }

    // Titre
    const nextTitle =
      typeof card.yaml?.title === "string" ? card.yaml.title : "";

    setTitle((prev) => (prev === nextTitle ? prev : nextTitle));
    setIsEditingTitle(false);

    // Modules
    const parsedModules = sanitizeModules(parseModulesFromCard(card));
    setModules(parsedModules);
    savedSnapshotRef.current = {
      cardId: card.id,
      title: nextTitle,
      modulesSerialized: JSON.stringify(serializeModulesForYaml(parsedModules)),
    };

    // Focus & scopes
    setScope(CARD_DIALOG_SCOPE);
    setParticipant(CARD_DIALOG_SCOPE, parsedModules[0]?.id ?? null);
    exitFn();

    // Divers reset
    setError(null);
    setShowMetadata(false);
    setActiveChecklistItem(null);
    setChecklistFocusRequest(null);
    setIsConfirmCloseOpen(false);
  }, [card?.id]); // clé stable pour relancer seulement quand on change de card
  

  useEffect(() => {
    if (open) {
      if (activeScope !== CARD_DIALOG_SCOPE) {
        console.log("[Scopes] CardDialog open -> activate", {
          scopeId: CARD_DIALOG_SCOPE,
        });
        setActiveScope(CARD_DIALOG_SCOPE);
      }
      return;
    }
    if (activeScope === CARD_DIALOG_SCOPE) {
      console.log("[Scopes] CardDialog closed -> release scope", {
        nextScope: null,
      });
      exitInside();
      setActiveParticipant(CARD_DIALOG_SCOPE, null);
      setActiveScope(null);
    }
  }, [activeScope, exitInside, open, setActiveParticipant, setActiveScope]);

  useEffect(() => {
    if (!activeChecklistItem) return;
    const checklistModule = modules.find(
      (entry): entry is ChecklistModule =>
        entry.id === activeChecklistItem.moduleId && entry.kind === "checklist"
    );
    if (!checklistModule) {
      setActiveChecklistItem(null);
    }
  }, [activeChecklistItem, modules]);

  const handleModuleDrop = useCallback(
    (targetId: string) => {
      const result = baseHandleModuleDrop(targetId);
      if (result.moved && result.sourceId) {
        const sourceId = result.sourceId;
        keepModuleAlive(sourceId);
        setActiveScope(CARD_DIALOG_SCOPE);
        setActiveParticipant(CARD_DIALOG_SCOPE, sourceId);
        requestAnimationFrame(() => {
          if (isInsideMode) {
            if (!enterInside(sourceId ?? undefined)) {
              focusFirstInteractiveElement(sourceId);
            }
          } else if (!focusFirstInteractiveElement(sourceId)) {
            focusModuleContainer(sourceId);
          }
        });
      }
    },
    [
      baseHandleModuleDrop,
      enterInside,
      focusFirstInteractiveElement,
      focusModuleContainer,
      isInsideMode,
      keepModuleAlive,
      setActiveParticipant,
      setActiveScope,
    ]
  );

  useEffect(() => {
    if (isEditingTitle && titleInputRef.current) {
      titleInputRef.current.focus();
      titleInputRef.current.select();
    }
  }, [isEditingTitle]);

  useEffect(() => {
    if (!open) {
      autoFocusHandledRef.current = null;
      return;
    }
    if (!autoFocus || !card) {
      return;
    }
    if (autoFocusHandledRef.current === card.id) {
      return;
    }
    autoFocusHandledRef.current = card.id;
    setIsEditingTitle(true);
    requestAnimationFrame(() => {
      if (titleInputRef.current) {
        titleInputRef.current.focus();
        titleInputRef.current.select();
        return;
      }
      const firstModuleId = modules[0]?.id ?? null;
      if (!firstModuleId) {
        return;
      }
      if (!focusFirstInteractiveElement(firstModuleId)) {
        focusModuleContainer(firstModuleId);
      }
    });
  }, [
    autoFocus,
    card,
    focusFirstInteractiveElement,
    focusModuleContainer,
    modules,
    open,
  ]);

  const finalizeSaveSnapshot = useCallback(() => {
    if (!card) {
      return;
    }
    savedSnapshotRef.current = {
      cardId: card.id,
      title,
      modulesSerialized: JSON.stringify(serializeModulesForYaml(modules)),
    };
  }, [card, modules, title]);

  const handleSave = useCallback(async () => {
    if (isSaving || !isDirty) {
      return;
    }
    const success = await saveCard();
    if (success) {
      finalizeSaveSnapshot();
      onOpenChange(false);
    }
  }, [finalizeSaveSnapshot, isDirty, isSaving, onOpenChange, saveCard]);

  const handleSaveOnly = useCallback(async () => {
    if (isSaving || !isDirty) {
      return;
    }
    const success = await saveCard();
    if (success) {
      finalizeSaveSnapshot();
    }
  }, [finalizeSaveSnapshot, isDirty, isSaving, saveCard]);

  const requestClose = useCallback(() => {
    if (!open || isSaving) {
      return;
    }
    if (!isDirty) {
      onOpenChange(false);
      return;
    }
    console.log("[Card] request close dirty → confirm");
    setIsConfirmCloseOpen(true);
  }, [isDirty, isSaving, onOpenChange, open]);

  const handleRootOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (nextOpen) {
        onOpenChange(true);
        return;
      }
      requestClose();
    },
    [onOpenChange, requestClose]
  );

  const openSaveTemplateDialog = useCallback(() => {
    if (!card) return;
    setIsSaveTemplateDialogOpen(true);
  }, [card]);

  const handleTemplateDialogConfirm = useCallback(
    async ({ label, description }: { label: string; description?: string }) => {
      setIsTemplateSubmitting(true);
      const success = await handleSaveTemplate({ label, description });
      setIsTemplateSubmitting(false);
      if (success) {
        setIsSaveTemplateDialogOpen(false);
      }
    },
    [handleSaveTemplate]
  );

  useEffect(() => {
    if (!open) {
      setIsConfirmCloseOpen(false);
    }
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) {
        return;
      }
      if (isConfirmCloseOpen) {
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        requestClose();
        pushCardHudAction(
          event,
          isDirty ? "Fermer (confirm)" : "Fermer la card"
        );
        return;
      }
      const isSaveCombo =
        (event.key === "s" || event.key === "S") &&
        (event.ctrlKey || event.metaKey);
      if (isSaveCombo) {
        event.preventDefault();
        event.stopPropagation();
        if (!isSaving && isDirty) {
          console.log("[Card] save via Ctrl+S");
          void handleSaveOnly();
          pushCardHudAction(event, "Sauvegarder la card");
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => {
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [
    handleSaveOnly,
    isConfirmCloseOpen,
    isDirty,
    isSaving,
    open,
    requestClose,
  ]);

  useEffect(() => {
    if (!isConfirmCloseOpen) {
      return;
    }
    const handleConfirmKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented) {
        return;
      }
      const key = event.key.toLowerCase();
      if (key !== "y" && key !== "n" && key !== "s") {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      if (key === "n") {
        setIsConfirmCloseOpen(false);
        pushCardHudAction(event, "Annuler la fermeture");
        return;
      }
      if (key === "y") {
        setIsConfirmCloseOpen(false);
        onOpenChange(false);
        pushCardHudAction(event, "Confirmer la fermeture");
        return;
      }
      if (key === "s") {
        if (isSaving || !isDirty) {
          return;
        }
        pushCardHudAction(event, "Sauvegarder et fermer");
        void (async () => {
          const success = await saveCard();
          if (success) {
            finalizeSaveSnapshot();
            setIsConfirmCloseOpen(false);
            onOpenChange(false);
          }
        })();
      }
    };
    window.addEventListener("keydown", handleConfirmKey, true);
    return () => {
      window.removeEventListener("keydown", handleConfirmKey, true);
    };
  }, [
    finalizeSaveSnapshot,
    isConfirmCloseOpen,
    isDirty,
    isSaving,
    onOpenChange,
    saveCard,
  ]);

  useEffect(() => {
    // Si le dialog n'est pas ouvert ou qu'on n'a pas le contexte complet,
    // on reset les handlers et on repasse en contexte board si possible.
    if (!open || !card || !projectId) {
      registerCardActionHandlers(null);
      if (boardId && projectId) {
        setCommandBoardContext(projectId, boardId);
      }
      return;
    }

    // Contexte card pour le Command Center
    if (boardId) {
      setCommandCardContext(projectId, boardId, card.id);
    }

    // On construit l'objet handlers exposé au Command Center
    const handlers: CardActionHandlers = {
      openInObsidian: () => {
        if (!onOpenInObsidian) return;
        onOpenInObsidian();
      },

      isInsideModule: structureState.isStructureMode,
      isMetadataVisible: showMetadata,

      toggleInsideModule: () => {
        handleStructureModeRequest(!structureState.isStructureMode);
      },

      addChecklist: addChecklistModule,
      addMeetingNotes: addMeetingNotesModule,
      addTextarea: addTextareaModule,
      addFileContext: addFileContextModule,
      addChecklistTask: handleChecklistCommandInsertAfter,
      addChecklistSubTask: handleChecklistCommandInsertChild,
      removeChecklistTask: handleChecklistCommandRemove,

      // Pareil : à brancher sur ta vraie logique d’affichage des métadatas
      toggleMetadata: () => {
        // Exemple :
        // setShowMetadata((prev) => !prev);
        console.warn("[CardDialog] toggleMetadata non implémenté");
      },

      saveTemplate: () => {
        openSaveTemplateDialog();
      },
    };

    // On enregistre les handlers pour le Command Center
    registerCardActionHandlers(handlers);

    // Cleanup : on reset les handlers et on repasse en contexte board
    return () => {
      registerCardActionHandlers(null);
      if (boardId && projectId) {
        setCommandBoardContext(projectId, boardId);
      }
    };
  }, [
    boardId,
    card,
    addChecklistModule,
    addFileContextModule,
    addMeetingNotesModule,
    addTextareaModule,
    handleChecklistCommandInsertAfter,
    handleChecklistCommandInsertChild,
    handleChecklistCommandRemove,
    openSaveTemplateDialog,
    open,
    projectId,
    onOpenInObsidian,
    registerCardActionHandlers,
    setCommandBoardContext,
    setCommandCardContext,
    showMetadata,
    structureState.isStructureMode,
    handleStructureModeRequest,
  ]);

  return (
    <>
      <DialogPrimitive.Root open={open} onOpenChange={handleRootOpenChange}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 bg-black/50" />
          <DialogPrimitive.Content className="fixed left-1/2 top-1/2 z-50 h-[90vh] w-full max-w-5xl -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-lg border bg-background shadow-xl">
            <div className="flex h-full flex-col">
              <header className="border-b px-6 py-4">
                <DialogPrimitive.Title className="sr-only">
                  {title?.trim() || "Titre de la carte"}
                </DialogPrimitive.Title>
                {card ? (
                  <div className="space-y-1">
                    <div className="flex items-center gap-3 text-xs uppercase tracking-wide text-muted-foreground">
                      <span className="rounded bg-primary/10 px-2 py-1 text-primary">
                        {typeof card.yaml?.type === "string"
                          ? card.yaml.type
                          : "—"}
                      </span>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {card.id}
                      </span>
                    </div>
                    <div className="flex flex-col gap-1">
                      {isEditingTitle ? (
                        <input
                          ref={titleInputRef}
                          type="text"
                          className="w-full rounded-md border px-3 py-2 text-lg font-semibold focus:outline-none focus:ring-2 focus:ring-primary"
                          placeholder="Titre de la carte"
                          value={title}
                          onChange={(event) => setTitle(event.target.value)}
                          disabled={!card}
                          onBlur={() => setIsEditingTitle(false)}
                          onKeyDown={(event) => {
                            if (event.key === "Enter") {
                              event.preventDefault();
                              setIsEditingTitle(false);
                            }
                          }}
                        />
                      ) : (
                        <button
                          type="button"
                          className="w-full rounded-md border border-transparent bg-transparent px-3 py-2 text-left text-lg font-semibold text-foreground hover:border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                          onClick={() => card && setIsEditingTitle(true)}
                          disabled={!card}
                        >
                          {title?.trim() || "Titre de la carte"}
                        </button>
                      )}
                      <p className="font-mono text-xs text-muted-foreground">
                        {card.path}
                      </p>
                      {onOpenInObsidian && (
                        <button
                          type="button"
                          className="inline-flex w-fit items-center rounded border border-primary/40 px-3 py-1 text-xs font-medium text-primary hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
                          onClick={onOpenInObsidian}
                        >
                          Ouvrir dans Obsidian
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Sélectionne une carte pour démarrer.
                  </p>
                )}
              </header>

              <div className="flex-1 overflow-y-auto px-6 py-4">
                {error && (
                  <p className="mb-4 rounded border border-destructive bg-destructive/10 px-3 py-2 text-sm text-destructive">
                    {error}
                  </p>
                )}

                <div className="flex flex-col gap-6 lg:flex-row">
                  {canRenderModules && resolvedProjectId && currentCardId ? (
                    <ModulesPanel
                      modules={modules}
                      projectId={resolvedProjectId}
                      cardId={currentCardId}
                      selectedModuleId={selectedModuleId}
                      isInsideMode={isInsideMode}
                      structureState={structureState}
                      structureSelectionId={structureState.currentModuleId}
                      onRequestEmptyCleanup={requestEmptyModuleCleanup}
                      onKeepModuleAlive={keepModuleAlive}
                      onModuleInteractionChange={handleModuleInteractionChange}
                      commandScopeId={CARD_DIALOG_SCOPE}
                      disabled={disabled}
                      registerModuleRef={registerModuleRef}
                      focusModuleContainer={focusModuleContainer}
                      focusFirstInteractiveElement={focusFirstInteractiveElement}
                      onModuleClick={handleModuleClick}
                      onModuleFocus={handleModuleFocus}
                      onModuleDragStart={handleModuleDragStart}
                      onModuleDragOver={handleModuleDragOver}
                      onModuleDrop={handleModuleDrop}
                      onModuleDragEnd={handleModuleDragEnd}
                      onMoveModule={baseMoveModule}
                      onRemoveModule={removeModule}
                      onTextareaChange={handleTextareaChange}
                      checklistHandlers={{
                        onAddRootItem: handleChecklistAddItem,
                        onInsertAfter: handleChecklistInsertAfter,
                        onInsertChild: handleChecklistInsertChild,
                        onToggleItem: handleChecklistToggleItem,
                        onRemoveItem: handleChecklistRemoveItem,
                        onLabelChange: handleChecklistItemLabelChange,
                        onIndentItem: handleChecklistIndentItem,
                        onOutdentItem: handleChecklistOutdentItem,
                      }}
                      fileContextHandlers={{
                        onFileChange: handleFileContextChange,
                        onAddFile: handleFileContextAddFile,
                        onRemoveFile: handleFileContextRemoveFile,
                      }}
                      onModuleSectionChange={handleModuleSectionChange}
                      onChecklistItemFocus={(moduleId, itemId) =>
                        setActiveChecklistItem({ moduleId, itemId })
                      }
                      checklistFocusRequest={checklistFocusRequest}
                      onChecklistFocusRequestHandled={() =>
                        setChecklistFocusRequest(null)
                      }
                      activeChecklistItem={activeChecklistItem}
                    />
                  ) : (
                    <div className="flex-1 rounded border border-dashed p-6 text-sm text-muted-foreground">
                      Sélectionne une carte pour éditer ses modules.
                    </div>
                  )}

                  <ActionsPanel
                    disabled={disabled}
                    isInsideMode={structureState.isStructureMode}
                    showMetadata={showMetadata}
                    onToggleMetadata={() => setShowMetadata((prev) => !prev)}
                    onToggleMode={(nextInside) => {
                      handleStructureModeRequest(Boolean(nextInside));
                    }}
                    onAddChecklist={addChecklistModule}
                    onAddMeetingNotes={addMeetingNotesModule}
                    onAddTextarea={addTextareaModule}
                    onAddFileContext={addFileContextModule}
                    onAddDate={addDateModule}
                    metadataPreview={metadataPreview}
                    onSaveTemplate={card ? openSaveTemplateDialog : undefined}
                    onModuleSectionChange={handleModuleSectionChange}
                  />
                </div>
              </div>

              <footer className="flex flex-col gap-2 border-t px-6 py-4 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  className="rounded border px-4 py-2 text-sm"
                  onClick={requestClose}
                >
                  Annuler
                </button>
                <button
                  type="button"
                  className="rounded bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
                  onClick={handleSave}
                  disabled={disabled || !isDirty}
                >
                  {isSaving ? "Enregistrement…" : "Enregistrer"}
                </button>
              </footer>
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
      <SaveTemplateDialog
        open={isSaveTemplateDialogOpen}
        onOpenChange={setIsSaveTemplateDialogOpen}
        defaultLabel={title?.trim() || card?.id || "Nouveau template"}
        onConfirm={handleTemplateDialogConfirm}
        isSubmitting={isTemplateSubmitting}
      />
      <AlertDialog
        open={isConfirmCloseOpen}
        onOpenChange={setIsConfirmCloseOpen}
      >
        <AlertDialogContent
          onEscapeKeyDown={(event) => {
            event.preventDefault();
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>Modifications non sauvegardees</AlertDialogTitle>
            <AlertDialogDescription>
              Des changements ne sont pas enregistres. Y pour abandonner, N pour
              rester, S pour sauvegarder puis fermer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setIsConfirmCloseOpen(false)}>
              Rester (N)
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setIsConfirmCloseOpen(false);
                onOpenChange(false);
              }}
            >
              Abandonner (Y)
            </AlertDialogAction>
            <AlertDialogAction
              onClick={async () => {
                if (isSaving || !isDirty) {
                  return;
                }
                const success = await saveCard();
                if (success) {
                  finalizeSaveSnapshot();
                  setIsConfirmCloseOpen(false);
                  onOpenChange(false);
                }
              }}
            >
              Sauvegarder (S)
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
