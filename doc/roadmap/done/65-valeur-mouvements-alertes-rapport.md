---
plan:
  id: '65'
  name: 65-valeur-mouvements-alertes-rapport.md
  link: https://github.com/Exe64/mtg-collector/blob/main/doc/roadmap/done/65-valeur-mouvements-alertes-rapport.md
status: done
date: 2026-12-10
description: >
  Lire l'effet réel des prix sur la collection sans calcul de tête : mouvements
  pondérés, alertes réarmables, courbe complète et rapport hebdomadaire.
priority: medium
complexity: M
intent: null
depends_on: []
blocks: ['67']
scope:
  modules:
    - backend/src/services/collection.js
    - backend/src/services/alerts.js
    - backend/src/services/discord.js
    - backend/src/services/dailyJob.js
    - backend/src/routes/alerts.js
    - backend/src/routes/collection.js
    - frontend/src/pages/Movements.jsx
    - frontend/src/pages/Alerts.jsx
    - frontend/src/pages/Dashboard.jsx
    - frontend/src/components/charts/LineChart.jsx
    - frontend/src/components/ui/Layout.jsx
    - backend/src/services/weeklyReport.js
    - backend/src/services/snapshots.js
    - backend/migrations/
  patterns: []
issue:
  id: 65
  url: https://github.com/Exe64/mtg-collector/issues/65
---

# [📈] Plan #65 - Valeur : mouvements pondérés, alertes réarmables, courbe et rapport hebdomadaire

## Objectif

Lire l'effet réel des prix sur la collection demande encore du calcul de tête : les mouvements ignorent la quantité possédée, une alerte déclenchée ne peut qu'être supprimée, la courbe plafonne à un an sans donner la variation, et rien ne résume la semaine.

## Périmètre

### Inclus
- Mouvements : la requête regroupe par carte sans la quantité (`backend/src/services/collection.js:314`), le tri porte sur la variation unitaire (`:345`), la ligne n'affiche que celle-ci (`frontend/src/pages/Movements.jsx:19`)
- Alertes : une alerte déclenchée n'offre que la suppression (`frontend/src/pages/Alerts.jsx:157`) ; la pastille des notifications non lues n'est chargée qu'une fois
- Courbe de valeur : nombre de jours plafonné à 365 (`backend/src/routes/collection.js:93`), périodes 30 jours, 90 jours, 1 an (`frontend/src/pages/Dashboard.jsx:45`), seule la dernière valeur écrite sous le graphique (`frontend/src/components/charts/LineChart.jsx:127`)
- Rapport hebdomadaire : aucun job de ce type (`backend/src/services/dailyJob.js:56`), Discord ne relaie que les alertes (`backend/src/services/discord.js:57`)

### Hors scope
- Notification automatique des variations notables
- Vue « À vendre » et doublons
- Courbe du montant investi
- Préréglages d'alerte en pourcentage dans la fiche carte
- Prix d'achat d'un lot à l'import

## Étapes

- [x] Étape 1 — Mouvements : nombre d'exemplaires et impact total par ligne, tri par impact ou par variation unitaire, ligne « Effet marché sur la période » (S · standard → Sonnet)
- [x] Étape 2 — Alertes : « Réarmer », seuil modifiable sur place, écart restant affiché ; la pastille disparaît dès la lecture (S · standard → Sonnet)
- [x] Étape 3 — Courbe de valeur : période « Tout », variation en euros et en pourcentage sur la période affichée, minimum et maximum (S · standard → Sonnet)
- [x] Étape 4 — Rapport hebdomadaire le lundi matin, dans la cloche et sur Discord, avec un interrupteur sur la page Alertes (S · standard → Sonnet)
- [x] 🧪 Tests — Rédiger et exécuter la procédure de test
- [x] ✅ Validation — Vérifier les résultats des tests et clôturer

## Décisions techniques

