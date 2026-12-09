---
plan:
  id: '61'
  name: 61-wishlist-achat.md
  link: https://github.com/Exe64/mtg-collector/blob/main/doc/roadmap/61-wishlist-achat.md
status: active
date: 2026-12-09
description: >
  Quantité et prix cible par ligne de wishlist, notification quand la cible est
  atteinte, coût estimé par quantité et liste à copier.
priority: medium
complexity: M
intent: null
depends_on: ['60']
blocks: ['62']
scope:
  modules:
    - backend/migrations/
    - backend/src/routes/wishlist.js
    - backend/src/services/alerts.js
    - backend/src/services/commanders.js
    - frontend/src/pages/Wishlist.jsx
  patterns: []
issue:
  id: 61
  url: https://github.com/Exe64/mtg-collector/issues/61
---

# [🛒] Plan #61 - Wishlist orientée achat

## Objectif

Une ligne de wishlist ne porte qu'une impression et une note. Ce plan en fait une liste d'achat : combien, à quel prix, et un signal quand le prix cible est atteint.

## Périmètre

### Inclus
- Colonnes quantité et prix cible ; modification d'une ligne
- Coût estimé multiplié par la quantité
- « Manquantes en wishlist » (decks, commandants) : quantité manquante reportée
- Prix cible atteint : notification unique (cloche, et Discord via #60), réarmée au changement de prix cible
- Page Wishlist : quantité −/+, prix cible, repère « cible atteinte », « Copier la liste »

### Hors scope
- Wishlist par nom, toutes éditions confondues (une ligne reste une impression)
- Export CSV, lien direct vers Cardmarket
- Historique des achats

## Étapes

- [ ] Étape 1 — Quantité et prix cible : migration, modification d'une ligne, coût estimé par quantité, quantité manquante reportée depuis les decks (S · standard → Sonnet)
- [ ] Étape 2 — Prix cible atteint : notification unique, réarmée au changement de prix cible (S · standard → Sonnet)
- [ ] Étape 3 — Page Wishlist : quantité −/+, prix cible, repère « cible atteinte », « Copier la liste » (M · standard → Sonnet)
- [ ] 🧪 Tests — Rédiger et exécuter la procédure de test
- [ ] ✅ Validation — Vérifier les résultats des tests et clôturer

## Décisions techniques

| Décision | Choix retenu | Justification |
|----------|-------------|---------------|
| Prix cible | Colonnes propres à la wishlist, évaluées par le job de prix | Pas de couplage avec les alertes de prix manuelles (suppression d'une ligne = plus de cible) |
| Notification | Une fois par cible, réarmée si le prix cible change | Même logique que les alertes de prix (déclenchement unique) |
| Export | Texte « quantité nom » copié dans le presse-papiers | Même geste que « Copier la liste » des decks ; collable dans une liste d'achat |
| Dépendance | Après #60 | La notification de cible atteinte emprunte l'envoi Discord |

## Tests

### Prérequis pour les tests

### Procédure de test

### Résultats joués et vérifiés

| Date | Test | Attendu | Observé | Verdict |
|------|------|---------|---------|---------|

## Journal de session

### Session 2026-12-09
- ✅ Fait : cadrage, issue #61 et plan créés
- 📋 Prochain : étape 1 (#60 clôturé le 2026-12-09)
