---
plan:
  id: '54'
  name: 54-documentation-nom-mtg-collector.md
  link: https://github.com/Exe64/mtg-collector/blob/main/doc/roadmap/done/54-documentation-nom-mtg-collector.md
status: done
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

- [x] Étape 1 — PRODUCT.md : nom, écrans manquants, sources EDHREC et Commander Spellbook (XS · standard → Sonnet)
- [x] Étape 2 — Nom aligné dans roadmap.md, DESIGN.md, backend/API.md, .impeccable/design.json et les descriptions des package.json (XS · standard → Sonnet)
- [x] 🧪 Tests — Rédiger et exécuter la procédure de test
- [x] ✅ Validation — Vérifier les résultats des tests et clôturer

## Décisions techniques

| Décision | Choix retenu | Justification |
|----------|-------------|---------------|
| Nom canonique | « MTG Collector » | Déjà affiché par l'application, le manifeste PWA et le README (validé le 2026-12-09) |
| Noms techniques | Inchangés | Renommer les paquets ou la base toucherait les lockfiles et le déploiement, sans gain |

## Tests

### Prérequis pour les tests

Depuis `/srv/dev/mtg-collector`, sans service à lancer.

### Procédure de test

```bash
# T1 — plus aucune occurrence de l'ancien nom hors migration initiale et plans
grep -rIn "Magic Collection Manager" --exclude-dir=node_modules --exclude-dir=.git --exclude-dir=graft --exclude-dir=dist --exclude-dir=roadmap . ; grep -n "Magic Collection Manager" doc/roadmap/roadmap.md
# T2 — fichiers JSON modifiés toujours valides
node -e "for (const f of ['backend/package.json','frontend/package.json','.impeccable/design.json']) { JSON.parse(require('fs').readFileSync(f,'utf8')); console.log(f,'JSON ok'); }"
# T3 — PRODUCT.md cite les écrans et sources ajoutés
for s in Decks "Packs de lands" Commandants "Sécurité" EDHREC "Commander Spellbook"; do grep -c "$s" PRODUCT.md; done
```

**Résultats attendus :** T1 : une seule ligne, le commentaire de `backend/migrations/1748736000000_initial-schema.js` (hors périmètre). T2 : trois « JSON ok ». T3 : au moins 1 pour chaque terme.

### Résultats joués et vérifiés

Auto-check dans le même contexte (pas de vérificateur indépendant).

| Date | Test | Attendu | Observé | Verdict |
|------|------|---------|---------|---------|
| 2026-12-09 | T1 ancien nom | seule la migration initiale | 1 ligne : `1748736000000_initial-schema.js:4` | ✅ PASS |
| 2026-12-09 | T2 JSON valides | 3 « JSON ok » | 3 « JSON ok » | ✅ PASS |
| 2026-12-09 | T3 PRODUCT.md | ≥ 1 par terme | 1 pour chacun des 6 termes | ✅ PASS |

## Journal de session

### Session 2026-12-09
- ✅ Fait : cadrage, issue #54 et plan créés
- ✅ Fait : étapes 1 et 2, tests T1 à T3 PASS, plan clôturé
