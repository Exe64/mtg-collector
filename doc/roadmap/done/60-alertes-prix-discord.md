---
plan:
  id: '60'
  name: 60-alertes-prix-discord.md
  link: https://github.com/Exe64/mtg-collector/blob/main/doc/roadmap/done/60-alertes-prix-discord.md
status: done
date: 2026-12-09
description: >
  Les notifications créées par le job de prix partent aussi vers un webhook
  Discord réglé par compte, avec un envoi de test.
priority: medium
complexity: S
intent: null
depends_on: []
blocks: ['61']
scope:
  modules:
    - backend/migrations/
    - backend/src/services/alerts.js
    - backend/src/routes/alerts.js
    - backend/src/services/dailyJob.js
    - frontend/src/pages/Alerts.jsx
  patterns: []
issue:
  id: 60
  url: https://github.com/Exe64/mtg-collector/issues/60
---

# [🔔] Plan #60 - Alertes de prix vers Discord

## Objectif

Les notifications n'existent que dans l'application : une alerte de prix déclenchée n'est vue qu'à la prochaine ouverture. Ce plan les envoie aussi sur Discord.

## Périmètre

### Inclus
- Adresse de webhook Discord par compte (lecture, écriture, suppression), validée strictement
- Envoi de test depuis la page Alertes
- Après chaque job de prix : un message par compte regroupant les notifications créées

### Hors scope
- Web Push, ntfy, e-mail
- Résumé périodique des mouvements de prix
- Mise en forme riche (embeds, images)

## Étapes

- [x] Étape 1 — Adresse de webhook par compte : migration, lecture et écriture, validation stricte de l'adresse, envoi de test (S · standard → Sonnet)
- [x] Étape 2 — Envoi après le job de prix : un message par compte avec les notifications créées (S · standard → Sonnet)
- [x] Étape 3 — Page Alertes : champ webhook et bouton « Envoyer un test » (S · standard → Sonnet)
- [x] 🧪 Tests — Rédiger et exécuter la procédure de test
- [x] ✅ Validation — Vérifier les résultats des tests et clôturer

## Décisions techniques

| Décision | Choix retenu | Justification |
|----------|-------------|---------------|
| Canal | Webhook Discord | Validé le 2026-12-09 ; une requête HTTP, aucune dépendance |
| Hôtes autorisés | Uniquement `https://discord.com/api/webhooks/…` (et `discordapp.com`) | L'adresse est saisie par l'utilisateur et appelée par le serveur : aucune autre destination possible (pas de requête vers le réseau interne) |
| Réglage | Par compte, page Alertes | Validé le 2026-12-09 ; chaque compte reçoit ses propres alertes |
| Regroupement | Un message par compte et par job | Évite une rafale de messages quand plusieurs seuils sont franchis |

## Tests

### Prérequis pour les tests

Depuis `/srv/dev/mtg-collector`. Base et Redis jetables, image Playwright déjà présente sur la machine.

```bash
docker run -d --name mtg-it-pg -e POSTGRES_DB=magic_collection -e POSTGRES_USER=test -e POSTGRES_PASSWORD=test -p 127.0.0.1:55455:5432 postgres:16-alpine
docker run -d --name mtg-it-redis -p 127.0.0.1:56455:6379 redis:8-alpine
export DATABASE_URL=postgres://test:test@127.0.0.1:55455/magic_collection REDIS_URL=redis://127.0.0.1:56455
export JWT_SECRET=ci-secret-ci-secret-ci-secret-ci-secret JWT_REFRESH_SECRET=ci-refresh-ci-refresh-ci-refresh-ci-refresh
export RUN_DB_TESTS=1 NODE_ENV=test
```

### Procédure de test

