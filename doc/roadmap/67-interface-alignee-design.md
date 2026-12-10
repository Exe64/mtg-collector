---
plan:
  id: '67'
  name: 67-interface-alignee-design.md
  link: https://github.com/Exe64/mtg-collector/blob/main/doc/roadmap/67-interface-alignee-design.md
status: active
date: 2026-12-10
description: >
  Appliquer les règles de DESIGN.md là où le code s'en écarte : confirmations,
  icônes, couleur des réussites, pastilles d'état.
priority: low
complexity: S
intent: null
depends_on: ['63', '64', '65', '66']
blocks: []
scope:
  modules:
    - frontend/src/components/admin/UpdateCard.jsx
    - frontend/src/components/collection/CollectionTable.jsx
    - frontend/src/components/decks/EditDeck.jsx
    - frontend/src/components/ui/CardModal.jsx
    - frontend/src/pages/LandPacks.jsx
    - frontend/src/pages/Accounts.jsx
    - frontend/src/pages/Dashboard.jsx
    - frontend/src/pages/Movements.jsx
    - e2e/
  patterns: []
issue:
  id: 67
  url: https://github.com/Exe64/mtg-collector/issues/67
---

# [🎨] Plan #67 - Interface alignée sur DESIGN.md

## Objectif

DESIGN.md fixe des règles que le code enfreint à plusieurs endroits : emojis dans des boutons et des titres, confirmations dans la boîte native du navigateur, messages de réussite dans la teinte réservée aux montants, pastilles d'état lisibles seulement par leur couleur.

## Périmètre

### Inclus
- Six confirmations natives : `frontend/src/components/admin/UpdateCard.jsx:130`, `frontend/src/components/collection/CollectionTable.jsx:47`, `frontend/src/components/decks/EditDeck.jsx:28`, `frontend/src/pages/LandPacks.jsx:269`, `frontend/src/pages/Accounts.jsx:110` et `:120`
- Emojis : boutons de l'Administration (`frontend/src/pages/Accounts.jsx:175`), titres des hausses et des baisses (`frontend/src/pages/Dashboard.jsx:374`, `frontend/src/pages/Movements.jsx:96`), bouton « Alerte prix » (`frontend/src/components/ui/CardModal.jsx:228`), table de collection
- Messages de réussite en teinte `emerald`, qui est le bleu réservé aux montants
- Pastilles d'état de la base et de Redis sans texte pour un lecteur d'écran

### Hors scope
- Toute refonte de mise en page
- Nouveaux composants au-delà de ce que demande une confirmation

## Étapes

- [ ] Étape 1 — Les six confirmations natives du navigateur passent par la fenêtre de l'application (S · standard → Sonnet)
- [ ] Étape 2 — Emojis remplacés par des icônes Lucide (XS · standard → Sonnet)
- [ ] Étape 3 — Messages de réussite dans la couleur prévue par DESIGN.md ; état de la base et de Redis lisible sans dépendre de la couleur (XS · standard → Sonnet)
- [ ] 🧪 Tests — Rédiger et exécuter la procédure de test
- [ ] ✅ Validation — Vérifier les résultats des tests et clôturer

## Décisions techniques

| Décision | Choix retenu | Justification |
|----------|-------------|---------------|
| Ordre | Après #63 à #66 | Ces plans modifient les mêmes fichiers ; passer en dernier évite de reprendre deux fois les mêmes écrans |
| Référence | DESIGN.md tel qu'il est | Les règles sont déjà décidées ; le plan n'en crée aucune |

## Tests

### Prérequis pour les tests

### Procédure de test

### Résultats joués et vérifiés

| Date | Test | Attendu | Observé | Verdict |
|------|------|---------|---------|---------|

## Journal de session

### Session 2026-12-10
- ✅ Fait : analyse du code, cadrage, issue #67 et plan créés
- 📋 Prochain : étape 1, après la clôture de #63 à #66
