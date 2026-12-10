---
plan:
  id: '63'
  name: 63-corrections-inventaire-prix.md
  link: https://github.com/Exe64/mtg-collector/blob/main/doc/roadmap/done/63-corrections-inventaire-prix.md
status: done
date: 2026-12-10
description: >
  Huit défauts qui font afficher autre chose que ce qui est en base, ou qui
  laissent un import ou un job de prix échouer sans le dire.
priority: high
complexity: M
intent: null
depends_on: []
blocks: ['64', '67']
scope:
  modules:
    - frontend/src/pages/Add.jsx
    - frontend/src/pages/SetDetail.jsx
    - frontend/src/pages/ImportExport.jsx
    - frontend/src/pages/Collection.jsx
    - frontend/src/pages/Sets.jsx
    - frontend/nginx.conf
    - backend/src/routes/collection.js
    - backend/src/routes/import.js
    - backend/src/services/alerts.js
    - backend/src/services/scryfall.js
    - backend/src/services/priceSync.js
  patterns: []
issue:
  id: 63
  url: https://github.com/Exe64/mtg-collector/issues/63
---

# [🩹] Plan #63 - Corrections d'inventaire et de prix

## Objectif

Plusieurs écrans affichent autre chose que ce qui est en base, et l'import peut détruire ou échouer sans le dire. Cela contredit le premier principe de PRODUCT.md, « l'inventaire fait foi ». Ce plan corrige les huit défauts relevés par l'analyse du 2026-12-10.

## Périmètre

### Inclus
- Bouton − des pages Ajouter et Détail d'extension : il n'envoie pas l'emplacement (`frontend/src/pages/Add.jsx:27`, `frontend/src/pages/SetDetail.jsx:202`), donc `applyDelta` ne trouve pas la variante (`backend/src/services/collectionLog.js:115`) et rien n'est retiré, alors que le compteur baisse à l'écran
- Import : « Remplacer la collection » part sans confirmation (`frontend/src/pages/ImportExport.jsx:106`) ; nginx ne fixe pas `client_max_body_size` (`frontend/nginx.conf:34`) alors que le backend accepte 5 Mo ; les aperçus comptent dans la limite de requêtes
- Ajout et suppression d'une entrée : journal écrit hors transaction (`backend/src/routes/collection.js:318` et `:432`)
- Alertes et prix cibles : seule la cote non-foil est lue (`backend/src/services/alerts.js:58` et `:77`, `backend/src/routes/wishlist.js:30`)
- Appels Scryfall : aucun délai maximal, nouvelle tentative seulement sur 429 (`backend/src/services/scryfall.js:15`) ; un lot en échec interrompt tout le job de prix (`backend/src/services/priceSync.js:29`)
- Collection groupée : un groupe ouvert ne charge que 500 lignes, sans le dire (`frontend/src/pages/Collection.jsx:26`)
- Extensions : la tuile divise les impressions possédées par `card_count` (`frontend/src/pages/Sets.jsx:91`), le détail compte le set de base

### Hors scope
- Valeurs de session à la saisie (emplacement, langue, état)
- Lots d'import annulables depuis le Journal
- Import en tâche de fond
- Ligne « Etched » séparée pour l'ajout (seul le retrait d'une variante gravée est corrigé)

## Étapes

