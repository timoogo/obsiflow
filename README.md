# ObsiFlow

ObsiFlow est un proof of concept (POC) de **kanban local** pour Obsidian.

- Les colonnes et les cartes sont stockées dans un **vault Obsidian** sous forme de fichiers Markdown.
- L'application Next.js lit ce vault, normalise les données, et expose un endpoint `/api/board`.
- L'interface (page `/board`) affiche un tableau de type Trello, avec une forte utilisation de **shadcn/ui**.

Ce dépôt est pensé pour être utilisé avec un assistant IA (Gemini) : la structure, les specs et les contrats d'API sont déjà définis.
L'assistant doit **respecter ces fichiers** et les utiliser comme source de vérité.
