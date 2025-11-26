# VAULT_SCHEMA ObsiFlow

Ce document décrit la structure cible du vault ObsiFlow, utilisée par le moteur pour construire le board.

## 1. Workspaces

Un fichier `workspaces.json` à la racine du projet liste les workspaces :

```json
[
  {
    "name": "Example",
    "path": "./vault-examples/projets"
  }
]
```

Chaque workspace pointe vers un répertoire qui contient un dossier `projets/`.

## 2. Projets

Un **projet valide** est un sous-dossier de `projets/` qui contient :

- `_global_settings.md` (YAML strict)
- `todo/_settings.md`
- `doing/_settings.md`
- `done/_settings.md`
- `_extras/_settings.md`
- `_invalid/` (peut être vide au début)

Exemple :

```txt
projets/
  mon-projet/
    _global_settings.md
    _project_notes.md      (facultatif)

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

## 3. Fichiers de configuration

Règle : tous les fichiers de configuration/métadonnées commencent par `_`.

- `_global_settings.md` : configuration projet globale.
- `_project_notes.md` : documentation libre (markdown).
- `todo/_settings.md`, `doing/_settings.md`, `done/_settings.md` : configuration de colonnes core.
- `_extras/_settings.md` : configuration des colonnes custom.
- `_extras/<colonne>/_settings.md` : configuration d'une colonne custom.
- `_invalid/` : contient des cartes invalides qui ont échoué au parsing/validation.

## 4. Cartes

Une carte est un fichier `.md` **sans `_` en préfixe**, ex :

- `task-ae72f91a.md`
- `bug-921bc421.md`
- `note-f03a9b22.md`

Les cartes vivent dans :

- `todo/`
- `doing/`
- `done/`
- `_extras/<colonne>/`

Les cartes invalides sont déplacées dans `_invalid/`.

Voir `SPEC.md` pour le détail du YAML interne des cartes.
