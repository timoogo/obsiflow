# UI_GUIDE ObsiFlow

L'objectif est d'avoir une UI propre, moderne, basée **au maximum sur shadcn/ui**.

## Principes

- Utiliser les composants shadcn/ui dès que possible :
  - `Button`, `Card`, `ScrollArea`, `Dialog`, `DropdownMenu`, `Tabs`, `Tooltip`, `Input`, `Textarea`, `Skeleton`, etc.
- Utiliser Tailwind pour le layout (flex, grid, spacing, responsive).
- Éviter les éléments HTML bruts s'il existe un composant shadcn équivalent.

## Page /board

- La page principale `/board` doit afficher :
  - le nom du projet
  - les colonnes dans l'ordre défini par `columnsOrder`
  - les cartes dans chaque colonne selon `cardIds`
  - idéalement une zone dédiée aux cartes invalides

- Layout recommandé :
  - un header simple (titre du projet, sélection de workspace/projet plus tard)
  - un conteneur horizontal scrollable (`ScrollArea`) pour les colonnes
  - chaque colonne affichée dans un `Card` shadcn
  - les cartes affichées dans des sous-cards ou des blocs avec une bordure

- Chargement :
  - Utiliser `Skeleton` shadcn pour les états de chargement du board.

- Actions (plus tard) :
  - Bouton d'ajout de carte dans chaque colonne (Button shadcn)
  - Édition d'une carte via `Dialog` ou `Sheet`
  - Drag & drop (à implémenter plus tard, en respectant la structure `BoardDTO`)

## Couleurs

- Les couleurs des colonnes peuvent provenir :
  - de `column.settings.color`
  - ou de `cardTypes[type].color`
  - ou d'une couleur par défaut dans `_global_settings.md`

- Le thème global du board peut utiliser `settings.themeColor` comme accent principal.
