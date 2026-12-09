---
plan:
  id: '54'
  name: 54-documentation-nom-mtg-collector.md
  link: https://github.com/Exe64/mtg-collector/blob/main/doc/roadmap/54-documentation-nom-mtg-collector.md
status: active
date: 2026-12-09
description: >
  Documentation alignée sur le nom « MTG Collector » ; PRODUCT.md complété des
  écrans et sources de données ajoutés depuis sa rédaction.
priority: low
complexity: XS
intent: null
depends_on: []
blocks: []
scope:
  modules:
    - PRODUCT.md
    - DESIGN.md
    - backend/API.md
    - doc/roadmap/roadmap.md
    - .impeccable/design.json
    - backend/package.json
    - frontend/package.json
  patterns: []
issue:
  id: 54
  url: https://github.com/Exe64/mtg-collector/issues/54
---

# [📚] Plan #54 - Documentation alignée sur « MTG Collector »

## Objectif

La documentation porte deux noms : le README et l'application installée disent « MTG Collector », le reste dit « Magic Collection Manager ». PRODUCT.md ignore aussi les écrans livrés depuis (#4, #31, #52). Un seul nom, et une fiche produit qui décrit l'application telle qu'elle est.

## Périmètre

### Inclus
- PRODUCT.md : nom, écrans (Decks, fiche deck, Packs de lands, Commandants, fiche commandant, Sécurité), sources EDHREC et Commander Spellbook
- Nom « MTG Collector » dans roadmap.md, DESIGN.md, backend/API.md, .impeccable/design.json et les descriptions des package.json

### Hors scope
- Noms techniques : paquets `magic-collection-backend` / `magic-collection-frontend`, base `magic_collection`
- Commentaire de la migration initiale (migration déjà appliquée)
- Mention `_archives/` de roadmap.md (convention du suivi de plans)

## Étapes

- [ ] Étape 1 — PRODUCT.md : nom, écrans manquants, sources EDHREC et Commander Spellbook (XS · standard → Sonnet)
- [ ] Étape 2 — Nom aligné dans roadmap.md, DESIGN.md, backend/API.md, .impeccable/design.json et les descriptions des package.json (XS · standard → Sonnet)
- [ ] 🧪 Tests — Rédiger et exécuter la procédure de test
- [ ] ✅ Validation — Vérifier les résultats des tests et clôturer

## Décisions techniques

| Décision | Choix retenu | Justification |
|----------|-------------|---------------|
| Nom canonique | « MTG Collector » | Déjà affiché par l'application, le manifeste PWA et le README (validé le 2026-12-09) |
| Noms techniques | Inchangés | Renommer les paquets ou la base toucherait les lockfiles et le déploiement, sans gain |

## Tests

### Prérequis pour les tests

### Procédure de test

### Résultats joués et vérifiés

| Date | Test | Attendu | Observé | Verdict |
|------|------|---------|---------|---------|

## Journal de session

### Session 2026-12-09
- ✅ Fait : cadrage, issue #54 et plan créés
- 📋 Prochain : étape 1
