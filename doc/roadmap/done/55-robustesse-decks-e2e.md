---
plan:
  id: '55'
  name: 55-robustesse-decks-e2e.md
  link: https://github.com/Exe64/mtg-collector/blob/main/doc/roadmap/done/55-robustesse-decks-e2e.md
status: done
date: 2026-12-09
description: >
  Noms français reconnus dans les listes collées, clics −/+ des terrains de base
  jamais perdus, test de bout en bout Playwright versionné avec job CI, et
  DeckDetail.jsx découpé en composants.
priority: medium
complexity: M
intent: null
depends_on: []
blocks: ['56']
scope:
  modules:
    - backend/src/services/decks.js
    - backend/src/services/deckCheck.js
    - frontend/src/pages/DeckDetail.jsx
    - frontend/src/components/decks/
    - e2e/
    - .github/workflows/ci.yml
  patterns: []
issue:
  id: 55
  url: https://github.com/Exe64/mtg-collector/issues/55
---

# [🛡️] Plan #55 - Robustesse des decks et test de bout en bout

## Objectif

Lever les deux limites connues laissées par #52 et #53, mettre dans le dépôt un test de bout en bout des parcours principaux, et ramener la fiche deck à une taille lisible.

## Constats

- `resolvePrintings` (`backend/src/services/decks.js`) ne compare que le nom anglais (`lower(split_part(c.name, ' // ', 1))`). Appelants : `addCardsByName` (import et ajout de deck), `resolveAliases`, `resolveIds` (packs de lands). `cards.name_fr` existe, rempli par `syncFrenchNames`.
- `BasicLands` (`DeckDetail.jsx`) accumule les clics 400 ms ; le nettoyage de l'effet annule l'envoi au démontage (commentaire `ponytail:` en place).
- Les parcours navigateur ont été joués jusqu'ici par un script Playwright hors dépôt (#31).
- `DeckDetail.jsx` : 711 lignes, 11 composants dans un seul fichier.

## Périmètre

### Inclus
- Résolution des noms : nom anglais exact d'abord, repli sur le nom français ; contrôle du chemin de Vérif deck
- Envoi des clics −/+ en attente quand on quitte la fiche deck
- Test de bout en bout Playwright dans `e2e/` : connexion, ajout à la collection, import de deck ; job CI
- Découpage de `DeckDetail.jsx` en composants sous `frontend/src/components/decks/`, sans changement de comportement

### Hors scope
- Tests unitaires de composants React
- Refonte visuelle ou fonctionnelle de la fiche deck
- Recherche approximative des noms (fautes de frappe)

## Étapes

- [x] Étape 1 — Noms français reconnus dans les listes collées : repli sur `name_fr` dans `resolvePrintings`, chemin de Vérif deck contrôlé, test (S · standard → Sonnet)
- [x] Étape 2 — Clics −/+ des terrains de base envoyés au démontage de la fiche deck (XS · standard → Sonnet)
- [x] Étape 3 — Test de bout en bout Playwright dans `e2e/` (connexion, ajout à la collection, import de deck) et job CI (M · standard → Sonnet)
- [x] Étape 4 — `DeckDetail.jsx` découpé en composants sous `components/decks/`, sans changement de comportement (S · standard → Sonnet)
- [x] 🧪 Tests — Rédiger et exécuter la procédure de test
- [x] ✅ Validation — Vérifier les résultats des tests et clôturer

## Décisions techniques

| Décision | Choix retenu | Justification |
|----------|-------------|---------------|
| Noms français | Correction dans `resolvePrintings`, nom anglais exact prioritaire | Un seul point de passage pour toutes les listes collées ; un nom anglais ne peut pas être détourné par un homonyme français |
| Test de bout en bout | Playwright dans `e2e/`, job CI dédié, cartes insérées en base de test | Validé le 2026-12-09 ; aucun appel à Scryfall, donc reproductible |
| Ordre | Test de bout en bout avant le découpage | Le test sert de filet au déplacement de code |
| Vérif deck | Noms traduits dans la route `POST /api/decks/check`, pas dans `checkDeck` | `checkDeck` sert aussi au calcul de possession des decks enregistrés (noms déjà anglais) : pas de requête de plus sur ces chemins |
| Nom français ambigu | La carte la plus jouée (rang EDHREC) | 35 noms français sont partagés par plusieurs cartes dans la base réelle |
| Coût du repli | Parcours séquentiel de `cards`, seulement s'il reste des noms inconnus en anglais | 156 ms mesurés sur 120 000 cartes ; même coût que les recherches par nom existantes, pas d'index ajouté |
| Recherche de cartes dans le test de bout en bout | Réponse de `/api/cards/search` simulée côté navigateur | Seul appel à Scryfall des parcours ; les écritures passent par la vraie API |
| Base du test de bout en bout | Variables dédiées `E2E_DATABASE_URL` / `E2E_REDIS_URL`, obligatoires | Le test vide la base : un `DATABASE_URL` de production présent dans l'environnement n'est jamais utilisé |
| Clics en attente | Envoi au démontage du composant ; fermeture d'onglet non couverte | Commentaire `ponytail:` dans `BasicLands.jsx` : `keepalive` sur la requête si le besoin apparaît |