- [x] Étape 1 — Bouton − des pages Ajouter et Détail d'extension : retrait direct s'il n'y a qu'une variante, liste de choix sinon (finition gravée comprise) ; compteur recalé sur la réponse du serveur (M · standard → Sonnet)
- [x] Étape 2 — Import : fenêtre de confirmation pour « Remplacer » avec le nombre d'entrées effacées ; plafond nginx porté à 5 Mo et délai de lecture allongé ; message clair si le fichier est trop gros ; aperçus hors de la limite de requêtes (S · standard → Sonnet)
- [x] Étape 3 — Ajout et suppression écrits dans la même transaction que leur ligne de journal (XS · standard → Sonnet)
- [x] Étape 4 — Alertes et prix cibles : cote foil utilisée quand l'impression n'a pas de cote non-foil (S · standard → Sonnet)
- [x] Étape 5 — Appels Scryfall : délai maximal, nouvelles tentatives sur erreur serveur ou réseau, lot en échec isolé, compte rendu du nombre de cartes non mises à jour (S · standard → Sonnet)
- [x] Étape 6 — Collection groupée : « 500 sur 1 240 » et bouton « Charger plus » dans chaque groupe (S · standard → Sonnet)
- [x] Étape 7 — Extensions : même pourcentage de complétion sur la tuile et dans le détail (S · standard → Sonnet)
- [x] 🧪 Tests — Rédiger et exécuter la procédure de test
- [x] ✅ Validation — Vérifier les résultats des tests et clôturer

## Décisions techniques

| Décision | Choix retenu | Justification |
|----------|-------------|---------------|
| Bouton − avec plusieurs variantes | Une variante : retrait direct. Plusieurs : liste de choix (emplacement, état, langue, quantité) | Validé le 2026-12-10 ; on choisit de quel classeur la carte sort |
| Job de prix en panne partielle | Le lot en échec est écarté après les nouvelles tentatives ; relevé de valeur et alertes quand même ; le compte rendu donne le nombre de cartes non mises à jour | Validé le 2026-12-10 ; principe « dire la fraîcheur des données » |
| Plafond d'envoi nginx | 6 Mo côté nginx, 5 Mo côté backend | Celui que le backend accepte déjà (`backend/src/routes/import.js:9`) ; le formulaire ajoute son enveloppe au fichier, et c'est le backend qui répond avec un message lisible |
| Requête de complétion des extensions | « Possédé de base » calculé dans la requête existante, totaux en un passage sur le catalogue | Mesuré sur la base réelle : 0,9 s avec la première écriture, 0,33 s et 0,16 s en parallèle ensuite |
| Points d'inventaire ajoutés | Groupes tronqués à 500 lignes et pourcentage de complétion | Validé le 2026-12-10 : ce sont des affichages faux ; prix hors ligne et export réimportable restent dehors |
| Livraison | Commit et push sur main à chaque étape, aucune release | Validé le 2026-12-10 |

## Tests

### Prérequis pour les tests

