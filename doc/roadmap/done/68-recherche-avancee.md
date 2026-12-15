---
plan:
  id: '68'
  name: 68-recherche-avancee.md
  link: https://github.com/Exe64/mtg-collector/blob/main/doc/roadmap/done/68-recherche-avancee.md
status: done
date: 2026-12-14
description: >
  Rechercher par critères toutes les cartes existantes via Scryfall, en
  distinguant celles de la collection (badge d'exemplaires) des manquantes.
priority: medium
complexity: M
intent: null
depends_on: []
blocks: []
scope:
  modules:
    - backend/src/routes/cards.js
    - backend/src/services/scryfall.js
    - backend/test/
    - frontend/src/pages/Search.jsx
    - frontend/src/App.jsx
    - frontend/src/pages/Add.jsx
    - e2e/
    - doc/
  patterns: []
issue:
  id: 68
  url: https://github.com/Exe64/mtg-collector/issues/68
---

# [🔎] Plan #68 - Recherche avancée : toutes les cartes, possédées ou manquantes

## Objectif

Trouver par critères toutes les cartes existantes, pas seulement celles de la collection, en voyant d'un coup d'œil celles que je possède et celles qui me manquent.

## Périmètre

### Inclus
- Page « Recherche » (`/search`) dans le menu
- Critères : type de carte, sous-type de créature (autocomplétion sur le catalogue Scryfall), mots-clés, texte de règles, couleurs ou identité, valeur de mana, rareté, édition, légalité par format, champ libre en syntaxe Scryfall
- Possession par `oracle_id` (toutes éditions), badge du nombre d'exemplaires
- Filtre Toutes / Possédées / Manquantes
- Actions : wishlist et page Ajouter pré-remplie pour une carte manquante, Collection filtrée sur le nom pour une carte possédée

### Hors scope
- Force et endurance
- Recherches sauvegardées
- Prix dans les résultats
- Tri personnalisé (ordre Scryfall par nom)

## Étapes

- [x] Étape 1 — Backend : `GET /api/cards/advanced?q=&owned=all|owned|missing&page=` (Scryfall `unique=cards`, au plus 5 pages enchaînées pour Possédées/Manquantes, drapeau « tronqué », nombre d'exemplaires par `oracle_id` en une requête SQL) ; `GET /api/cards/creature-types` (catalogue Scryfall, cache Redis) ; tests d'intégration avec Scryfall simulé (M · standard → Sonnet)
- [x] Étape 2 — Frontend logique : fonction pure formulaire → requête Scryfall (`t:`, sous-type, `kw:`, `o:`, `c:`/`id:`, `mv`, `r:`, `s:`, `f:`, champ brut) et ses tests unitaires (S · standard → Sonnet)
- [x] Étape 3 — Frontend page : `Search.jsx`, route, menu, formulaire, autocomplétion des types de créature, filtre, liste avec badge, actions (wishlist, Ajouter via `?q=`, Collection), « Charger plus », message « affine ta recherche » ; conforme à DESIGN.md (M · standard → Sonnet)
- [x] Étape 4 — Parcours Playwright (recherche, badge, filtre, wishlist) et doc API des nouvelles routes (S · standard → Sonnet)
- [x] 🧪 Tests — Rédiger et exécuter la procédure de test
- [x] ✅ Validation — Vérifier les résultats des tests et clôturer

## Décisions techniques

| Décision | Choix retenu | Justification |
|----------|-------------|---------------|
| Source | Scryfall uniquement | Un seul traducteur de critères ; le champ de syntaxe brute fonctionne pour tous les filtres |
| Force / endurance | Retirées | Non stockées en local ; écartées par l'utilisateur |
| Possession | Même `oracle_id`, toutes éditions | Une ligne par carte ; l'édition exacte se voit dans Collection |
| Filtre Possédées / Manquantes | Pages Scryfall enchaînées, plafond 5 (875 cartes) | Juste sur les recherches raisonnables, sans migration ; au-delà, message « affine ta recherche » |
| Emplacement | Nouvelle page `/search` | Collection et Ajouter restent inchangées |

## Tests

### Prérequis pour les tests

- Une base PostgreSQL et un Redis jetables, jamais ceux de l'instance réelle (ici `mtg-it-pg` sur 55455, `mtg-it-redis` sur 56455). Variables : `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `RUN_DB_TESTS=1`, `NODE_ENV=test`
- Aucune migration nouvelle : le plan n'ajoute pas de colonne
- Parcours de bout en bout : image `mcr.microsoft.com/playwright:v1.65.2-noble` (`--network host`), variables `E2E_DATABASE_URL` et `E2E_REDIS_URL` pointant sur la base jetable

### Procédure de test

| # | Test | Commande | Attendu |
|---|------|----------|---------|
| T1 | Suite backend complète (unitaire et intégration) | `cd backend && npm test` | 0 échec ; `test/integration/search.test.js` passe |
| T2 | Recherche « Toutes » (intégration) | sous-test « toutes : une page… » | 2 cartes de la page 1 ; Elf 1 possédée ×3 via une autre impression du même `oracle_id`, Elf 2 à 0 ; `total` 6, `nextPage` 2, `scanned` 1 |
| T3 | Manquantes et possédées (intégration) | sous-tests « manquantes… », « possédées… » | Manquantes : Elf 2 à 6, 3 pages enchaînées, `nextPage` null ; Possédées : Elf 1 seule ; reprise en page 2 : aucune carte, 2 pages lues |
| T4 | Cache et erreurs (intégration) | sous-tests « cache partagé… », « requête vide… », « types de créature… » | une page déjà lue ne rappelle pas Scryfall ; requête vide : réponse vide sans appel ; 404 Scryfall : liste vide ; syntaxe refusée : 400 « Recherche invalide : vérifie la syntaxe Scryfall. » ; sans jeton : 401 ; catalogue `['Elf','Goblin']`, mis en cache |
| T5 | Traduction du formulaire (unitaire) | `cd frontend && npm test` | 0 échec ; `buildScryfallQuery` : vide sans critère, sous-type et mots-clés cités s'ils contiennent un espace, guillemets retirés du texte, `c>=rg`, `id<=u`, incolore `id:c`, `mv<=0`, ordre nom → … → syntaxe brute |
| T6 | Lint et construction | `cd backend && npm run lint` ; `cd frontend && npm run lint && npm run build` | aucun avertissement, construction réussie |
| T7 | Parcours « recherche avancée » | `npx playwright test` dans `e2e/` | requête `t:creature t:Elf c>=r -t:legendary` affichée et envoyée ; 2 tuiles, badge « 1 exemplaire possédé » ; lien « Mes exemplaires » → `/collection?q=Lightning%20Bolt` ; pas d'indication de parcours sur « Toutes » ; « Manquantes » : 1 tuile, « 175 cartes parcourues sur 400 : affine ta recherche pour aller plus vite. » ; Wishlist : 201, bouton « Dans la wishlist » désactivé, ligne Mountain ×1 en base ; « Ajouter » → `/add?q=Mountain`, champ pré-rempli |
| T8 | Non-régression des autres parcours | idem | 17 parcours au total, tous verts |
| T9 | Intégration continue | `gh run list` sur le commit poussé | jobs verts |

Non couvert : appels réels à Scryfall (simulés partout) ; rendu sur téléphone de la page, vérifié à la lecture du code seulement (grille 2 colonnes, entrée dans la feuille « Plus »).

### Résultats joués et vérifiés

| Date | Test | Attendu | Observé | Verdict |
|------|------|---------|---------|---------|
| 2026-12-15 | T1 | Suite backend, 0 échec | 131/131, 0 échec, 0 ignoré | ✅ PASS |
| 2026-12-15 | T2–T4 | 6 sous-tests de `search.test.js` | 6/6 ok (toutes, manquantes, possédées, cache, erreurs, catalogue) | ✅ PASS |
| 2026-12-15 | T5 | Frontend unitaire, 4 tests `buildScryfallQuery` | 26/26, dont les 4 | ✅ PASS |
| 2026-12-15 | T6 | Lint backend et frontend, build | exit 0 partout, build réussi | ✅ PASS |
| 2026-12-15 | T7–T8 | 17 parcours dont « recherche avancée » | 17 passed (56,6 s), recherche avancée 1,4 s | ✅ PASS |
| 2026-12-15 | T9 | CI verte sur le commit poussé | run 49449434384 sur 58ccdd3 : frontend, backend, integration, e2e, stack, updater verts | ✅ PASS |

## Journal de session

### Session 2026-12-14
- ✅ Fait : analyse du code, cadrage, issue #68 et plan créés
- ✅ Fait : étapes 1 à 4 ; tests T1 à T8 rejoués par un vérificateur indépendant : PASS
- ✅ Fait : commits 52b7181 et 58ccdd3 poussés sur main, CI verte (T9) ; plan validé et clôturé
