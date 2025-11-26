# SPEC ObsiFlow

Ce document décrit les règles de fonctionnement d'ObsiFlow : structure du vault, cartes, colonnes, settings, et format du board renvoyé par `/api/board`.

## 1. Structure globale du vault

Un workspace pointe vers un répertoire `projets/` qui contient plusieurs projets.

Un **projet ObsiFlow valide** :

- est un sous-dossier de `projets/`
- contient au minimum :
  - `_global_settings.md`
  - `todo/_settings.md`
  - `doing/_settings.md`
  - `done/_settings.md`
  - `_extras/_settings.md`
  - `_invalid/` (pour les cartes invalides)

Exemple :

```txt
projets/
  mon-projet/
    _global_settings.md
    _project_notes.md        (facultatif, doc libre)

    todo/
      _settings.md
      task-ae72f91a.md

    doing/
      _settings.md

    done/
      _settings.md

    _extras/
      _settings.md
      mails/
        _settings.md
        bug-921bc421.md
      tests/
        _settings.md
        task-11f4c2de.md

    _invalid/
      task-broken.md
```

Tous les fichiers de **configuration/métadonnées** commencent par `_`.  
Tous les fichiers **cartes** n'ont **pas** de `_` en préfixe.

## 2. `_global_settings.md` (YAML strict)

Uniquement du YAML, pas de markdown libre.

Exemple :

```yaml
---
projectId: "mon-projet"
projectName: "Mon projet"

columnsOrder:
  - todo
  - doing
  - done
  - mails
  - tests

cardsOrder:
  todo:
    - task-ae72f91a
    - task-11f4c2de
  doing: []
  done: []
  mails:
    - bug-921bc421
  tests: []

cardTypes:
  task:
    icon: "list-checks"
    color: "#0ea5e9"
    required:
      - title
    optional:
      - priority
      - assignee
      - estimate

  bug:
    icon: "bug"
    color: "#ef4444"
    required:
      - title
      - severity
    optional:
      - priority

  note:
    icon: "sticky-note"
    color: "#a8a29e"
    required: []
    optional: []

settings:
  themeColor: "#0ea5e9"
  defaultType: "task"
  watcherEnabled: true
  allowExtras: true
  allowInvalidFolder: true
---
```

## 3. `_settings.md` des colonnes

Chaque colonne (fixe ou custom) a un `_settings.md` en **YAML strict**.

Exemple pour `todo/_settings.md` :

```yaml
---
id: "todo"
label: "À faire"
kind: "core"

color: "#0ea5e9"
icon: "list-checks"

wipLimit: 3
allowedTypes:
  - task
  - bug

hidden: false
---
```

Exemple pour `_extras/_settings.md` (racine des colonnes custom) :

```yaml
---
kind: "extras-root"

defaultColor: "#64748b"
defaultIcon: "folder-kanban"
defaultAllowedTypes:
  - task
  - note
allowNewColumns: true
---
```

Fallbacks :

- Colonnes custom : `_extras/<colonne>/_settings.md` → `_extras/_settings.md` → `_global_settings.md`.
- Colonnes core : `todo/_settings.md` → `_global_settings.md`.

## 4. Cartes (fichiers .md)

Une carte est un fichier Markdown **sans préfixe `_`**, dans une colonne (`todo/`, `doing/`, `done/` ou `_extras/<colonne>`).

### 4.1. Nommage des fichiers de carte

Format :

```txt
<type>-<shortuuid>.md
```

Exemples :

- `task-ae72f91a.md`
- `bug-921bc421.md`
- `note-f03a9b22.md`

Le `shortuuid` est dérivé d’un UUID v4, mais tronqué pour rester lisible.

Lorsque le `type` change (et seulement si `oldType !== newType`), le fichier est renommé.
Les infos de dernier renommage sont tracées dans `_sys` (voir plus bas).

### 4.2. YAML minimal d'une carte

Le YAML contient :

- un champ `type` **obligatoire**
- des champs métier libres (ex : `title`, `priority`, `assignee`, etc.)
- un bloc `_sys` réservé au système

Exemple :

```md
---
type: task
title: "Faire le logo"
priority: high

_sys:
  id: "ae72f91a-b380-4218-9d47-08f7c81d1283"
  createdAt: "2025-11-25T12:00:00Z"
  updatedAt: "2025-11-25T12:10:00Z"
  lastColumn: "todo"

  _fromName: "task-ae72f91a.md"
  _toName: "bug-ae72f91a.md"
  _fromType: "task"
  _toType: "bug"

  lastEditor:
    source: "ui"        # "ui" | "obsidian"
    at: "2025-11-25T12:10:00Z"

_autosanitized: true
_autosanitizedReason: "invalid yaml"
---
Contenu libre de la carte…
```

