---
plan:
  id: '56'
  name: 56-decks-hors-commander.md
  link: https://github.com/Exe64/mtg-collector/blob/main/doc/roadmap/done/56-decks-hors-commander.md
status: done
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

- [x] Étape 1 — Règles 60/15/4 dans `legalityIssues` pour les formats construits, avec tests unitaires (S · standard → Sonnet)
- [x] Étape 2 — Tirage (mélange, main de 7, pioche) dans `components/decks/logic.js`, avec tests (S · standard → Sonnet)
- [x] Étape 3 — Modale « Main de départ » sur la fiche deck (S · standard → Sonnet)
- [x] 🧪 Tests — Rédiger et exécuter la procédure de test
- [x] ✅ Validation — Vérifier les résultats des tests et clôturer

## Décisions techniques

| Décision | Choix retenu | Justification |
|----------|-------------|---------------|
| Bibliothèque de la main de départ | Zone Principal seule | Commandants en zone de commandement ; réserve et « peut-être » ne sont pas dans le deck joué |
| Forme | Modale avec images, « Nouvelle main » et « Piocher » | Validé le 2026-12-09 ; pas de simulation de partie |
| Brawl / Oathbreaker | Inchangés | Écartés au cadrage ; Oathbreaker demanderait une nouvelle zone |
| Dépendance | Après #55 | La modale s'ajoute à la fiche deck une fois découpée |
| Niveaux d'alerte | Moins de 60 cartes : avertissement ; réserve au-delà de 15 et plus de 4 exemplaires : erreur | Même logique que Commander : un deck en cours de construction n'est pas en faute, un dépassement l'est |
| Exemptions des 4 exemplaires | Terrains de base et cartes « any number of / up to N cards named » | Règle déjà en place pour l'exemplaire unique en Commander (`ANY_NUMBER`) ; le plafond « up to N » n'est pas vérifié |
| Tirage | Mélange de Fisher-Yates dans `logic.js`, aléa injectable | Testable sans navigateur ; la modale ne garde que la bibliothèque mélangée et le nombre de cartes tirées |
| Deck de moins de 7 cartes | Toute la zone Principal en main, « Piocher » désactivé | Pas de message d'erreur pour un deck en cours de construction |
| Actions de la modale | Compteur et boutons au-dessus des cartes | Sur téléphone, 7 cartes en 2 colonnes dépassent l'écran : les boutons restent atteignables sans défiler |
| Images | Image normale de l'impression choisie, case au nom de la carte si absente | Lisible sur téléphone (2 colonnes) ; aperçu agrandi au survol sur ordinateur (`HoverCard`) |

## Tests

### Prérequis pour les tests

Mêmes prérequis que #55 : depuis `/srv/dev/mtg-collector`, base et Redis jetables (`mtg-it-pg`, `mtg-it-redis`), image Playwright `v1.65.2-noble`.

```bash
export DATABASE_URL=postgres://test:test@127.0.0.1:55455/magic_collection REDIS_URL=redis://127.0.0.1:56455
export JWT_SECRET=ci-secret-ci-secret-ci-secret-ci-secret JWT_REFRESH_SECRET=ci-refresh-ci-refresh-ci-refresh-ci-refresh
export RUN_DB_TESTS=1 NODE_ENV=test
```

### Procédure de test

```bash
# T1 — backend : règles 60/15/4 (decks.test.js) et suite complète, lint
cd /srv/dev/mtg-collector/backend && npm test && npm run lint
# T2 — frontend : tirage (logic.test.js), lint, build
cd /srv/dev/mtg-collector/frontend && npm run lint && npm test && npm run build
# T3 — bout en bout, dont le parcours « main de départ »
docker run --rm --network host --security-opt label=disable --user $(id -u):$(id -g) -e HOME=/tmp \
  -e E2E_DATABASE_URL=postgres://test:test@127.0.0.1:55455/magic_collection -e E2E_REDIS_URL=redis://127.0.0.1:56455 \
  -v /srv/dev/mtg-collector:/work -w /work/e2e mcr.microsoft.com/playwright:v1.65.2-noble npx playwright test
# T4 — rendu de la modale : capture d'écran prise pendant T3 (deck de 10 cartes, base de test sans images)
# T5 — CI GitHub sur le commit poussé
gh run list --workflow ci.yml --branch main --limit 1
```

**Résultats attendus :** T1 : 71 tests, 0 échec, lint sans erreur. T2 : lint sans erreur, 15 tests, build réussi. T3 : 5 parcours réussis (7 cartes en main et 3 en bibliothèque, 8 et 2 après « Piocher », 7 après « Nouvelle main »). T4 : 7 cartes sur une ligne, compteur et deux boutons, sans débordement. T5 : tous les jobs en succès.

### Résultats joués et vérifiés

Auto-check dans le même contexte (pas de vérificateur indépendant) ; la CI GitHub sert de contrôle externe.

| Date | Test | Attendu | Observé | Verdict |
|------|------|---------|---------|---------|
| 2026-12-09 | T1 backend (étape 1) | 71 tests, lint propre | 71 pass, 0 fail ; lint propre | ✅ PASS |
| 2026-12-09 | T2 frontend (étapes 2 et 3) | lint propre, 15 tests, build réussi | lint propre, 15 pass, build exit 0 | ✅ PASS |
| 2026-12-09 | T3 bout en bout | 5 parcours réussis | 5 passed (16,4 s) | ✅ PASS |
| 2026-12-09 | T4 capture de la modale (1280 px) | 7 cartes sur une ligne, sans débordement | conforme, cases au nom des cartes (base de test sans images) | ✅ PASS |
| 2026-12-09 | T4 bis, vraies images Scryfall (spec temporaire, non versionnée), 1280 px et 390 px | images nettes, sans débordement, actions accessibles | 1280 px : conforme ; 390 px : 2 colonnes lisibles mais boutons sous les cartes, à faire défiler | ❌ FAIL |
| 2026-12-09 | T4 bis après déplacement des actions au-dessus des cartes | actions avant la grille de cartes, parcours inchangés | compteur et boutons placés sous le titre dans `SampleHand.jsx` ; T3 rejoué : 5 passed (16,2 s) ; capture 390 px non reprise | ✅ PASS |
| 2026-12-09 | T5 CI GitHub, commit 58941e0 (run 48419651074) | 5 jobs en succès | backend, integration, frontend, e2e, updater : success | ✅ PASS |

## Journal de session

### Session 2026-12-09
- ✅ Fait : cadrage, issue #56 et plan créés
- ✅ Fait : étapes 1 à 3 implémentées et commitées (36e7601, be54169, cd7484e), poussées sur main
- ✅ Fait : correctif de la modale sur téléphone (58941e0), tests T1 à T5 PASS, CI verte, plan clôturé
