---
plan:
  id: '69'
  name: 69-bracket-commander-fiche-deck.md
  link: https://github.com/Exe64/mtg-collector/blob/main/doc/roadmap/done/69-bracket-commander-fiche-deck.md
status: done
date: 2026-12-21
description: >
  Estimer le bracket Commander (Commander Brackets de Wizards) d'un deck sur sa
  fiche, avec les raisons et la checklist par bracket.
priority: medium
complexity: M
intent: null
depends_on: []
blocks: []
scope:
  modules:
    - backend/src/services/
    - backend/src/routes/decks.js
    - backend/test/
    - frontend/src/pages/DeckDetail.jsx
    - frontend/src/components/decks/
    - PRODUCT.md
    - API.md
  patterns: []
issue:
  id: 69
  url: https://github.com/Exe64/mtg-collector/issues/69
---

# [🎚️] Plan #69 - Bracket Commander estimé sur la fiche deck

## Objectif

La fiche d'un deck Commander liste ses Game Changers mais ne dit pas dans quel bracket il tombe. Les autres critères des Commander Brackets (combos à deux cartes, tours supplémentaires, destruction massive de terrains, fast mana) ne sont pas calculés.

## Périmètre

### Inclus
- Panneau « Bracket » sur la fiche d'un deck au format Commander : numéro et nom du bracket (estimé), raisons, cartes en cause, checklist dépliable par bracket (compte du deck face à la limite, dépassements signalés)
- Game Changers : déjà en base (`backend/src/services/cards.js:49`), aujourd'hui listés dans les statistiques (`frontend/src/components/decks/logic.js:97`) ; la ligne passe dans le panneau Bracket
- Permanent Fast Mana : liste fixe des 12 cartes de l'annonce Wizards
- Tours supplémentaires, destruction massive de terrains, combos à deux cartes : `POST https://backend.commanderspellbook.com/estimate-bracket` (Spellbook est déjà appelé pour les combos d'un commandant, `backend/src/services/edhrec.js:187`)
- Cache du résultat Spellbook par empreinte de la decklist ; Spellbook injoignable → estimation partielle signalée

### Hors scope
- Tutors (Wizards ne fixe aucune limite)
- « Pour descendre d'un bracket » et suggestions de remplacement
- Pastille bracket sur la liste des decks
- Formats autres que Commander

## Étapes

- [x] Étape 1 — Backend, calcul : fonction pure compteurs → bracket et checklist, appel Spellbook mis en cache par empreinte de la liste, repli partiel, tests unitaires (M · standard → Sonnet)
- [x] Étape 2 — Backend, route `GET /api/decks/:id/bracket` réservée au format Commander, test d'intégration (S · standard → Sonnet)
- [x] Étape 3 — Frontend, panneau « Bracket » sur la fiche deck selon DESIGN.md : chargement, partiel, erreur, checklist dépliable ; ligne Game Changers retirée des statistiques (M · standard → Sonnet)
- [x] Étape 4 — Documentation : PRODUCT.md et API.md (XS · standard → Sonnet)
- [x] 🧪 Tests — Rédiger et exécuter la procédure de test
- [x] ✅ Validation — Vérifier les résultats des tests et clôturer

## Décisions techniques

| Décision | Choix retenu | Justification |
|----------|-------------|---------------|
| Règles | Annonce Wizards du 14 décembre 2026 : Game Changers 0 / 0 / 3 / 6 / libre ; dont Permanent Fast Mana 0 / 0 / 0 / 3 / libre ; combos à deux cartes interdits en B1-B3 ; plus d'une carte de tour supplémentaire interdit en B1-B3 ; destruction massive de terrains interdite en B1-B4 | Validé le 2026-12-21. Wizards parle d'attentes, pas de règles : le bracket est affiché comme estimé |
| Noms des brackets | 1 Exhibition, 2 Battlecruiser, 3 Clash, 4 High-Power, 5 Unlimited ; setup ~9 / ~8 / ~7 / ~5 tours, B5 rapide | Annonce du 14 décembre 2026 |
| Permanent Fast Mana | Ancient Tomb, Chrome Mox, Gaea's Cradle, Gemstone Caverns, Grim Monolith, Lion's Eye Diamond, Mana Vault, Mishra's Workshop, Mox Amber, Mox Diamond, Mox Opal, Serra's Sanctum. Sol Ring ne compte pas | Liste officielle ; constante à mettre à jour à chaque annonce, avec la date de la liste et celle de la prochaine revue (8 mars 2027) |
| Source des critères hors base | Commander Spellbook `estimate-bracket` (indicateurs par carte `gameChanger`, `massLandDenial`, `extraTurn`, `banned` ; combos avec `definitelyTwoCard`) | Validé le 2026-12-21 ; son verdict global (lettres) est ignoré, les seuils Wizards sont appliqués chez nous |
| Combo à deux cartes | Compte si Spellbook le marque `definitelyTwoCard` | Choix par défaut annoncé au cadrage |
| Déclenchement | À l'ouverture de la fiche, sans bloquer l'affichage du deck ; cache tant que la liste ne change pas | Validé le 2026-12-21 |
| Game Changers | Ligne retirée des statistiques, montrée dans le panneau Bracket | Éviter le doublon |
| Plancher | Bracket 2 au minimum ; le 1 a les mêmes limites et se choisit sur l'intention, dit sous le bracket | Wizards : Exhibition = decks à thème, ultra-détendus |
| Combos discutables | `arguablyTwoCard` sans `definitelyTwoCard` (ex. Exquisite Blood + Sanguine Bond, il faut un premier déclencheur) : listés à part, non comptés | Constaté sur l'API le 2026-12-21 |
| Boucles de tours supplémentaires | Tout combo Spellbook `extraTurn` (quel que soit son nombre de cartes) compte comme source de tours et fait sortir des brackets 1 à 3 | Revue du 2026-12-21 : « pas d'intention d'enchaîner les tours » |
| File d'appel | `estimate-bracket` a sa propre file (1 requête / 1,1 s), délai de 8 s | Revue du 2026-12-21 : la file EDHREC peut être tenue plusieurs minutes par le job de nuit |
| Terrains de base | Hors liste envoyée et hors empreinte : les −/+ ne relancent pas Spellbook | Ils ne jouent sur aucun critère |

## Tests

> Renseignée aux étapes de tests (mode `autonomous`).

### Prérequis pour les tests

```bash
echo "=== Disposable Test Database And Redis (containers mtg-it-pg and mtg-it-redis, never the real instance) ==="
export DATABASE_URL=postgres://test:test@127.0.0.1:55455/magic_collection REDIS_URL=redis://127.0.0.1:56455 RUN_DB_TESTS=1 NODE_ENV=test JWT_SECRET=integration-secret-integration-secret-xx JWT_REFRESH_SECRET=integration-refresh-integration-refresh-x

echo "=== End-To-End Variables (same disposable database, emptied by global-setup) ==="
export E2E_DATABASE_URL=$DATABASE_URL E2E_REDIS_URL=$REDIS_URL

echo "=== Schema Up To Date ==="
cd /srv/dev/mtg-collector/backend && npm run migrate
```

Parcours de bout en bout : image locale `mcr.microsoft.com/playwright:v1.65.2-noble`, lancée avec `--network host` (les serveurs de test écoutent sur 127.0.0.1:3900 à 3902). Accès Internet sortant requis pour T7 et pour l'appel réel à Commander Spellbook dans T6.

### Procédure de test

```bash
echo "=== T1 Bracket Rules Unit Tests ==="
cd /srv/dev/mtg-collector/backend && node --test test/bracket.test.js

echo "=== T2 Bracket Route Integration Test ==="
cd /srv/dev/mtg-collector/backend && node --test test/integration/decks.test.js

echo "=== T3 Full Backend Suite ==="
cd /srv/dev/mtg-collector/backend && npm test

echo "=== T4 Frontend Unit Tests ==="
cd /srv/dev/mtg-collector/frontend && npm test

echo "=== T5 Lint And Build (rtk proxy: raw output, the condenser lints a wider scope than eslint src) ==="
cd /srv/dev/mtg-collector/backend && rtk proxy npm run lint; echo "EXIT=$?"
cd /srv/dev/mtg-collector/frontend && rtk proxy npm run lint; echo "EXIT=$?"
cd /srv/dev/mtg-collector/frontend && rtk proxy npm run build; echo "EXIT=$?"

echo "=== T6 End-To-End Journeys ==="
docker run --rm --network host -v /srv/dev/mtg-collector:/work -w /work/e2e -e E2E_DATABASE_URL -e E2E_REDIS_URL mcr.microsoft.com/playwright:v1.65.2-noble npx playwright test

echo "=== Give Back Frontend Build Output Built As Root By The Container ==="
docker run --rm -v /srv/dev/mtg-collector/frontend:/f mcr.microsoft.com/playwright:v1.65.2-noble chown -R 1000:1000 /f/dist

echo "=== T7 Commander Spellbook Contract ==="
curl -s -m 30 -X POST https://backend.commanderspellbook.com/estimate-bracket -H 'Content-Type: application/json' -d '{"commanders":[],"main":[{"card":"Thassa'"'"'s Oracle","quantity":1},{"card":"Demonic Consultation","quantity":1},{"card":"Time Warp","quantity":1},{"card":"Armageddon","quantity":1}]}'
```

**Résultats attendus :**

| # | Test | Attendu |
|---|------|---------|
| T1 | Règles des brackets (unitaire) | 7 tests, 0 échec : rien de notable → bracket 2, raisons vides ; Game Changers 3 → 3, 4 et 6 → 4, 9 → 5 avec la raison « 9 au-delà de 6, bracket 4 » ; 1 fast mana → 4, 4 fast mana → 5 ; 1 combo à deux cartes → 4 ; 1 carte de tour supplémentaire → 2, 2 → 4 ; destruction de terrains → 5 avec cette seule raison ; critère `null` → bracket minimal sans raison inventée ; limites du bracket 4 = 6 / 3 / libre / libre / 0 ; `FAST_MANA` : 12 cartes, sans Sol Ring |
| T2 | Route `GET /api/decks/:id/bracket` (intégration, Spellbook simulé) | fichier entier (le filtre de nom de Node écarte le test parent, donc ses sous-tests) : 9 réussis dont le sous-test « bracket : … » : liste envoyée à Spellbook = commandant à part, principal trié, sans terrain de base ni « peut-être » ; bracket 5, compteurs 2 / 1 / 1 / 3 / 1 (tours supplémentaires : 2 cartes et une boucle à trois cartes « … (en boucle) »), noms et paire de combo, combo discutable rendu à part, raison « destruction massive de terrains » ; même liste ou terrain de base ajouté : aucun nouvel appel ; Mana Vault passé au principal : nouvel appel, fast mana compté même sans indicateur en base ; Spellbook en échec sur une nouvelle liste : `partial: true`, compteurs à `null`, bracket 4 par le fast mana ; deck vide : bracket 2 sans appel ; deck hors Commander : 400 |
| T3 | Suite backend complète | 0 échec, aucun test sauté |
| T4 | Logique du frontend | 0 échec ; `deckStats` ne renvoie plus `gameChangers` |
| T5 | Lint et construction | aucun avertissement backend et frontend, construction réussie |
| T6 | Parcours de bout en bout | tous les parcours verts ; « statistiques du deck » : pas de panneau Bracket hors Commander ; « versions et duplication » : copie passée en Commander, panneau Bracket « bracket 2 · Battlecruiser » et « Game Changers (0) », plus de Game Changers dans les statistiques |
| T7 | Contrat de Commander Spellbook | HTTP 200 ; `cards[]` porte `extraTurn` vrai pour Time Warp et `massLandDenial` vrai pour Armageddon ; `combos[]` contient Thassa's Oracle + Demonic Consultation avec `definitelyTwoCard` vrai |

Non couvert : la justesse des seuils face à l'esprit des règles, qui suit l'annonce Wizards et non un test ; le rendu sur téléphone, vérifié par une capture hors procédure ; l'intégration continue, jouée après le push.

### Résultats joués et vérifiés

| Date | Test | Attendu | Observé | Verdict |
|------|------|---------|---------|---------|
| 2026-12-21 | T1 (vérificateur indépendant, tour 1) | 7 tests, 0 échec | 7 réussis, 0 échec | ✅ PASS |
| 2026-12-21 | T2 (vérificateur indépendant, tour 1) | sous-test « bracket : … » vert | la commande filtrée `--test-name-pattern="bracket"` ne joue aucun sous-test (`1..0`) : le filtre écarte le test parent ; fichier entier : 9 réussis dont « bracket : … » | ❌ FAIL (procédure) |
| 2026-12-21 | T3 (vérificateur indépendant, tour 1) | 0 échec | 139 réussis, 0 échec, 0 sauté | ✅ PASS |
| 2026-12-21 | T4 (vérificateur indépendant, tour 1) | 0 échec | 26 réussis | ✅ PASS |
| 2026-12-21 | T5 (vérificateur indépendant, tour 1) | lint et build propres | lint backend et frontend sans problème, build réussi | ✅ PASS |
| 2026-12-21 | T6 (vérificateur indépendant, tour 1) | tous les parcours verts | 17 réussis (1,1 min) | ✅ PASS |
| 2026-12-21 | T7 (vérificateur indépendant, tour 1) | contrat Spellbook | HTTP 200 ; Time Warp `extraTurn`, Armageddon `massLandDenial` ; Thassa's Oracle + Demonic Consultation `definitelyTwoCard` | ✅ PASS |
| 2026-12-21 | Revue adverse (3 relecteurs + réfutation) | aucun défaut réel | 4 défauts confirmés : boucle de tours supplémentaires ignorée (Time Sieve + Thopter Assembly restait en bracket 2) ; appel Spellbook en attente derrière le job de nuit dans la file EDHREC ; panneau gardant le bracket du deck précédent ; « Oui » en vert sur des critères non vérifiés en estimation partielle. 2 réfutés | ❌ FAIL → corrigés |
| 2026-12-21 | T1 (vérificateur indépendant, tour 2) | 7 tests, 0 échec | 7 réussis | ✅ PASS |
| 2026-12-21 | T2 (vérificateur indépendant, tour 2) | fichier entier, 9 réussis dont « bracket : … » | 9 réussis, sous-test 7 « bracket : … » ok (boucle à trois cartes comprise) | ✅ PASS |
| 2026-12-21 | T3 (vérificateur indépendant, tour 2) | 0 échec | 139 réussis, 0 échec, 0 sauté | ✅ PASS |
| 2026-12-21 | T4 (vérificateur indépendant, tour 2) | 0 échec | 26 réussis | ✅ PASS |
| 2026-12-21 | T5 (vérificateur indépendant, tour 2) | lint et build propres | lint propre ; build en échec : `EACCES` sur `frontend/dist/sw.js`, laissé à `root` par la construction du T6 du tour 1 (conteneur lancé en root) | ❌ FAIL (environnement) |
| 2026-12-21 | T5 (vérificateur indépendant, reprise après `chown` de `dist/`) | lint et build propres | lint backend propre ; build réussi (EXIT 0, `dist/sw.js` écrit) ; lint frontend lu à travers le condenseur `rtk` : 20 erreurs `no-undef` dans `frontend/scripts/gen-icons.mjs`, fichier hors du périmètre `eslint src` et non modifié ; la commande brute sort en EXIT 0 | ⚠️ non concluant (sortie condensée) |
| 2026-12-21 | T5 (vérificateur indépendant, sortie brute `rtk proxy`) | lint et build propres | `eslint src test` EXIT 0, `eslint src` EXIT 0, aucun avertissement ; `vite build` EXIT 0, « built in 3.01s », `dist/sw.js` généré | ✅ PASS |
| 2026-12-21 | T6 (vérificateur indépendant, tour 2) | tous les parcours verts | 17 réussis (1,1 min) | ✅ PASS |
| 2026-12-21 | T7 (vérificateur indépendant, tour 2) | contrat Spellbook | HTTP 200, mêmes indicateurs, combo 742-1295 `definitelyTwoCard` | ✅ PASS |
| 2026-12-21 | Contrôle des 4 correctifs (relecteur, tour 2) | 4 corrigés, aucun nouveau défaut | 4 corrigés ; boucle Time Sieve + Thopter Assembly → bracket 4 (rejoué sur l'API réelle) ; ancienne ligne de cache sans `extraTurnLoops` lue sans erreur ; aucun nouveau défaut | ✅ PASS |
| 2026-12-21 | T8 Intégration continue (run 50815862250 sur 9744403) | jobs verts | backend, integration, frontend, e2e, stack, updater en succès | ✅ PASS |
| 2026-12-21 | Capture desktop et mobile (deck Griselbrand, 10 Game Changers) | rendu conforme à la demande | « Bracket 5 · Unlimited (estimé) », raison « 10 Game Changers : 6 au plus en bracket 4 », combo Demonic Consultation + Thassa's Oracle, checklist complète ; sur mobile le tableau défile horizontalement | ✅ PASS |

## Journal de session

### Session 2026-12-21
- ✅ Fait : cadrage (source Spellbook, affichage bracket + raisons + checklist, tutors hors scope, calcul à l'ouverture), issue #69, plan
- 📋 Prochain : étape 1
- ✅ Fait (implémentation) : étapes 1 à 4 ; revue adverse (4 défauts confirmés et corrigés) ; T1–T7 verts par un vérificateur indépendant (T2 et T5 rejoués après correction de la procédure et de l'environnement) ; capture desktop et mobile
- ✅ Validation : T1–T7 verts (vérificateur indépendant), CI verte sur 9744403 ; commits 2bedb97 (code) et 9744403 (docs) poussés sur main ; plan clôturé
- 📌 Suite demandée (2026-12-21) : après #69, nouveau plan « analyse et optimisation de deck » inspiré de Proliferate — rôles des cartes, courbe réelle (coût imprimé vs coût effectif), scores sur 100 par axe, optimiseur d'échanges (style, bracket, budget) avec enregistrement en nouvelle version
