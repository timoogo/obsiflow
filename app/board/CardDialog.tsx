"use client";

import { CardActionHandlers } from "@/command/command.types";
import { useCommandCenterStore } from "@/store/command-center.store";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Card,
  ChecklistModule,
  parseModulesFromCard,
  sanitizeModules,
} from "./card-modules.logic";
import { ActionsPanel } from "./CardDialog.ActionsPanel";
import { ModulesPanel } from "./CardDialog.ModulesPanel";
import { useCardModules } from "./useCardModules";
import { useCardSaving } from "./useCardSaving";
import { SaveTemplateDialog } from "./SaveTemplateDialog";
import type { BoardDescriptor } from "@/lib/obsiflow/board.identity";
import { findChecklistNeighborIds } from "./checklist.tree";
import { useCommandFocusController } from "@/app/shared/command-focus.controller";

const CARD_DIALOG_SCOPE = "card-dialog-modules";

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
}: CardDialogProps) {
  const [title, setTitle] = useState<string>(
    typeof card?.yaml?.title === "string" ? card.yaml.title : ""
  );
  const [showMetadata, setShowMetadata] = useState(false);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [isSaveTemplateDialogOpen, setIsSaveTemplateDialogOpen] = useState(false);
  const [isTemplateSubmitting, setIsTemplateSubmitting] = useState(false);
  const [activeChecklistItem, setActiveChecklistItem] = useState<{
    moduleId: string;
    itemId: string;
  } | null>(null);
  const [checklistFocusRequest, setChecklistFocusRequest] = useState<{
    moduleId: string;
    itemId: string;
    nonce: number;
  } | null>(null);

  const titleInputRef = useRef<HTMLInputElement | null>(null);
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
    handleChecklistAddItem,
    handleChecklistInsertAfter,
    handleChecklistInsertChild,
    handleChecklistIndentItem,
    handleChecklistOutdentItem,
    handleChecklistToggleItem,
    handleChecklistRemoveItem,
    handleChecklistItemLabelChange,
    handleTextareaChange,
    handleFileContextDraftChange,
    handleFileContextAddLink,
    handleFileContextRemoveLink,
    handleModuleDragStart,
    handleModuleDragOver,
    handleModuleDrop: baseHandleModuleDrop,
    handleModuleDragEnd,
  } = useCardModules();

  const requestChecklistItemFocus = useCallback((moduleId: string, itemId: string) => {
    setChecklistFocusRequest({ moduleId, itemId, nonce: Date.now() });
  }, []);

  const moduleRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const registerModuleRef = useCallback((moduleId: string, node: HTMLDivElement | null) => {
    if (node) {
      moduleRefs.current.set(moduleId, node);
    } else {
      moduleRefs.current.delete(moduleId);
    }
  }, []);

  const focusModuleContainer = useCallback((moduleId: string | null) => {
    if (!moduleId) return;
    const target = moduleRefs.current.get(moduleId);
    target?.focus();
  }, []);

  const focusFirstInteractiveElement = useCallback((moduleId: string | null) => {
    if (!moduleId) return false;
    const container = moduleRefs.current.get(moduleId);
    if (!container) return false;
    const selector = "input, textarea, button, select, [contenteditable='true'], [tabindex]";
    const first = container.querySelector<HTMLElement>(selector);
    if (first) {
      first.focus();
      return true;
    }
    return false;
  }, []);

  const {
    activeScope,
    activeParticipantId,
    isInsideParticipant,
    setActiveScope,
    setActiveParticipant,
    enterInside,
    exitInside,
  } = useCommandFocusController();

  const isCardScopeActive = activeScope === CARD_DIALOG_SCOPE;
  const selectedModuleId = isCardScopeActive ? activeParticipantId : null;
  const isInsideMode = isCardScopeActive && isInsideParticipant;

  const handleModuleClick = useCallback(
    (moduleId: string) => {
      if (!isCardScopeActive) {
        setActiveScope(CARD_DIALOG_SCOPE);
      }
      setActiveParticipant(CARD_DIALOG_SCOPE, moduleId);
      exitInside();
    },
    [exitInside, isCardScopeActive, setActiveParticipant, setActiveScope],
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
    [isCardScopeActive, selectedModuleId, setActiveParticipant, setActiveScope],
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
    ],
  );

  const handleModuleSectionChange = (moduleId: string, newSection: string) => {
    setModules((prev) =>
      prev.map((m) =>
        m.id === moduleId
          ? { ...m, section: newSection }
          : m
      )
    );
  };
  
  const addChecklistModule = useCallback(() => {
    const newId = handleAddChecklistModule();
    if (newId) {
      exitInside();
      setActiveScope(CARD_DIALOG_SCOPE);
      setActiveParticipant(CARD_DIALOG_SCOPE, newId);
    }
  }, [exitInside, handleAddChecklistModule, setActiveParticipant, setActiveScope]);

  const addTextareaModule = useCallback(() => {
    const newId = handleAddTextareaModule();
    if (newId) {
      exitInside();
      setActiveScope(CARD_DIALOG_SCOPE);
      setActiveParticipant(CARD_DIALOG_SCOPE, newId);
    }
  }, [exitInside, handleAddTextareaModule, setActiveParticipant, setActiveScope]);

  const addFileContextModule = useCallback(() => {
    const newId = handleAddFileContextModule();
    if (newId) {
      exitInside();
      setActiveScope(CARD_DIALOG_SCOPE);
      setActiveParticipant(CARD_DIALOG_SCOPE, newId);
    }
  }, [exitInside, handleAddFileContextModule, setActiveParticipant, setActiveScope]);

  const addMeetingNotesModule = useCallback(() => {
    const newId = handleAddMeetingNotesModule();
    if (newId) {
      exitInside();
      setActiveScope(CARD_DIALOG_SCOPE);
      setActiveParticipant(CARD_DIALOG_SCOPE, newId);
    }
  }, [exitInside, handleAddMeetingNotesModule, setActiveParticipant, setActiveScope]);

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

  const handleChecklistCommandInsertAfter = useCallback(() => {
    if (!activeChecklistItem || disabled) return;
    const newId = handleChecklistInsertAfter(activeChecklistItem.moduleId, activeChecklistItem.itemId);
    if (newId) {
      requestChecklistItemFocus(activeChecklistItem.moduleId, newId);
    }
  }, [activeChecklistItem, disabled, handleChecklistInsertAfter, requestChecklistItemFocus]);

  const handleChecklistCommandInsertChild = useCallback(() => {
    if (!activeChecklistItem || disabled) return;
    const newId = handleChecklistInsertChild(activeChecklistItem.moduleId, activeChecklistItem.itemId);
    if (newId) {
      requestChecklistItemFocus(activeChecklistItem.moduleId, newId);
    }
  }, [activeChecklistItem, disabled, handleChecklistInsertChild, requestChecklistItemFocus]);

  const handleChecklistCommandRemove = useCallback(() => {
    if (!activeChecklistItem || disabled) return;
    const checklistModule = modules.find(
      (entry): entry is ChecklistModule =>
        entry.id === activeChecklistItem.moduleId && entry.kind === "checklist",
    );
    if (!checklistModule) return;
    const { previous, next } = findChecklistNeighborIds(
      checklistModule.config.items,
      activeChecklistItem.itemId,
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
    setTitle(typeof card?.yaml?.title === "string" ? card.yaml.title : "");
    setIsEditingTitle(false);
    const parsedModules = card
      ? sanitizeModules(parseModulesFromCard(card))
      : [];
    setModules(parsedModules);
    setActiveScope(CARD_DIALOG_SCOPE);
    setActiveParticipant(CARD_DIALOG_SCOPE, parsedModules[0]?.id ?? null);
    exitInside();
    setError(null);
    setShowMetadata(false);
    setActiveChecklistItem(null);
    setChecklistFocusRequest(null);
  }, [
    card,
    exitInside,
    setActiveParticipant,
    setActiveScope,
    setError,
    setModules,
  ]);

  useEffect(() => {
    if (open) {
      if (activeScope !== CARD_DIALOG_SCOPE) {
        setActiveScope(CARD_DIALOG_SCOPE);
      }
      return;
    }
    if (activeScope === CARD_DIALOG_SCOPE) {
      exitInside();
      setActiveParticipant(CARD_DIALOG_SCOPE, null);
    }
  }, [
    activeScope,
    exitInside,
    open,
    setActiveParticipant,
    setActiveScope,
  ]);

  useEffect(() => {
    if (!activeChecklistItem) return;
    const checklistModule = modules.find(
      (entry): entry is ChecklistModule =>
        entry.id === activeChecklistItem.moduleId && entry.kind === "checklist",
    );
    if (!checklistModule) {
      setActiveChecklistItem(null);
    }
  }, [activeChecklistItem, modules]);

  const handleModuleDrop = useCallback(
    (targetId: string) => {
      const result = baseHandleModuleDrop(targetId);
      if (result.moved && result.sourceId) {
        setActiveScope(CARD_DIALOG_SCOPE);
        setActiveParticipant(CARD_DIALOG_SCOPE, result.sourceId);
        requestAnimationFrame(() => {
          if (isInsideMode) {
            if (!enterInside(result.sourceId)) {
              focusFirstInteractiveElement(result.sourceId);
            }
          } else if (!focusFirstInteractiveElement(result.sourceId)) {
            focusModuleContainer(result.sourceId);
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
      setActiveParticipant,
      setActiveScope,
    ],
  );

  useEffect(() => {
    if (isEditingTitle && titleInputRef.current) {
      titleInputRef.current.focus();
      titleInputRef.current.select();
    }
  }, [isEditingTitle]);

  const handleSave = useCallback(async () => {
    const success = await saveCard();
    if (success) {
      onOpenChange(false);
    }
  }, [onOpenChange, saveCard]);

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

      isInsideModule: isInsideMode,
      isMetadataVisible: showMetadata,

      toggleInsideModule: () => {
        if (!selectedModuleId) return;
        setActiveScope(CARD_DIALOG_SCOPE);
        if (isInsideMode) {
          exitInside();
          focusModuleContainer(selectedModuleId);
        } else if (!enterInside(selectedModuleId)) {
          focusFirstInteractiveElement(selectedModuleId);
        }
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
    isInsideMode,
    open,
    projectId,
    onOpenInObsidian,
    registerCardActionHandlers,
    setCommandBoardContext,
    setCommandCardContext,
    showMetadata,
    selectedModuleId,
    exitInside,
    setActiveScope,
    focusModuleContainer,
    enterInside,
    focusFirstInteractiveElement,
  ]);

  return (
    <>
      <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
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
                <ModulesPanel
                  modules={modules}
                  selectedModuleId={selectedModuleId}
                  isInsideMode={isInsideMode}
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
                    onDraftChange: handleFileContextDraftChange,
                    onAddLink: handleFileContextAddLink,
                    onRemoveLink: handleFileContextRemoveLink,
                  }}
                  onModuleSectionChange={handleModuleSectionChange}
                  onChecklistItemFocus={(moduleId, itemId) =>
                    setActiveChecklistItem({ moduleId, itemId })
                  }
                  checklistFocusRequest={checklistFocusRequest}
                  onChecklistFocusRequestHandled={() => setChecklistFocusRequest(null)}
                  activeChecklistItem={activeChecklistItem}
                />

                <ActionsPanel
                  disabled={disabled}
                  isInsideMode={isInsideMode}
                  showMetadata={showMetadata}
                  onToggleMetadata={() => setShowMetadata((prev) => !prev)}
                  onToggleMode={(nextInside) => {
                    if (!selectedModuleId) return;
                    setActiveScope(CARD_DIALOG_SCOPE);
                    if (nextInside) {
                      if (!enterInside(selectedModuleId)) {
                        focusFirstInteractiveElement(selectedModuleId);
                      }
                    } else {
                      exitInside();
                      focusModuleContainer(selectedModuleId);
                    }
                  }}
                  onAddChecklist={addChecklistModule}
                  onAddMeetingNotes={addMeetingNotesModule}
                  onAddTextarea={addTextareaModule}
                  onAddFileContext={addFileContextModule}
                  metadataPreview={metadataPreview}
                  onSaveTemplate={card ? openSaveTemplateDialog : undefined}
                  onModuleSectionChange={handleModuleSectionChange}
                />
              </div>
            </div>

            <footer className="flex flex-col gap-2 border-t px-6 py-4 sm:flex-row sm:justify-end">
              <DialogPrimitive.Close asChild>
                <button
                  type="button"
                  className="rounded border px-4 py-2 text-sm"
                  onClick={() => onOpenChange(false)}
                >
                  Annuler
                </button>
              </DialogPrimitive.Close>
              <button
                type="button"
                className="rounded bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
                onClick={handleSave}
                disabled={disabled}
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
    </>
  );
}
