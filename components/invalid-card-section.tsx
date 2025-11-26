"use client";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import type { InvalidCard } from "@/lib/vault/types";
import { AlertTriangle, FileWarning } from "lucide-react";
import { cn } from "@/lib/utils";

// --- API Client (or passed as props) ---
// This is intentionally left out to be passed via props or context from the parent
// The onRestore and onDelete props will handle the API calls.

/**
 * Renders a single item for an invalid card, with a context menu.
 */
function InvalidCardItem({
  card,
  onCardClick,
  onRestore,
  onDelete,
}: {
  card: InvalidCard;
  onCardClick: (card: InvalidCard) => void;
  onRestore: (card: InvalidCard) => void;
  onDelete: (card: InvalidCard) => void;
}) {
  return (
    <ContextMenu>
      <ContextMenuTrigger>
        <div
          className="p-3 rounded-lg bg-slate-800/50 hover:bg-slate-700/80 transition-colors cursor-pointer"
          onClick={() => onCardClick(card)}
        >
          <div className="flex items-center text-sm text-red-400 font-mono">
            <FileWarning className="w-4 h-4 mr-2 flex-shrink-0" />
            <span className="truncate">{card.path}</span>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {card.trace?.reason?.map((reason) => (
              <Badge key={reason} variant="destructive">
                {reason}
              </Badge>
            ))}
          </div>
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuItem onSelect={() => onCardClick(card)}>
          Voir la carte (lecture seule)
        </ContextMenuItem>
        {card.trace?.from && (
          <ContextMenuItem onSelect={() => onRestore(card)}>
            Restaurer dans la colonne d’origine
          </ContextMenuItem>
        )}
        <ContextMenuSeparator />
        <ContextMenuItem
          className="text-red-400"
          onSelect={() => onDelete(card)}
        >
          Supprimer définitivement
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}

interface InvalidCardsSectionProps {
    cards: InvalidCard[];
    onCardClick: (card: InvalidCard) => void;
    onRestore: (card: InvalidCard) => void;
    onDelete: (card: InvalidCard) => void;
}

/**
 * Renders a section displaying a list of invalid cards.
 */
export const InvalidCardsSection = ({ cards, onCardClick, onRestore, onDelete }: InvalidCardsSectionProps) => {
    if (cards.length === 0) return null;
    return (
      <Card className="mt-4 border-red-500/30 bg-red-950/20">
        <CardHeader>
          <CardTitle className="flex items-center text-red-400">
            <AlertTriangle className="w-5 h-5 mr-2" />
            Cartes Invalides ({cards.length})
          </CardTitle>
          <CardDescription>
            Ces cartes ont des erreurs et ont été déplacées dans le dossier `_invalid`.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ScrollArea className="h-[150px] p-1">
            <div className="space-y-2">
              {cards.map((card) => (
                <InvalidCardItem
                  key={card.path}
                  card={card}
                  onCardClick={onCardClick}
                  onRestore={onRestore}
                  onDelete={onDelete}
                />
              ))}
            </div>
          </ScrollArea>
        </CardContent>
      </Card>
    );
};