Depuis `/srv/dev/mtg-collector`. Base et Redis jetables (conteneurs `mtg-it-pg` et `mtg-it-redis`, les mêmes que pour les plans #60 et #62).

```bash
export DATABASE_URL=postgres://test:test@127.0.0.1:55455/magic_collection REDIS_URL=redis://127.0.0.1:56455
export JWT_SECRET=ci-secret-ci-secret-ci-secret-ci-secret JWT_REFRESH_SECRET=ci-refresh-ci-refresh-ci-refresh-ci-refresh
export RUN_DB_TESTS=1 NODE_ENV=test
```

### Procédure de test

```bash
# T1 — backend : migrations, tests (dont les sous-tests « #63 » de integration/collection.test.js et alerts.test.js), lint
cd /srv/dev/mtg-collector/backend && npm run migrate && npm test && npm run lint
# T2 — frontend : lint, tests, build
cd /srv/dev/mtg-collector/frontend && npm run lint && npm test && npm run build
# T3 — bout en bout, dont le parcours « retrait rapide : choix de la variante ; "Remplacer" demande confirmation »
docker run --rm --network host --security-opt label=disable --user $(id -u):$(id -g) -e HOME=/tmp \
  -e E2E_DATABASE_URL=postgres://test:test@127.0.0.1:55455/magic_collection -e E2E_REDIS_URL=redis://127.0.0.1:56455 \
  -v /srv/dev/mtg-collector:/work -w /work/e2e mcr.microsoft.com/playwright:v1.65.2-noble npx playwright test
# T4 — plafond d'envoi à travers nginx : backend (node:26-alpine, code monté) et deux nginx:alpine sur un réseau
#      docker jetable, l'un avec frontend/nginx.conf, l'autre avec le même fichier sans les deux lignes ajoutées ;
#      aperçus d'import (dryRun) de 2 Mo, 5,5 Mo et 7 Mo ; puis 12 aperçus et 11 imports réels d'affilée
curl -s -o out.txt -w "%{http_code}" -X POST http://127.0.0.1:3980/api/import/csv -H "Authorization: Bearer $TOKEN" \
  -F "file=@csv-2mo.csv;type=text/csv" --form-string dryRun=1
# T5 — requête de complétion des extensions sur la base réelle (lecture seule, conteneur mtg-collector-postgres-1) :
#      EXPLAIN (ANALYZE) des deux requêtes de GET /api/collection/owned-by-set, et chiffres de trois extensions
# T6 — CI GitHub sur le commit poussé (jobs backend, integration, frontend, e2e, updater)
gh run list --workflow ci.yml --branch main --limit 1
```

**Résultats attendus :** T1 : 96 tests, 0 échec, lint propre. T2 : lint propre, 19 tests, build réussi. T3 : 9 parcours réussis. T4 : 2 Mo refusé (413) avec l'ancienne configuration et accepté (200) avec la nouvelle ; 5,5 Mo refusé par le backend avec le message « Fichier trop volumineux (5 Mo maximum) » ; les aperçus ne sont jamais limités, le 11ᵉ import réel reçoit 429. T5 : sous la demi-seconde, tuile égale au détail. T6 : tous les jobs en succès.

**Non couvert par un test automatique :** le proxy Traefik de production, en amont de nginx, peut imposer sa propre limite de taille ou de durée (à constater sur le serveur avec un vrai fichier) ; le bouton « Charger plus » avec un groupe de plus de 500 lignes (lu dans le code et vérifié par l'API paginée, pas joué dans un navigateur) ; une vraie panne de Scryfall (simulée dans les tests par un faux `fetch`).

### Résultats joués et vérifiés

Tests joués dans le même contexte que l'implémentation. Deux contrôles externes : une relecture indépendante du code (deux relecteurs, chaque constat contre-vérifié par un second agent chargé de le réfuter) et la CI GitHub.

| Date | Test | Attendu | Observé | Verdict |
|------|------|---------|---------|---------|
| 2026-12-10 | Étape 1, sous-test « #63 variants » | variantes de l'impression listées ; `adjust −1` renvoie ce qui a été retiré, 0 sur une variante absente | pass | ✅ PASS |
| 2026-12-10 | Étape 3, sous-test « #63 ajout et suppression » (écriture du journal bloquée par une contrainte temporaire) | 500, et ni l'ajout ni la suppression ne sont enregistrés | pass | ✅ PASS |
| 2026-12-10 | Étape 4, sous-tests « #63 » de `alerts.test.js`, 1ʳᵉ exécution | alerte et prix cible calculés sur la cote foil d'une impression sans cote non-foil | 1 échec : le test attendait 200 d'une route qui répond 204 | ❌ FAIL (test) |
| 2026-12-10 | Étape 4, après correction de l'assertion | idem | 15 pass, 0 fail (alertes et wishlist) | ✅ PASS |
| 2026-12-10 | Étape 5, sous-test « #63 Scryfall » | erreur passagère retentée ; lot en échec écarté et compté ; panne totale : échec du job | pass | ✅ PASS |
| 2026-12-10 | Étape 7, sous-test « #63 owned-by-set » | variantes hors numérotation exclues de la complétion | pass | ✅ PASS |
| 2026-12-10 | T5 base réelle (34 977 lignes), 1ʳᵉ écriture de la requête | sous la demi-seconde | 893 ms | ❌ FAIL |
| 2026-12-10 | T5 après réécriture (commit 526ca66) | sous la demi-seconde ; tuile égale au détail | 327 ms et 160 ms, lancées en parallèle ; blb 106/281, dsk 77/286, mh3 99/303 (la tuile affichait 141/397, 109/417, 157/524) | ✅ PASS |
| 2026-12-10 | T4 nginx, configuration d'avant le correctif | 2 Mo refusé | 413 de nginx à 2 Mo, 5,5 Mo et 7 Mo : défaut reproduit | ✅ PASS (défaut confirmé) |
| 2026-12-10 | T4 nginx, configuration corrigée | 2 Mo accepté ; 5,5 Mo refusé avec le message du backend ; aperçus jamais limités ; 11ᵉ import réel refusé | 2 Mo : 200 ; 5,5 Mo : 413 « Fichier trop volumineux (5 Mo maximum) » ; 7 Mo : 413 de nginx ; 12 aperçus : 200 ; imports réels : 10 × 200 puis 429 | ✅ PASS |
| 2026-12-10 | T3, nouveau parcours « retrait rapide ; Remplacer » | 9 parcours réussis | 9 passed (40,5 s) | ✅ PASS |
| 2026-12-10 | Relecture indépendante du code de #63 | aucun défaut confirmé | 7 défauts mineurs confirmés, 2 écartés : job de prix qui insistait lot après lot pendant une panne ; coupure en cours de réponse Scryfall non retentée ; cartes non écrites absentes du décompte ; rechargement complet après un retrait sur le détail d'extension (pouvait écraser un « + » en cours) ; « Charger plus » qui pouvait faire planter la page après un changement de tri ; groupe « couleur » compté et ouvert avec deux règles différentes ; mention « cartes non mises à jour » affichée sur d'autres jobs | ❌ FAIL |
| 2026-12-10 | Après correction des 7 constats (commit e4e0593) : sous-tests « #63 Scryfall » étendu (réponse coupée, arrêt au 3ᵉ lot en échec : 9 appels) et « #63 groupe couleur » | pass | pass ; la mention limitée au job de prix et l'abandon d'une page périmée de « Charger plus » sont relus, pas joués | ✅ PASS |
| 2026-12-10 | T1 backend, version finale | 96 tests, lint propre | 96 pass, 0 fail ; `eslint src test` sans erreur | ✅ PASS |
| 2026-12-10 | T2 frontend, version finale | lint propre, 19 tests, build réussi | `eslint src` sans erreur, 19 pass, build réussi | ✅ PASS |
| 2026-12-10 | T3 version finale : choix de variante sur la page Ajouter et sur le détail d'extension, retrait direct, compteur repris du serveur, confirmation de « Remplacer » annulée sans envoi | 9 parcours réussis, de façon répétée | 2 exécutions de suite : 9 passed chacune (35,8 s et 38,8 s) | ✅ PASS |
| 2026-12-10 | T6 CI GitHub, commit e4e0593 (run 48518022482) | 5 jobs en succès | backend, integration, frontend, e2e, updater : success | ✅ PASS |

## Journal de session

### Session 2026-12-10
- ✅ Fait : analyse du code, cadrage, issue #63 et plan créés
- ✅ Fait : étapes 1 à 7, une par commit sur `main` (1e528bb, 140b4ed, 623d4e2, 282048c, eb828b0, 2b66252, bbf86e8)
- ✅ Fait : requête de complétion des extensions réécrite après mesure sur la base réelle (526ca66)
- ✅ Fait : plafond nginx reproduit puis vérifié avec un backend et deux nginx jetables (2 Mo refusé avant, accepté après)
- ✅ Fait : relecture indépendante, 7 défauts mineurs confirmés et corrigés, parcours de bout en bout étendu (e4e0593)
- ✅ Fait : tests et validation, CI verte, plan clôturé
- 📝 Réserve : la mention « cartes non mises à jour » limitée au job de prix et l'abandon d'une page périmée de « Charger plus » sont relus dans le code, pas joués par un test
- 📋 Reste côté utilisateur : après déploiement, importer un vrai CSV de plus de 1 Mo sur le serveur ; le proxy Traefik, en amont de nginx, peut imposer sa propre limite de taille ou de durée
