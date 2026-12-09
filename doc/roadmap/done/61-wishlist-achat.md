---
plan:
  id: '61'
  name: 61-wishlist-achat.md
  link: https://github.com/Exe64/mtg-collector/blob/main/doc/roadmap/done/61-wishlist-achat.md
status: done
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

- [x] Étape 1 — Quantité et prix cible : migration, modification d'une ligne, coût estimé par quantité, quantité manquante reportée depuis les decks (S · standard → Sonnet)
- [x] Étape 2 — Prix cible atteint : notification unique, réarmée au changement de prix cible (S · standard → Sonnet)
- [x] Étape 3 — Page Wishlist : quantité −/+, prix cible, repère « cible atteinte », « Copier la liste » (M · standard → Sonnet)
- [x] 🧪 Tests — Rédiger et exécuter la procédure de test
- [x] ✅ Validation — Vérifier les résultats des tests et clôturer

## Décisions techniques

| Décision | Choix retenu | Justification |
|----------|-------------|---------------|
| Prix cible | Colonnes propres à la wishlist, évaluées par le job de prix | Pas de couplage avec les alertes de prix manuelles (suppression d'une ligne = plus de cible) |
| Notification | Une fois par cible, réarmée si le prix cible change | Même logique que les alertes de prix (déclenchement unique) |
| Export | Texte « quantité nom » copié dans le presse-papiers | Même geste que « Copier la liste » des decks ; collable dans une liste d'achat |
| Dépendance | Après #60 | La notification de cible atteinte emprunte l'envoi Discord |

## Tests

### Prérequis pour les tests

Depuis `/srv/dev/mtg-collector`. Mêmes base et Redis jetables que le plan #60 (conteneurs `mtg-it-pg` et `mtg-it-redis`).

```bash
export DATABASE_URL=postgres://test:test@127.0.0.1:55455/magic_collection REDIS_URL=redis://127.0.0.1:56455
export JWT_SECRET=ci-secret-ci-secret-ci-secret-ci-secret JWT_REFRESH_SECRET=ci-refresh-ci-refresh-ci-refresh-ci-refresh
export RUN_DB_TESTS=1 NODE_ENV=test
```

### Procédure de test

```bash
# T1 — backend : migration, tests (dont integration/wishlist.test.js), lint
cd /srv/dev/mtg-collector/backend && npm run migrate && npm test && npm run lint
# T2 — contre-épreuve : réarmement forcé à chaque modification (`target_notified_at = NULL` sans condition),
#      puis integration/wishlist.test.js
# T3 — frontend : lint, tests de logique, build
cd /srv/dev/mtg-collector/frontend && npm run lint && npm test && npm run build
# T4 — bout en bout (runner Playwright en conteneur), dont le parcours « wishlist »
docker run --rm --network host --security-opt label=disable --user $(id -u):$(id -g) -e HOME=/tmp \
  -e E2E_DATABASE_URL=postgres://test:test@127.0.0.1:55455/magic_collection -e E2E_REDIS_URL=redis://127.0.0.1:56455 \
  -v /srv/dev/mtg-collector:/work -w /work/e2e mcr.microsoft.com/playwright:v1.65.2-noble npx playwright test
# T5 — CI GitHub sur le commit poussé (jobs backend, integration, frontend, e2e, updater)
gh run list --workflow ci.yml --branch main --limit 1
```

**Résultats attendus :** T1 : 88 tests, 0 échec, lint sans avertissement. T2 : le sous-test « réarmement » échoue, les autres passent. T3 : lint propre, 15 tests, build réussi. T4 : 7 parcours réussis. T5 : tous les jobs en succès.

### Résultats joués et vérifiés

Auto-check dans le même contexte (pas de vérificateur indépendant) ; la CI GitHub sert de contrôle externe.

| Date | Test | Attendu | Observé | Verdict |
|------|------|---------|---------|---------|
| 2026-12-09 | `integration/wishlist.test.js` (étapes 1 et 2, écrites ensemble) | 6 sous-tests : quantité et coût, refus de modification, notification unique, réarmement, relais Discord, manquantes d'un deck | 7 pass (6 sous-tests et le test parent), 0 fail | ✅ PASS |
| 2026-12-09 | T1 backend | 88 tests, lint propre | 88 pass, 0 fail ; « No issues found » | ✅ PASS |
| 2026-12-10 | T2 contre-épreuve du réarmement | sous-test « réarmement » en échec | « réarmement » échoue (`1 !== 0`), les 5 autres passent ; fichier restauré, 7 pass | ✅ PASS |
| 2026-12-10 | T3 frontend (étape 3) | lint propre, 15 tests, build réussi | lint propre, 15 pass, build réussi | ✅ PASS |
| 2026-12-10 | T4 bout en bout | 7 parcours réussis | 7 passed (20,0 s) | ✅ PASS |
| 2026-12-10 | Rendu de la page Wishlist (captures 1280 px et 390 px) | quantité −/+, prix cible, repère « Cible atteinte », « Copier la liste » lisibles, sans débordement | conforme aux deux largeurs | ✅ PASS |
| 2026-12-10 | T5 CI GitHub, commit 8732bb1 (run 48426550822) | 5 jobs en succès | backend, integration, frontend, e2e, updater : success | ✅ PASS |

## Journal de session

### Session 2026-12-09
- ✅ Fait : cadrage, issue #61 et plan créés
- ✅ Fait : étapes 1 et 2. Colonnes `quantity`, `target_eur`, `target_notified_at` ; `PATCH /api/wishlist/:id` ; signal « cible atteinte » évalué avec les alertes de prix ; « manquantes en wishlist » reporte la quantité

### Session 2026-12-10
- ✅ Fait : étape 3. Page Wishlist : quantité −/+, prix cible, repère « Cible atteinte », « Copier la liste » (une ligne par nom, impressions regroupées) ; parcours de bout en bout ajouté
- 📝 Décision prise en cours de route : une carte déjà en wishlist voit sa quantité relevée à la quantité manquante du deck, jamais baissée ni additionnée (deux decks qui veulent chacun un exemplaire donnent 1, pas 2)
- 📝 Limite connue : le prix cible se compare au prix non foil (`prices_eur`), comme le prix affiché sur la page
- ✅ Fait : tests et validation, CI verte, plan clôturé
