---
plan:
  id: '52'
  name: 52-packs-de-lands.md
  link: https://github.com/Exe64/mtg-collector/blob/main/doc/roadmap/52-packs-de-lands.md
status: active
date: 2026-12-08
description: >
  Fiche deck : bouton « Pack de lands » qui propose (aperçu) puis ajoute une base
  de terrains (non-basiques populaires + basiques) selon l'identité de couleur,
  en version Éco ou Optimisée.
priority: medium
complexity: M
intent: null
depends_on: []
blocks: []
scope:
  modules:
    - backend/src/services/decks.js
    - backend/src/routes/decks.js
    - backend/src/validation/schemas.js
    - frontend/src/pages/DeckDetail.jsx
  patterns: []
issue:
  id: 52
  url: https://github.com/Exe64/mtg-collector/issues/52
---

# Plan #52 - Packs de lands prêts à ajouter

## Objectif

Ajouter en un clic (après aperçu) la base de terrains d'un deck selon son identité de couleur.

## Décisions

| Dimension | Décision |
|---|---|
| Emplacement | Fiche deck ; couleurs du commandant, sinon cochées à la main |
| Contenu | Scryfall `t:land -t:basic id<=<couleurs> id>1 legal:<format>`, ordre EDHREC, puis basiques |
| Éco / Optimisé | Éco : `eur<=1` ; Optimisé : sans limite |
| Non-basiques | mono 0, bi 8, tri 12, 4-5c 15 ; divisé par 2 hors Commander ; Command Tower en Commander dès 2 couleurs |
| Taille | 36 (formats Commander), 24 sinon, moins les terrains déjà présents ; doublons sautés ; basiques répartis équitablement |
| Aperçu | Liste (possédés / à acheter, coût) puis « Ajouter au deck » |
| Hors périmètre | Fetchlands, terrains utilitaires, packs écrits à la main |

## Étapes

- [x] Backend : `GET /decks/:id/land-pack?tier=eco|opti&colors=` + `POST /decks/:id/cards/bulk`. (S · standard → Sonnet)
- [x] Frontend : bouton, choix des couleurs sans commandant, aperçu, ajout. (S · standard → Sonnet)
- [x] 🧪 Tests
- [ ] ✅ Validation

## Tests

| # | Procédure | Attendu | Résultat |
|---|---|---|---|
| 1 | `node --test test/decks.test.js` : `buildLandPack` (Temur vide, doublons + plafond 36, Modern 24 et non-basiques ÷ 2, incolore → Wastes, deck plein) | Répartition et totaux exacts | ✅ |
| 2 | `npm test` (backend complet) | Aucun échec | ✅ 29 pass, 0 fail |
| 3 | `eslint` + `vite build` frontend | Aucune erreur | ✅ |
| 4 | Dev, deck temporaire Animar (URG) avec Steam Vents + 5 Island : `GET land-pack?tier=opti` | Command Tower en tête, Steam Vents sauté, 30 terrains (36 − 6) | ✅ 12 non-basiques + 6/6/6 basiques |
| 5 | Même deck, `tier=eco` | Non-basiques ≤ 1 € | ✅ (Sulfur Falls 0,28 €… Rockfall Vale 0,92 €) |
| 6 | `POST cards/bulk` du pack Éco, puis fiche deck | 201, aucun inconnu, 36 terrains | ✅ |
| 7 | `GET land-pack` après ajout | Pack vide | ✅ |
| 8 | `POST cards/bulk` avec `cards: []` | 400 | ✅ |
| 9 | UI : bouton « Pack de lands », bascule Éco/Optimisé, couleurs sans commandant, « Ajouter au deck » | Aperçu puis ajout, fiche rechargée | ⏳ à vérifier dans l'app |

## Validation

En attente du test 9 (UI) par l'utilisateur.

## Limites connues

- Les basiques sont répartis à parts égales sans tenir compte de ceux déjà présents.
- Prix indicatif : celui de l'impression renvoyée par Scryfall, pas forcément la moins chère.
