# API_SCHEMA ObsiFlow

Ce document décrit les endpoints API principaux utilisés par le front.

## 1. GET /api/workspaces

Retourne la liste des workspaces définis dans `workspaces.json`.

### Réponse

```json
[
  { "name": "Example", "path": "./vault-examples/projets" }
]
```

---

## 2. GET /api/projects

Paramètres (query) :

- `workspace`: nom du workspace (ex: `Example`)

Comportement :

- liste les sous-dossiers de `projets/` qui contiennent `_global_settings.md`.

### Réponse

```json
[
  {
    "id": "mon-projet",
    "name": "Mon projet",
    "path": "./vault-examples/projets/mon-projet"
  }
]
```

---

## 3. GET /api/board

Paramètres (query) :

- `workspace`
- `projectId`

Comportement :

- utilise `lib/vault/getBoard` pour construire un `BoardDTO`.

### Réponse

`BoardDTO` tel que défini dans `SPEC.md`.

---

## 4. Endpoints futurs (non obligatoires pour le premier POC)

- `GET /api/columns`
- `GET /api/cards`
- `GET /api/cards/invalid`
- `POST /api/cards/move`
- `POST /api/cards/reorder`
- `POST /api/columns/reorder`

Ces endpoints devront respecter le même modèle de données (ids, paths, types) que `BoardDTO`.