| Décision | Choix retenu | Justification |
|----------|-------------|---------------|
| Impact d'un mouvement | Variation unitaire multipliée par la quantité de la finition suivie seulement | La requête ne suit qu'une finition par carte ; multiplier par le total surévaluerait |
| Rapport hebdomadaire | Lundi matin, cloche et Discord, interrupteur sur la page Alertes | Validé le 2026-12-10 |
| Job de prix en échec dans la semaine | Le rapport le dit au lieu d'afficher une variation nulle | Principe « dire la fraîcheur des données » |
| Rapport : activation | Activé par défaut pour chaque compte, coupé d'un interrupteur | Un rapport éteint par défaut resterait invisible ; sans webhook, il ne sort pas de l'application |
| Rapport : envoi à la demande | Bouton « Recevoir le rapport maintenant » sur la page Alertes | Permet de le voir sans attendre lundi ; supplée un lundi passé à l'arrêt, qui n'est pas rattrapé |
| Rapport : horaire | Lundi 07:00 UTC | Après le job de prix de minuit UTC ; tous les jobs sont planifiés en UTC |
| Référence d'un mouvement | Dernière cote vieille d'au moins une période et de deux au plus | Après un trou d'historique, une vieille cote ne passe pas pour celle de la période ; la carte reparaît dès qu'elle a une période d'historique |
| Pastille des notifications | Lue à l'ouverture et au retour sur l'onglet, éteinte à l'ouverture de la page Alertes | Les notifications naissent du job de prix, pas de la navigation ; une relecture à chaque page saturait le plafond de requêtes |
| Réarmement d'une alerte | Une seule route : réarme, avec un nouveau seuil s'il est donné | Modifier le seuil d'une alerte déclenchée la réarme, comme le fait déjà sa recréation |

## Tests

### Prérequis pour les tests

