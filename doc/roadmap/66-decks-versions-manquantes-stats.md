---
plan:
  id: '66'
  name: 66-decks-versions-manquantes-stats.md
  link: https://github.com/Exe64/mtg-collector/blob/main/doc/roadmap/66-decks-versions-manquantes-stats.md
status: active
date: 2026-12-10
description: >
  Essayer une variante de deck sans rien perdre (duplication, versions) et
  chiffrer ce qui manque ; statistiques de mana et mulligan.
priority: medium
complexity: M
intent: null
depends_on: []
blocks: ['67']
scope:
  modules:
    - backend/src/routes/decks.js
    - backend/src/services/decks.js
    - backend/src/services/deckCheck.js
    - backend/migrations/
    - frontend/src/pages/DeckDetail.jsx
    - frontend/src/pages/DeckCheck.jsx
    - frontend/src/components/decks/
    - e2e/
  patterns: []
issue:
  id: 66
  url: https://github.com/Exe64/mtg-collector/issues/66
---

# [🃏] Plan #66 - Decks : versions, coût des manquantes, statistiques de mana et mulligan

## Objectif

Un deck n'a aucune mémoire : pas de duplication, pas de version, suppression définitive. Vérif deck donne le nombre de cartes manquantes mais pas leur coût, et les statistiques s'arrêtent à la courbe de mana.

## Périmètre

### Inclus
- Duplication et versions : chaque modification ne fait que rafraîchir `updated_at` (`backend/src/routes/decks.js:26`), le schéma n'a que `decks` et `deck_cards` (`backend/migrations/1750500000000_decks.js:7`), la modale ne propose que la suppression (`frontend/src/components/decks/EditDeck.jsx:27`)
- Vérif deck : le résultat ne porte aucun prix (`backend/src/services/deckCheck.js:175`), le tableau n'a que Carte, Besoin, Possédé, Manque (`frontend/src/pages/DeckCheck.jsx:131`), l'envoi en wishlist n'existe que pour un deck enregistré (`backend/src/routes/decks.js:114`)
- Statistiques : `deckStats` ne calcule que la courbe, les couleurs et les types (`frontend/src/components/decks/logic.js:49`) ; l'indicateur `game_changer` est déjà en base (`backend/src/services/cards.js:49`)
- Main de départ : pas de compte des terrains, « Nouvelle main » repart toujours à sept (`frontend/src/components/decks/SampleHand.jsx:27` et `:32`)

### Hors scope
- Liste de sortie du deck par emplacement physique
- Cartes partagées entre decks
- Construction d'un deck à partir de la collection
- Combos présents dans le deck
- Finition modifiable d'une ligne de deck
- Simulation de tours au-delà de la main de départ

## Étapes

- [x] Étape 1 — Bouton « Dupliquer » un deck (XS · standard → Sonnet)
- [ ] Étape 2 — Versions : enregistrer avec un libellé, lister, comparer à l'état actuel (cartes ajoutées, retirées, écart de coût), restaurer ; 20 versions gardées par deck (M · standard → Sonnet)
- [ ] Étape 3 — Vérif deck : prix par carte et total pour compléter, « Copier les manquantes », « Manquantes en wishlist » sans enregistrer le deck ; « Copier les manquantes » aussi sur la fiche deck (S · standard → Sonnet)
- [ ] Étape 4 — Statistiques : coût de mana moyen, terrains face à la cible du format, symboles demandés face aux sources par couleur, Game Changers en Commander (S · standard → Sonnet)
- [ ] Étape 5 — Main de départ : terrains en main et mulligan, premier gratuit en Commander (XS · standard → Sonnet)
- [ ] 🧪 Tests — Rédiger et exécuter la procédure de test
- [ ] ✅ Validation — Vérifier les résultats des tests et clôturer

## Décisions techniques

| Décision | Choix retenu | Justification |
|----------|-------------|---------------|
| Nombre de versions | 20 par deck, la plus ancienne est supprimée au-delà | Validé le 2026-12-10 |
| Mulligan | Inclus, alors qu'il avait été écarté au cadrage de #56 | Validé le 2026-12-10 avec les points decks |
| Sources de mana | L'identité de couleur d'un terrain sert d'approximation | La table `cards` n'a pas de colonne de mana produit ; l'écart est un repère, pas une règle |
| Prix dans Vérif deck | Impression la moins chère, présentée avec la date du dernier relevé | Principe « dire la fraîcheur des données » |

## Tests

### Prérequis pour les tests

### Procédure de test

### Résultats joués et vérifiés

| Date | Test | Attendu | Observé | Verdict |
|------|------|---------|---------|---------|

## Journal de session

### Session 2026-12-10
- ✅ Fait : analyse du code, cadrage, issue #66 et plan créés
- 📋 Prochain : étape 1, après la clôture de #65
