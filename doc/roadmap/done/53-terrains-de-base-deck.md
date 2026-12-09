---
plan:
  id: '53'
  name: 53-terrains-de-base-deck.md
  link: https://github.com/Exe64/mtg-collector/blob/main/doc/roadmap/done/53-terrains-de-base-deck.md
status: done
date: 2026-12-09
description: >
  Decks : le nom exact remonte en tête de la recherche de cartes, et une rangée
  « Terrains de base » (−/+ et nombre par terrain) évite de passer par la recherche.
priority: medium
complexity: S
intent: null
depends_on: []
blocks: []
scope:
  modules:
    - backend/src/services/cards.js
    - backend/src/routes/cards.js
    - frontend/src/pages/DeckDetail.jsx
    - frontend/src/components/decks/logic.js
  patterns: []
issue:
  id: 53
  url: https://github.com/Exe64/mtg-collector/issues/53
---

# Plan #53 - Ajouter des terrains de base à un deck sans galère

## Objectif

Ajouter des terrains de base à un deck (importé ou non) en un geste : la recherche propose la carte dont le nom est exactement le terme tapé, et la fiche deck offre un réglage direct par terrain de base.

## Cause constatée

`GET /api/cards/search` interroge Scryfall en `order=name` : les cartes dont le nom *contient* le terme sortent par ordre alphabétique. Pour « mountain », Mountain est 10ᵉ (derrière Call the Mountain Chocobo, Goblin Mountaineer, Madblind Mountain…) et `AddCard` ne garde que 8 résultats. Un clic n'ajoute en plus qu'un exemplaire.

## Décisions

- Tri côté backend, sur la route de recherche en `unique=cards` : nom exact, puis noms commençant par le terme, puis le reste (ordre Scryfall conservé à rang égal). Tous les champs de recherche en profitent (deck, page Ajouter, packs de lands).
- Le terme comparé est la requête sans ses filtres Scryfall (`id<=r`, `t:land`, `-t:basic`…).
- Rangée « Terrains de base » sur la fiche deck, zone Principal : −/+ et nombre modifiable par terrain.
- Terrains affichés : les 5 de base, limités à l'identité du commandant quand il y en a un ; Wastes pour un commandant incolore. Enneigés : par la recherche.
- Ajout sur la ligne existante du deck (même impression) ; sans ligne, ajout par nom (impression possédée, sinon la moins chère).
- Les clics −/+ s'accumulent 400 ms puis partent en une requête par terrain ; le nombre saisi part à la sortie du champ (un champ vidé ne retire rien).
- Retrait : depuis la dernière ligne du terrain (plusieurs impressions possibles), ligne supprimée à zéro.
- Hors périmètre : terrains enneigés dans la rangée, répartition automatique des basiques (déjà couverte par les packs de lands).

## Étapes

- [x] Backend : nom exact en tête des résultats de `GET /api/cards/search` (XS · standard → Sonnet)
- [x] Frontend : rangée « Terrains de base » sur la fiche deck (S · standard → Sonnet)
- [x] 🧪 Tests
- [x] ✅ Validation

## Tests

### Prérequis pour les tests

- Tests 1 à 4 : depuis `/srv/dev/mtg-collector`, sans service à lancer (le test 3 interroge l'API publique Scryfall).
- Tests 5 à 7 : instance reconstruite avec le code du plan (`docker compose up -d --build` depuis `/srv/dev/mtg-collector`), un deck Commander avec commandant et un deck sans commandant.

### Procédure et résultats joués

| # | Procédure | Attendu | Résultat |
|---|---|---|---|
| 1 | `cd backend && npm test && npx eslint src test` | Aucun échec ; `nameMatchFirst` : nom exact, préfixe, filtres ignorés, nom français, face avant | ✅ 2026-12-09 — 34 tests, 32 réussis, 0 échec, 2 sautés (intégration, sans base) ; lint propre |
| 2 | `cd frontend && npm test && npm run lint && npx vite build` | Aucun échec ; `basicLandOps` : ajout par nom ou sur la ligne existante, retrait réparti, suppression à zéro | ✅ 2026-12-09 — 14/14, lint propre, build OK |
| 3 | Scryfall réel (`unique=cards`, `order=name`, `include_multilingual`) passé dans `nameMatchFirst` pour `mountain`, `mountain id<=r`, `island id<=ub`, `forest`, `plains id<=w`, `swamp`, `wastes id<=c`, `montagne`, `forêt id<=g` | Le terrain de base en 1ʳᵉ position | ✅ 2026-12-09 — 9/9 en tête (avant tri : Mountain 10ᵉ, Swamp 10ᵉ, Forest 8ᵉ) |
| 4 | Même contrôle avec `mountain id<=u` | Mountain absente (identité du commandant, plan #51) | ✅ 2026-12-09 — absente |
| 5 | UI : deck importé, taper « mountain » dans « Ajouter une carte » | Mountain en premier résultat | ✅ validé par l'utilisateur (2026-12-09) |
| 6 | UI : rangée « Terrains de base » — cliquer + plusieurs fois, saisir un nombre, cliquer − jusqu'à zéro | Le compteur suit aussitôt ; la liste du deck se met à jour ; la ligne disparaît à zéro | ✅ validé par l'utilisateur (2026-12-09) |
| 7 | UI : deck avec commandant bicolore, commandant incolore, sans commandant | Seuls les terrains de l'identité ; Wastes ; les 5 | ✅ validé par l'utilisateur (2026-12-09) |

## Validation

Validé par l'utilisateur le 2026-12-09 (tests 5 à 7 OK, instance reconstruite sur le commit `a72e817`). Plan clôturé.

## Limites connues

- Quitter la fiche deck dans les 400 ms qui suivent un clic −/+ perd les clics en attente.
- Dans un deck Commander, la recherche ne propose pas un terrain hors de l'identité du commandant (filtre du plan #51).