Depuis `/srv/dev/mtg-collector`. Base et Redis jetables (conteneurs `mtg-it-pg` et `mtg-it-redis`, les mêmes que pour #63 et #64). Aucune commande ne vise l'instance réelle.

```bash
export DATABASE_URL=postgres://test:test@127.0.0.1:55455/magic_collection REDIS_URL=redis://127.0.0.1:56455
export JWT_SECRET=ci-secret-ci-secret-ci-secret-ci-secret JWT_REFRESH_SECRET=ci-refresh-ci-refresh-ci-refresh-ci-refresh
export RUN_DB_TESTS=1 NODE_ENV=test
```

### Procédure de test

```bash
# T1 — backend : migrations (dont users.weekly_report), tests (dont integration/value.test.js), lint
cd /srv/dev/mtg-collector/backend && npm run migrate && npm test && npm run lint
# T2 — frontend : lint, tests, build
cd /srv/dev/mtg-collector/frontend && npm run lint && npm test && npm run build
# T3 — bout en bout, dont « valeur : impact des mouvements… » et « alertes : pastille éteinte dès la lecture… »
docker run --rm --network host --security-opt label=disable --user $(id -u):$(id -g) -e HOME=/tmp \
  -e E2E_DATABASE_URL=postgres://test:test@127.0.0.1:55455/magic_collection -e E2E_REDIS_URL=redis://127.0.0.1:56455 \
  -v /srv/dev/mtg-collector:/work -w /work/e2e mcr.microsoft.com/playwright:v1.65.2-noble npx playwright test
# T4 — CI GitHub sur le commit poussé (jobs backend, integration, frontend, e2e, stack, updater)
gh run list --workflow ci.yml --branch main --limit 1
```

`integration/value.test.js` pose 5 cartes, leurs prix d'il y a 7 jours et du jour, et les relevés de valeur d'un compte, puis vérifie :

| Sous-test | Ce qui est vérifié |
|-----------|--------------------|
| mouvements | quantité de la finition suivie (2 non-foil comptés, pas les 5 foil ; 3 foil pour une impression foil uniquement), impact total, ordre selon `sort`, effet marché identique quel que soit `limit`, carte à trou d'historique écartée sur 7 jours et comptée sur 45 |
| alertes | réarmement tel quel (l'alerte se redéclenche), nouveau seuil (elle attend), valeurs refusées, alerte inconnue, identifiant non entier, alerte d'un autre compte |
| courbe | 90 jours par défaut, 365 au plus, `all` rend tout l'historique |
| rapport hebdomadaire | texte exact, un rapport par compte qui a des relevés, interrupteur, envoi à la demande vers la cloche et Discord (appel sortant simulé), moins d'une semaine d'historique, prix périmés, aucun relevé, collection vidée |

**Résultats attendus :** T1 : tous les tests passent, lint propre. T2 : lint propre, 19 tests, build réussi. T3 : 13 parcours réussis. T4 : six jobs en succès.

**Non couvert par un test automatique :** l'envoi réel du rapport sur Discord (l'appel sortant est simulé) ; le déclenchement du job un vrai lundi à 07:00 UTC (la fonction du job est testée, pas la planification) ; le retour sur l'onglet, qui relit la pastille et les notifications de la page Alertes (relu, pas joué) ; un compte en erreur dans le job du rapport, qui ne doit pas priver les suivants (relu, pas joué) ; la courbe avec plusieurs années de relevés réels.

### Résultats joués et vérifiés

Tests joués dans le même contexte que l'implémentation. Deux contrôles externes : une relecture indépendante du code (deux relecteurs, chaque constat contre-vérifié par un second agent chargé de le réfuter) et la CI GitHub.

| Date | Test | Attendu | Observé | Verdict |
|------|------|---------|---------|---------|
| 2026-12-10 | Étape 1, sous-test « mouvements » | quantité de la finition suivie, impact total, tri au choix, effet marché indépendant de `limit` | pass | ✅ PASS |
| 2026-12-10 | Étape 2, sous-test « alertes » | réarmement, nouveau seuil, refus motivés, alerte d'un autre compte introuvable | pass | ✅ PASS |
| 2026-12-10 | Étape 3, sous-test « courbe » | 90 jours par défaut, 365 au plus, `all` rend tout l'historique | pass | ✅ PASS |
| 2026-12-10 | Étape 4, sous-test « rapport hebdomadaire » | texte exact, interrupteur, envoi à la demande, prix périmés dits, aucun relevé : pas de rapport | pass | ✅ PASS |
| 2026-12-10 | T3, 1ʳᵉ exécution avec les deux nouveaux parcours | 13 parcours réussis | 1 échec : le parcours Discord existant visait « la » zone de statut de la page, qui en compte désormais deux | ❌ FAIL (test) |
| 2026-12-10 | T3, parcours Discord restreint à sa section | 13 parcours réussis | 1 échec au 10ᵉ parcours : listes d'alertes vides après rechargement. Trace réseau : 20 réponses 429, plafond global de 300 requêtes par minute atteint | ❌ FAIL |
| 2026-12-10 | Diagnostic | — | la suite était déjà à la limite du plafond (environ 300 requêtes en moins d'une minute) ; la pastille relue à chaque navigation et les nouveaux parcours l'ont fait franchir. Au passage : la page Alertes affichait « Aucune alerte » quand sa lecture échouait | ❌ FAIL (défaut confirmé) |
| 2026-12-10 | T3 après correction (commit 50245e2) : pastille lue à l'ouverture et au retour sur l'onglet seulement, plafond réglable pour les parcours, lecture en échec signalée | 13 parcours réussis | 13 passed (47,1 s) | ✅ PASS |
| 2026-12-10 | T1 et T2 avant relecture | tous les tests passent, lint propre | 119 pass, 0 fail ; un avertissement de lint sur la boucle du rapport, corrigé (commit 622ce17) ; frontend : 19 pass, build réussi | ✅ PASS |
| 2026-12-10 | T4 CI GitHub, commit 622ce17 (run 48535109714) | 6 jobs en succès | backend, integration, frontend, e2e, stack, updater : success | ✅ PASS |
| 2026-12-10 | Relecture indépendante du code de #65 | aucun défaut confirmé | 11 défauts confirmés (2 importants, 9 mineurs, un signalé deux fois), 3 écartés. Importants : un compte dont la collection a été vidée recevait chaque lundi un faux « prix non mis à jour » ; le résumé sous la courbe était calculé sur les points regroupés par semaine, mois ou année. Mineurs : « aucun prix n'a bougé » annoncé sans rien avoir comparé ; cote d'avant un trou d'historique comptée comme celle de la période ; seuil de 0,004 € accepté puis erreur 500 ; nom technique du job dans l'alerte d'échec ; notifications non relues au retour sur l'onglet de la page Alertes ; interrupteur du rapport grisé sans explication si sa lecture échoue ; suppression d'une alerte qui fermait un seuil en cours de saisie, et « Réarmer » qui ignorait le seuil tapé ; états vides affichés sous le message d'échec de lecture ; petite baisse affichée en hausse (sens lu sur un pourcentage arrondi à 0) | ❌ FAIL |
| 2026-12-10 | Après corrections (commits b455c02, 4617dec), sous-tests étendus : collection vidée, moins d'une semaine d'historique (texte exact), carte à trou d'historique, seuil de 0,004 € | pass ; les mêmes tests échouent sur le code d'avant correction | pass ; sur le code d'avant correction : 3 sous-tests sur 4 en échec | ✅ PASS |
| 2026-12-10 | Parcours de la courbe étendu : relevés à 5 € puis 10 € la même année, granularité « Année » | résumé inchangé (+20,00 €, minimum 5,00 €) ; le parcours échoue avec l'ancien calcul | réussi ; avec l'ancien calcul : « +15.00 € (+150.0 %) · Min 10.00 € » au lieu de +20.00 € | ✅ PASS |
| 2026-12-10 | Corrections d'affichage de la page Alertes (relecture au retour sur l'onglet, suppression sur place, « Réarmer » masqué pendant la saisie, états vides, interrupteur illisible), sens d'une petite baisse, nom du job dans l'alerte d'échec, comptes indépendants dans le job du rapport | — | relus, vérifiés par le lint, le build et les parcours existants ; pas de test dédié | ⚠️ non joué |
| 2026-12-10 | T1 backend, version finale | tous les tests passent, lint propre | 119 pass, 0 fail ; `eslint src test` sans erreur ni avertissement | ✅ PASS |
| 2026-12-10 | T2 frontend, version finale | lint propre, 19 tests, build réussi | `eslint src` sans erreur, 19 pass, build réussi | ✅ PASS |
| 2026-12-10 | T3 version finale | 13 parcours réussis | 13 passed (48,0 s) | ✅ PASS |
| 2026-12-10 | T4 CI GitHub, commit 4617dec (run 48537776944) | 6 jobs en succès | backend, integration, frontend, e2e, stack, updater : success | ✅ PASS |

## Journal de session

### Session 2026-12-10
- ✅ Fait : analyse du code, cadrage, issue #65 et plan créés
- ✅ Fait : étapes 1 à 4 sur `main` (2fcdea0, 89352f4, 72a332f, 0d8493a), deux parcours de bout en bout (50245e2)
- ✅ Fait : plafond de requêtes atteint par la suite de bout en bout, diagnostiqué sur la trace réseau ; pastille allégée, plafond réglable pour les parcours (`GLOBAL_RATE_LIMIT`)
- ✅ Fait : relecture indépendante, 11 défauts confirmés et corrigés (b455c02, 4617dec)
- ✅ Fait : tests et validation, CI verte (run 48537776944), plan clôturé
- ⚠️ À savoir : le rapport hebdomadaire est activé par défaut pour chaque compte (interrupteur sur la page Alertes) ; premier envoi le lundi suivant le déploiement, à 07:00 UTC
