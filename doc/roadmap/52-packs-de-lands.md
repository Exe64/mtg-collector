---
plan:
  id: '52'
  name: 52-packs-de-lands.md
  link: https://github.com/Exe64/mtg-collector/blob/main/doc/roadmap/52-packs-de-lands.md
status: active
date: 2026-12-08
description: >
  Packs de lands personnels (nommés, couleurs déduites des terrains), créés depuis
  une suggestion auto, un deck, une liste collée ou à vide ; ajout en un clic sur
  la fiche deck avec complément en basiques.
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
    - backend/src/services/landPacks.js
    - backend/src/routes/landPacks.js
    - backend/migrations/
    - frontend/src/pages/DeckDetail.jsx
    - frontend/src/pages/LandPacks.jsx
  patterns: []
issue:
  id: 52
  url: https://github.com/Exe64/mtg-collector/issues/52
---

# Plan #52 - Packs de lands prêts à ajouter

## Objectif

Ajouter en un clic (après aperçu) la base de terrains d'un deck selon son identité de couleur.

## Révision 2026-12-08

Premier essai (packs calculés Éco / Optimisé directement sur la fiche deck) refusé : packs jugés incohérents. Le périmètre passe aux packs personnels, la suggestion auto ne sert plus que de base de départ.

## Décisions

| Dimension | Décision |
|---|---|
| Packs | Nommés, en nombre libre, par utilisateur ; couleurs déduites des terrains du pack |
| Bases de départ | Suggestion auto (Éco / Optimisé, couleurs cochées), terrains d'un deck, liste collée, vide |
| Édition | Page « Packs de lands » (depuis Decks) : quantités, retrait, recherche de terrains, collage ; noms inconnus signalés, basiques et non-terrains écartés |
| Basiques | Hors pack ; complément à l'ajout jusqu'à 36 (Commander) / 24, répartis en tenant compte des basiques déjà présents, couleurs = identité du deck |
| Fiche deck | Packs de même identité d'abord, puis « Autres packs compatibles » (sous-ensembles) ; aperçu puis « Ajouter au deck » ; lien « Créer un pack pour ces couleurs » |
| Suggestion auto | Retirée de la fiche deck, sert uniquement de base |
| Hors périmètre | Partage de packs, packs fournis par défaut |

## Étapes

- [x] ~~Backend : `GET /decks/:id/land-pack?tier=…` + `POST /decks/:id/cards/bulk`~~ (bulk conservé, aperçu Éco/Opti remplacé)
- [x] ~~Frontend : aperçu Éco / Optimisé sur la fiche deck~~ (remplacé)
- [x] Backend : table `land_packs`, CRUD `/api/land-packs`, suggestion `/api/land-packs/suggest`. (M · standard → Sonnet)
- [x] Backend : aperçu `GET /decks/:id/land-pack?pack=` (doublons, basiques équilibrés, possession, prix). (S · standard → Sonnet)
- [x] Frontend : page « Packs de lands » (liste, éditeur, 4 bases). (M · standard → Sonnet)
- [x] Frontend : fenêtre fiche deck (choix du pack, aperçu, ajout, lien de création). (S · standard → Sonnet)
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
| 9 | UI : bouton « Pack de lands », bascule Éco/Optimisé, couleurs sans commandant, « Ajouter au deck » | Aperçu puis ajout, fiche rechargée | ❌ pack jugé incohérent → révision |

### Révision (packs personnels)

| # | Procédure | Attendu | Résultat |
|---|---|---|---|
| 10 | `npm test` backend (dont `buildLandPack` : doublons, plafond 36/24, basiques équilibrés avec l'existant, exemplaire unique en Commander, Wastes, deck plein) | Aucun échec | ✅ 29 pass, 0 fail |
| 11 | `eslint` + `vite build` frontend | Aucune erreur | ✅ |
| 12 | Migration `1750900000000_land-packs` au démarrage du backend | Table créée | ✅ |
| 13 | `GET /land-packs/suggest?colors=UBR&tier=eco` | Non-basiques Grixis ≤ 1 € | ✅ 12 (Command Tower, Sulfur Falls, Dragonskull Summit…) |
| 14 | `POST /land-packs` avec doublon de casse, Island, Sol Ring, nom inconnu | Fusion, basique et non-terrain écartés, inconnu signalé, couleurs UBR déduites | ✅ |
| 15 | `GET /land-packs` | Packs de l'utilisateur avec couleurs | ✅ `tmp Dimir:UB`, `tmp Grixis:UBR` |
| 16 | Deck Nicolas Bolas (UBR) avec Steam Vents + 4 Island : aperçu du pack | Steam Vents sauté, 36 terrains, basiques équilibrés | ✅ 31 ajoutés → Island 11, Swamp 10, Mountain 10 |
| 17 | `PUT` (renommage + Sulfur Falls seule) | Couleurs recalculées | ✅ `UR` |
| 18 | Aperçu avec pack inconnu / création sans nom / suppression | 404 / 400 / 204 | ✅ |
| 19 | UI : page Packs de lands (4 bases, édition, suppression), fenêtre de la fiche deck (même identité puis compatibles, aperçu, ajout, lien de création) | Conforme | ⏳ à vérifier dans l'app |

## Validation

En attente du test 19 (UI) par l'utilisateur.

## Limites connues

- Liste collée : les noms français ne sont pas reconnus (signalés comme inconnus).
