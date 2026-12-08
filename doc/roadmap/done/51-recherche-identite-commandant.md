---
plan:
  id: '51'
  name: 51-recherche-identite-commandant.md
  link: https://github.com/Exe64/mtg-collector/blob/main/doc/roadmap/done/51-recherche-identite-commandant.md
status: done
date: 2026-12-08
description: >
  Decks Commander : la recherche « Ajouter une carte » ne propose que les cartes
  dans l'identité de couleur du commandant (sauf zone Commandant).
priority: medium
complexity: XS
intent: null
depends_on: []
blocks: []
scope:
  modules:
    - frontend/src/pages/DeckDetail.jsx
  patterns: []
issue:
  id: 51
  url: https://github.com/Exe64/mtg-collector/issues/51
---

# Plan #51 - Recherche d'ajout filtrée par l'identité du commandant

## Objectif

Dans un deck d'un format Commander (`COMMANDER_FORMATS` : commander, duel, predh, paupercommander) avec au moins un commandant, les résultats de la recherche d'ajout respectent l'identité de couleur du (des) commandant(s).

## Décisions

- Filtre toujours actif dès qu'un commandant est présent.
- Zone d'ajout « Commandant » : pas de filtre (partenaire / background peuvent apporter des couleurs).
- Filtre Scryfall `id<=<couleurs>` ajouté à la requête ; commandant incolore → `id<=c`.

## Étapes

- [x] `AddCard` reçoit l'identité du deck et ajoute `id<=…` à la requête hors zone Commandant.
- [x] 🧪 Tests
- [x] ✅ Validation

## Tests

| # | Procédure | Attendu | Résultat |
|---|---|---|---|
| 1 | `npx eslint src/pages/DeckDetail.jsx` + `npx vite build` | Aucune erreur | ✅ |
| 2 | Scryfall `counterspell id<=r` (commandant mono-rouge) | Aucun résultat | ✅ 0 (`not_found` → liste vide côté backend) |
| 3 | Scryfall `counterspell id<=ub` (commandant Dimir) | Counterspell | ✅ 1 résultat |
| 4 | Scryfall `lightning bolt id<=c` (commandant incolore) | Aucun résultat | ✅ 0 |
| 5 | Scryfall `contresort id<=ub` (nom français) | Counterspell | ✅ |
| 6 | UI : deck Commander avec commandant, taper « Counterspell » en zone Principal, puis zone Commandant | Absent si hors identité ; présent en zone Commandant | ✅ validé par l'utilisateur (2026-12-08) |

## Validation

Validé par l'utilisateur le 2026-12-08 (test 6 OK). Plan clôturé.
