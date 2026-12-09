---
plan:
  id: '56'
  name: 56-decks-hors-commander.md
  link: https://github.com/Exe64/mtg-collector/blob/main/doc/roadmap/56-decks-hors-commander.md
status: active
date: 2026-12-09
description: >
  Règles de construction 60/15/4 pour les formats construits et tirage d'une
  main de départ depuis la fiche deck, tous formats.
priority: medium
complexity: M
intent: null
depends_on: ['55']
blocks: []
scope:
  modules:
    - backend/src/services/decks.js
    - backend/test/decks.test.js
    - frontend/src/components/decks/
    - frontend/src/pages/DeckDetail.jsx
  patterns: []
issue:
  id: 56
  url: https://github.com/Exe64/mtg-collector/issues/56
---

# [🃏] Plan #56 - Decks hors Commander : règles 60/15/4 et main de départ

## Objectif

Hors Commander, un deck n'a que le contrôle de légalité carte par carte (laissé hors périmètre par #31). Ce plan ajoute les règles de construction des formats à 60 cartes et un tirage de main de départ pour juger une liste.

## Périmètre

### Inclus
- `legalityIssues` : 60 cartes minimum au principal, réserve de 15 maximum, 4 exemplaires maximum par carte (principal + réserve) hors terrains de base et cartes à nombre libre
- Formats concernés : Standard, Pioneer, Modern, Legacy, Vintage, Pauper, Historic, Timeless, Premodern, Old School, Penny Dreadful
- Main de départ, tous formats : modale ouverte depuis la fiche deck, images des cartes, « Nouvelle main » et « Piocher »

### Hors scope
- Brawl, Standard Brawl et Oathbreaker (contrôle carte par carte inchangé)
- Mulligan avec cartes remises sous la bibliothèque, simulation de tours, statistiques de tirage
- Réservation d'exemplaires (décision de #31 inchangée)

## Étapes

- [ ] Étape 1 — Règles 60/15/4 dans `legalityIssues` pour les formats construits, avec tests unitaires (S · standard → Sonnet)
- [ ] Étape 2 — Tirage (mélange, main de 7, pioche) dans `components/decks/logic.js`, avec tests (S · standard → Sonnet)
- [ ] Étape 3 — Modale « Main de départ » sur la fiche deck (S · standard → Sonnet)
- [ ] 🧪 Tests — Rédiger et exécuter la procédure de test
- [ ] ✅ Validation — Vérifier les résultats des tests et clôturer

## Décisions techniques

| Décision | Choix retenu | Justification |
|----------|-------------|---------------|
| Bibliothèque de la main de départ | Zone Principal seule | Commandants en zone de commandement ; réserve et « peut-être » ne sont pas dans le deck joué |
| Forme | Modale avec images, « Nouvelle main » et « Piocher » | Validé le 2026-12-09 ; pas de simulation de partie |
| Brawl / Oathbreaker | Inchangés | Écartés au cadrage ; Oathbreaker demanderait une nouvelle zone |
| Dépendance | Après #55 | La modale s'ajoute à la fiche deck une fois découpée |

## Tests

### Prérequis pour les tests

### Procédure de test

### Résultats joués et vérifiés

| Date | Test | Attendu | Observé | Verdict |
|------|------|---------|---------|---------|

## Journal de session

### Session 2026-12-09
- ✅ Fait : cadrage, issue #56 et plan créés
- 📋 Prochain : étape 1, après clôture de #55
