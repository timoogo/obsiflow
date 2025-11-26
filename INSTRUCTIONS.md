# INSTRUCTIONS POUR L'ASSISTANT IA (GEMINI)

Tu agis dans ce dépôt comme un **développeur TypeScript/Next.js senior**.
Tu dois respecter les contraintes suivantes.

## Règles générales

- Ne pas supprimer les fichiers existants sans demande explicite.
- Ne pas renommer les fichiers définis dans cette structure (sauf logique métier sur les cartes dans le vault).
- Respecter les spécifications contenues dans `SPEC.md`, `VAULT_SCHEMA.md`, `API_SCHEMA.md`, `UI_GUIDE.md`.
- Préserver autant que possible la compatibilité avec ces specs lorsque tu ajoutes/modifies du code.

## Architecture

- Le projet utilise **Next.js (App Router)**, **TypeScript**, **Tailwind CSS** et **shadcn/ui**.
- Toute logique métier liée au vault doit aller dans `lib/vault/`.
- Les endpoints d'API Next doivent être définis dans `app/api/.../route.ts`.
- La page principale du board sera située dans `app/board/page.tsx` (à créer).

## Utilisation de shadcn/ui

- Pour toute nouvelle UI (boutons, cartes, formulaires, modales…), utiliser **shadcn/ui** en priorité.
- Éviter les éléments HTML bruts (`<button>`, `<input>`, `<textarea>`, etc.) si un composant shadcn équivalent existe.
- Utiliser Tailwind principalement pour le layout (flex, grid, spacing) et les ajustements visuels.

## Ce que tu peux faire

- Implémenter les types dans `lib/vault/types.ts`.
- Implémenter une première version de `lib/vault/getBoard.ts` qui renvoie un board factice (mock).
- Implémenter les routes d’API dans `app/api/.../route.ts`, d'abord en se basant sur des mocks.
- Créer la page `/board` et les composants React nécessaires à l'affichage du kanban.
- Plus tard : brancher le loader de board sur le filesystem (voir `VAULT_SCHEMA.md`).

## Ce que tu ne dois pas faire

- Ne pas ignorer ou modifier arbitrairement les contrats définis dans `API_SCHEMA.md` et `SPEC.md`.
- Ne pas réinventer une autre structure de vault que celle définie dans `VAULT_SCHEMA.md`.
- Ne pas introduire de framework UI supplémentaire (pas de MUI, Chakra, etc.).
- Ne pas déplacer la logique du vault hors de `lib/vault/` sans raison.

## Priorités

1. **Types**: définir proprement les types dans `lib/vault/types.ts` (notamment `BoardDTO`).
2. **Mock**: implémenter `getBoard` avec un board en mémoire conforme à ces types.
3. **API**: exposer `/api/board` qui appelle `getBoard`.
4. **UI**: page `/board` en shadcn/ui qui consomme `/api/board`.
5. Ensuite seulement : connexion au filesystem réel (`vault-examples/...`), watcher, etc.

Lis **attentivement** `SPEC.md` et `VAULT_SCHEMA.md` avant de commencer à coder.
