---
plan:
  id: '62'
  name: 62-consultation-hors-ligne.md
  link: https://github.com/Exe64/mtg-collector/blob/main/doc/roadmap/62-consultation-hors-ligne.md
status: active
date: 2026-12-09
description: >
  Copie locale en lecture seule de la collection et de la wishlist, mise à jour
  une fois par jour, consultable sans réseau par un écran de recherche dédié.
priority: high
complexity: M
intent: null
depends_on: ['61']
blocks: []
scope:
  modules:
    - backend/src/routes/collection.js
    - frontend/src/stores/auth.js
    - frontend/src/App.jsx
    - frontend/src/pages/
    - e2e/
  patterns: []
issue:
  id: 62
  url: https://github.com/Exe64/mtg-collector/issues/62
---

# [📴] Plan #62 - Consultation hors ligne de la collection et de la wishlist

## Objectif

Seule la coquille de l'application est disponible hors ligne. En boutique ou en bourse sans réseau, impossible de vérifier si une carte est possédée, en quelle version, où elle est rangée, ni si elle est recherchée : c'est l'un des trois usages de PRODUCT.md.

## Périmètre

### Inclus
- Copie compacte servie par l'API : collection (34 977 lignes aujourd'hui, environ 3 Mo, 0,6 Mo compressée) et wishlist
- Téléchargement à l'ouverture si la copie a plus de 24 h, bouton de mise à jour, date de la copie affichée
- Démarrage sans réseau : écran de recherche hors ligne par nom français ou anglais
- Copie effacée à la déconnexion
- Parcours hors ligne dans le test de bout en bout

### Hors scope
- Decks hors ligne
- Modification de données hors ligne (ajout, retrait, file d'attente de synchronisation)
- Images de cartes hors ligne

## Étapes

- [ ] Étape 1 — Copie compacte servie par l'API : collection et wishlist en une réponse (S · standard → Sonnet)
- [ ] Étape 2 — Téléchargement à l'ouverture si la copie a plus de 24 h, stockage sur l'appareil, bouton de mise à jour et date affichée (S · standard → Sonnet)
- [ ] Étape 3 — Démarrage sans réseau : écran de recherche hors ligne sur la copie locale, effacée à la déconnexion (M · standard → Sonnet)
- [ ] Étape 4 — Parcours hors ligne ajouté au test de bout en bout (S · standard → Sonnet)
- [ ] 🧪 Tests — Rédiger et exécuter la procédure de test
- [ ] ✅ Validation — Vérifier les résultats des tests et clôturer

## Décisions techniques

| Décision | Choix retenu | Justification |
|----------|-------------|---------------|
| Données | Collection et wishlist | Validé le 2026-12-09 ; decks écartés |
| Fraîcheur | Automatique une fois par jour, bouton, date affichée | Validé le 2026-12-09 ; principe produit « dire la fraîcheur des données » |
| Accès sans mot de passe | Copie lisible sur l'appareil tant que le compte n'est pas déconnecté ; la déconnexion l'efface | Validé le 2026-12-09 ; hors ligne, aucune authentification n'est possible |
| Dépendance | Après #61 | La copie embarque la wishlist avec quantité et prix cible |

## Tests

### Prérequis pour les tests

### Procédure de test

### Résultats joués et vérifiés

| Date | Test | Attendu | Observé | Verdict |
|------|------|---------|---------|---------|

## Journal de session

### Session 2026-12-09
- ✅ Fait : cadrage, issue #62 et plan créés
- 📋 Prochain : étape 1 (#61 clôturé le 2026-12-10)