## Tests

### Prérequis pour les tests

Depuis `/srv/dev/mtg-collector`. Base et Redis jetables (conteneurs `mtg-it-pg` et `mtg-it-redis`), image Playwright déjà présente sur la machine.

```bash
docker run -d --name mtg-it-pg -e POSTGRES_DB=magic_collection -e POSTGRES_USER=test -e POSTGRES_PASSWORD=test -p 127.0.0.1:55455:5432 postgres:16-alpine
docker run -d --name mtg-it-redis -p 127.0.0.1:56455:6379 redis:8-alpine
export DATABASE_URL=postgres://test:test@127.0.0.1:55455/magic_collection REDIS_URL=redis://127.0.0.1:56455
export JWT_SECRET=ci-secret-ci-secret-ci-secret-ci-secret JWT_REFRESH_SECRET=ci-refresh-ci-refresh-ci-refresh-ci-refresh
export RUN_DB_TESTS=1 NODE_ENV=test
```

### Procédure de test

```bash
# T1 — backend : tests unitaires et d'intégration (dont decks.test.js, noms français)
cd /srv/dev/mtg-collector/backend && npm run migrate && npm test && npm run lint
# T2 — frontend : lint, tests de logique, build
cd /srv/dev/mtg-collector/frontend && npm run lint && npm test && npm run build
# T3 — bout en bout (runner Playwright en conteneur : la machine n'est pas une distribution prise en charge)
docker run --rm --network host --security-opt label=disable --user $(id -u):$(id -g) -e HOME=/tmp \
  -e E2E_DATABASE_URL=postgres://test:test@127.0.0.1:55455/magic_collection -e E2E_REDIS_URL=redis://127.0.0.1:56455 \
  -v /srv/dev/mtg-collector:/work -w /work/e2e mcr.microsoft.com/playwright:v1.65.2-noble npx playwright test
# T4 — contre-épreuve du correctif des clics : même commande que T3 sans le correctif de l'étape 2
# T5 — CI GitHub sur le commit poussé (jobs backend, integration, frontend, e2e, updater)
gh run list --workflow ci.yml --branch main --limit 1
```

**Résultats attendus :** T1 : 70 tests, 0 échec, lint sans erreur. T2 : lint sans erreur, 14 tests, build réussi. T3 : 4 parcours réussis. T4 : le parcours « terrains de base » échoue, les trois autres passent. T5 : tous les jobs en succès.

### Résultats joués et vérifiés

Auto-check dans le même contexte (pas de vérificateur indépendant) ; la CI GitHub sert de contrôle externe.

| Date | Test | Attendu | Observé | Verdict |
|------|------|---------|---------|---------|
| 2026-12-09 | T1 backend (étape 1) | 70 tests, lint propre | 70 pass, 0 fail ; « No issues found » | ✅ PASS |
| 2026-12-09 | Noms français sur la base réelle (lecture seule) | foudre, contresort, anneau solaire résolus | Lightning Bolt, Counterspell, Sol Ring ; 156 ms | ✅ PASS |
| 2026-12-09 | T3 bout en bout, 1ʳᵉ exécution | 4 parcours réussis | 1 réussi, parcours 2 en échec : collection groupée par extension, puis variante mobile masquée ciblée | ❌ FAIL (test) |
| 2026-12-09 | T3 après correction des sélecteurs du test | 4 parcours réussis | 4 passed (16,7 s) | ✅ PASS |
| 2026-12-09 | T4 contre-épreuve sans le correctif de l'étape 2 | parcours 4 en échec | 3 passed, 1 failed (aucune requête POST envoyée) | ✅ PASS |
| 2026-12-09 | T2 frontend après découpage (étape 4) | lint propre, 14 tests, build réussi | lint propre, 14 pass, build exit 0 | ✅ PASS |
| 2026-12-09 | T3 après découpage (étape 4) | 4 parcours réussis | 4 passed (27,7 s) | ✅ PASS |
| 2026-12-09 | T5 CI GitHub, commit ef6741a (run 48418432346) | 5 jobs en succès | backend, integration, frontend, e2e, updater : success | ✅ PASS |

## Journal de session

### Session 2026-12-09
- ✅ Fait : cadrage, issue #55 et plan créés
- ✅ Fait : étapes 1 à 4 implémentées et commitées (19765f4, fd58e9a, 68066a8, ef6741a), poussées sur main
- ✅ `DeckDetail.jsx` : 726 → 210 lignes ; 8 fichiers sous `frontend/src/components/decks/`
- ✅ Fait : tests T1 à T5 PASS, CI verte dont le nouveau job e2e, plan clôturé