```bash
# T1 — backend : migration, tests unitaires (discord.test.js) et d'intégration (integration/alerts.test.js), lint
cd /srv/dev/mtg-collector/backend && npm run migrate && npm test && npm run lint
# T2 — contre-épreuve : integration/alerts.test.js joué avant l'étape 2 (envoi après le job absent)
# T3 — frontend : lint, tests de logique, build
cd /srv/dev/mtg-collector/frontend && npm run lint && npm test && npm run build
# T4 — bout en bout (runner Playwright en conteneur), dont le parcours « webhook Discord enregistré, puis retiré »
docker run --rm --network host --security-opt label=disable --user $(id -u):$(id -g) -e HOME=/tmp \
  -e E2E_DATABASE_URL=postgres://test:test@127.0.0.1:55455/magic_collection -e E2E_REDIS_URL=redis://127.0.0.1:56455 \
  -v /srv/dev/mtg-collector:/work -w /work/e2e mcr.microsoft.com/playwright:v1.65.2-noble npx playwright test
# T5 — vrai point d'accès Discord, avec un webhook qui n'existe pas (aucune donnée envoyée hors le mot « test »)
cd /srv/dev/mtg-collector/backend && node -e "import('./src/services/discord.js').then(async (m) => { console.log(await m.sendDiscord('https://discord.com/api/webhooks/1/x', 'test')); process.exit(0); })"
# T6 — CI GitHub sur le commit poussé (jobs backend, integration, frontend, e2e, updater)
gh run list --workflow ci.yml --branch main --limit 1
```

**Résultats attendus :** T1 : 81 tests, 0 échec, lint sans avertissement. T2 : le sous-test « job de prix » échoue (0 appel au lieu de 1), les autres passent. T3 : lint propre, 15 tests, build réussi. T4 : 6 parcours réussis. T5 : `false` et un avertissement « webhook Discord refusé (404) », sans exception. T6 : tous les jobs en succès.

**Non couvert ici :** la réception d'un message dans un vrai salon. Aucun webhook réel n'est disponible en test ; à vérifier après déploiement avec « Envoyer un test » sur la page Alertes.

### Résultats joués et vérifiés

Auto-check dans le même contexte (pas de vérificateur indépendant) ; la CI GitHub sert de contrôle externe.

| Date | Test | Attendu | Observé | Verdict |
|------|------|---------|---------|---------|
| 2026-12-09 | Tests unitaires `discord.test.js` (étape 1) | 4 tests : forme d'adresse, aucun appel hors forme, refus et panne sans exception, message coupé sous 2000 caractères | 4 pass, 0 fail | ✅ PASS |
| 2026-12-09 | T2 contre-épreuve avant l'étape 2 | sous-test « job de prix » en échec | 4 sous-tests passent, « job de prix » échoue (`0 !== 1`) | ✅ PASS |
| 2026-12-09 | T1 backend après l'étape 2 | 81 tests, lint propre | 81 pass, 0 fail ; lint sans avertissement | ✅ PASS |
| 2026-12-09 | T3 frontend (étape 3) | lint propre, 15 tests, build réussi | lint propre, 15 pass, build réussi | ✅ PASS |
| 2026-12-09 | T4 bout en bout | 6 parcours réussis | 6 passed (18,1 s) | ✅ PASS |
| 2026-12-09 | Rendu de la page Alertes (capture 1280 px, webhook enregistré) | section Discord lisible, boutons « Envoyer un test », « Retirer », « Enregistrer » | conforme ; largeur téléphone non capturée | ✅ PASS |
| 2026-12-09 | T5 vrai point d'accès Discord, faux webhook | `false`, avertissement, pas d'exception | `false` ; « webhook Discord refusé (404) » | ✅ PASS |
| 2026-12-09 | T6 CI GitHub, commit d092e21 (run 48425203476) | 5 jobs en succès | backend, integration, frontend, e2e, updater : success | ✅ PASS |

## Journal de session

### Session 2026-12-09
- ✅ Fait : cadrage, issue #60 et plan créés
- ✅ Fait : étapes 1 à 3. Service `discord.js` (forme d'adresse stricte vérifiée à l'enregistrement et à l'envoi, redirections refusées, mentions neutralisées), routes `/api/alerts/discord`, relais depuis `evaluateAlerts`, section Discord de la page Alertes
- ✅ Fait : parcours de bout en bout ajouté (enregistrement refusé hors forme, enregistré, retiré)
- 📝 Écart au plan : l'adresse enregistrée n'est jamais renvoyée par l'API (elle vaut droit d'écriture sur le salon) ; la page affiche « Webhook enregistré » et propose de la remplacer
- ✅ Fait : tests et validation, CI verte, plan clôturé
- 📋 Reste côté utilisateur : après déploiement, coller un vrai webhook dans la page Alertes et cliquer « Envoyer un test »
