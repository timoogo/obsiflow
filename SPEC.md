# SPEC ObsiFlow

Ce document décrit les règles de fonctionnement d'ObsiFlow : structure du vault, cartes, colonnes, settings, et format du board renvoyé par `/api/board`.

## 1. Structure du Vault ObsiFlow (moderne)

*(Version officielle – source de vérité filesystem)*

Un projet Obsiflow est un vault Obsidian enrichi de conventions strictes :

- un fichier global de settings  
- des colonnes racines  
- un système de branches  
- la possibilité de boards isolés  
- une structure claire pour la lecture/écriture par le backend  

### 📁 Structure minimale d’un projet Obsiflow

```txt
<project-root>/
├── _global_settings.md          # Settings principaux du projet (YAML strict)
│
├── todo/                        # Colonne racine : cartes en "à faire"
│   ├── card-xxxx.md
│   └── ...
├── doing/                       # Colonne racine : en cours
│   └── ...
├── done/                        # Colonne racine : terminées
│   └── ...
│
├── branches/                    # Toutes les branches du projet
│   └── <branch-name>/
│       ├── _branch_settings.md  # (optionnel) Override local
│       │
│       ├── branch/              # Board principal de la branch (Jira-like)
│       │   ├── todo/
│       │   ├── doing/
│       │   ├── done/
│       │   └── (éventuels dossiers custom)
│       │
│       └── isolated/            # Boards isolés (documentation, explorations…)
│           └── <board-name>/
│               ├── todo/
│               ├── doing/
│               ├── done/
│               └── _column_settings.md (optionnel)
│
└── _templates/                  # Templates de cartes et modules (optionnel)
    ├── cards/
    └── addons/
```

---

## 2. Fichiers de Settings (YAML strict)

Obsiflow utilise un système à trois niveaux de configuration.  
Toujours en YAML pur (pas de markdown libre dans les fichiers).

### 2.1. `_global_settings.md` — Settings du projet (obligatoire)

Ce fichier existe à la racine du vault.  
Il contient les informations maîtresses du projet, dont :

```yaml
projectId: "therese-gaultier.com-v3"
projectName: "Site Thérèse Gaultier"

columnsOrder:
  - todo
  - doing
  - done

cardsOrder:
  todo: []
  doing: []
  done: []
```

#### Rôles clés

- Définir les colonnes du board racine.  
- Définir **l’ordre persistant des cards** (source de vérité).  
- Définir les `cardTypes` et leurs contraintes.  
- Définir les options globales (`settings`).  

---

### 2.2. `_branch_settings.md` — Override local à une branch (optionnel)

Localisé dans :

```
branches/<branch-name>/_branch_settings.md
```

Il permet de surcharger certains paramètres du projet pour cette branch :

- `columnsOrder` spécifiques  
- `cardsOrder` locaux  
- configuration d’affichage  
- metadata  

Si absent → fallback vers `_global_settings.md`.

---

### 2.3. `_column_settings.md` — Settings d’un board spécifique (optionnel)

Localisé dans :

```
branches/<branch>/branch/_column_settings.md
branches/<branch>/isolated/<board>/_column_settings.md
```

Permet par exemple :

- couleurs locales  
- icônes locales  
- labels dédiés  
- règles d’affichage  

Fallback complet :

```
_column_settings.md
  ↓
_branch_settings.md
  ↓
_global_settings.md
```

---

## 3. Colonnes du Board

Dans tout board (racine, branch ou isolated) :

- Une colonne est un dossier (`todo/`, `doing/`, `done/`).  
- Une colonne contient uniquement :  
  - des cartes `.md`  
  - éventuellement un `_column_settings.md`  

Les colonnes racines du projet sont celles définies dans `columnsOrder`.

---

## 4. Cartes (fichiers Markdown)

Une carte est un fichier `.md` **sans tiret bas** (`_`).  
Elle vit toujours dans une colonne.

```yaml
---
type: task
title: "Mon titre"
_sys:
  id: "uuid"
  createdAt: "ISO"
  updatedAt: "ISO"
  lastColumn: "todo"
---
Contenu libre…
```

Le nom encode le type : `task-xxxxx.md`.

---

## 5. Branches Obsiflow

### 5.1. Structure d’une branche

```txt
branches/<branch-name>/
│
├── _branch_settings.md    # optionnel
│
├── branch/                # board principal (workflow)
│   ├── todo/
│   ├── doing/
│   ├── done/
│
└── isolated/              # boards documentaires isolés
    └── <board-name>/
        ├── todo/
        ├── doing/
        ├── done/
```

► Les branches servent :  
- à isoler du travail,  
- à créer des boards parallèles,  
- à documenter explorations / concepts.  

---

## 6. Système d’ordre : `cardsOrder`

C’est le système **officiel** utilisé par tous les loaders.

Rôle :

- ordonner les cartes indépendamment du filesystem  
- assurer un ordre stable (reloads, git, Obsidian)  
- supporter insertion à index (`toIndex`)  

Fallback :

```
_column_settings.md
  ↓
_branch_settings.md
  ↓
_global_settings.md
```

---

## 7. Résolution des settings (fallback rules)

Obsiflow applique systématiquement :

```
board-level settings
  ↓
branch-level settings
  ↓
global settings
```

Toujours en YAML strict.