- `_sys` est géré par le moteur (UI + watcher), pas par l’utilisateur.
- `id` est un UUID v4 complet, stable.
- `createdAt` / `updatedAt` sont des timestamps ISO.
- `lastColumn` : dernière colonne connue.
- `_fromName`, `_toName`, `_fromType`, `_toType` : dernier renommage.
- `lastEditor` : info sur la dernière source de modification.
- `_autosanitized` / `_autosanitizedReason` : champs ajoutés automatiquement par le système si une carte avec un YAML invalide est auto-réparée.

Les champs obligatoires supplémentaires pour une carte donnée viennent de la définition de son type dans `cardTypes`.

## 5. Cartes invalides et `_invalid/`

Lorsqu’une carte est invalide (YAML cassé, `type` manquant, schéma non respecté), elle est :

- déplacée physiquement dans `_invalid/` à la racine du projet
- annotée avec un bloc `_trace` dans le YAML

Exemple :

```md
---
_trace:
  from: "todo/task-ae72f91a.md"
  date: "2025-11-25T18:30:00Z"
  reason:
    - "missing type"
    - "invalid YAML"

_corrected: false
---
Contenu éventuellement cassé…
```

Quand elle est corrigée via l’UI :

- elle est replacée à l’emplacement `_trace.from`
- `_corrected` passe à `true`
- `_trace` peut être conservé

L’API `/api/cards/invalid` exploite ces informations.

## 6. BoardDTO renvoyé par `/api/board`

Le board renvoyé par `/api/board` est **normalisé**, avec :

- `columnsOrder` : ordre des colonnes
- `columns` : dictionnaire id → colonne
- `cards` : dictionnaire id → carte
- `invalidCards` : liste des cartes invalides

TypeScript cible :

```ts
type BoardColumnId = string;
type CardId = string;

type BoardDTO = {
  workspace: string;
  projectId: string;
  projectName: string;

  columnsOrder: BoardColumnId[];

  columns: {
    [columnId: string]: {
      id: BoardColumnId;
      path: string;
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

  invalidCards: {
    path: string;
    trace?: {
      from?: string;
      date?: string;
      reason?: string[];
    };
    rawYaml?: string;
  }[];
};
```

## 7. Endpoints API principaux

Voir `API_SCHEMA.md` pour le détail. À minima :

- `GET /api/workspaces`
- `GET /api/projects`
- `GET /api/board`
- (plus tard) `GET /api/columns`, `GET /api/cards`, `GET /api/cards/invalid`
- (plus tard) `POST /api/cards/move`, `POST /api/cards/reorder`, `POST /api/columns/reorder`

Le POC initial se concentre sur :

1. Un `BoardDTO` **mocké** retourné par `/api/board`.
2. Une page `/board` qui consomme ce DTO et affiche un kanban en shadcn/ui.

## 8. Templates de cartes et d'add-ons

Le système permet de définir des modèles pour la création de nouvelles cartes et pour l'insertion de snippets de contenu (add-ons).

### 8.1. Structure des dossiers

Les templates peuvent être définis à deux niveaux :

1.  **Global** : à la racine du dossier des projets. Ces templates s'appliquent à tous les projets.
    ```
    projets/
      _templates/
        cards/
          task.md
          bug.md
        addons/
          checklist.md
    ```
2.  **Local au projet** : à la racine d'un projet spécifique. Ces templates surchargent les templates globaux pour ce projet uniquement.
    ```
    projets/
      mon-projet/
        _templates/
          cards/
            task.md  # Surcharge la version globale de task.md
    ```

Le dossier `_templates/` est ignoré par le `BoardLoader` et n'apparaît pas dans l'UI du board.

### 8.2. Logique de résolution (Fallback)

Quand l'UI demande un template, le système le cherche dans cet ordre de priorité :

1.  **Template local** : `/projets/<nom-du-projet>/_templates/...`
2.  **Template global** : `/projets/_templates/...`
3.  **Fallback généré par le code** : Si aucun fichier n'est trouvé, une version minimale est générée à la volée.

**Exemple pour un type de carte "task" :**
1. Cherche `/projets/mon-projet/_templates/cards/task.md`
2. Sinon, cherche `/projets/_templates/cards/task.md`
3. Sinon, retourne un contenu hardcodé : `---\ntype: task\ntitle: ""\n---\n`

**Exemple pour un add-on "checklist" :**
1. Cherche `/projets/mon-projet/_templates/addons/checklist.md`
2. Sinon, cherche `/projets/_templates/addons/checklist.md`
3. Sinon, retourne un snippet hardcodé, par ex : `## Checklist\n- [ ] Item 1`
