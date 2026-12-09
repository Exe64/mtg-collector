---
plan:
  id: '55'
  name: 55-robustesse-decks-e2e.md
  link: https://github.com/Exe64/mtg-collector/blob/main/doc/roadmap/55-robustesse-decks-e2e.md
status: active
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

- [ ] Étape 1 — Noms français reconnus dans les listes collées : repli sur `name_fr` dans `resolvePrintings`, chemin de Vérif deck contrôlé, test (S · standard → Sonnet)
- [ ] Étape 2 — Clics −/+ des terrains de base envoyés au démontage de la fiche deck (XS · standard → Sonnet)
- [ ] Étape 3 — Test de bout en bout Playwright dans `e2e/` (connexion, ajout à la collection, import de deck) et job CI (M · standard → Sonnet)
- [ ] Étape 4 — `DeckDetail.jsx` découpé en composants sous `components/decks/`, sans changement de comportement (S · standard → Sonnet)
- [ ] 🧪 Tests — Rédiger et exécuter la procédure de test
- [ ] ✅ Validation — Vérifier les résultats des tests et clôturer

## Décisions techniques

| Décision | Choix retenu | Justification |
|----------|-------------|---------------|
| Noms français | Correction dans `resolvePrintings`, nom anglais exact prioritaire | Un seul point de passage pour toutes les listes collées ; un nom anglais ne peut pas être détourné par un homonyme français |
| Test de bout en bout | Playwright dans `e2e/`, job CI dédié, cartes insérées en base de test | Validé le 2026-12-09 ; aucun appel à Scryfall, donc reproductible |
| Ordre | Test de bout en bout avant le découpage | Le test sert de filet au déplacement de code |

## Tests

### Prérequis pour les tests

### Procédure de test

### Résultats joués et vérifiés

| Date | Test | Attendu | Observé | Verdict |
|------|------|---------|---------|---------|

## Journal de session

### Session 2026-12-09
- ✅ Fait : cadrage, issue #55 et plan créés
- 📋 Prochain : étape 1
