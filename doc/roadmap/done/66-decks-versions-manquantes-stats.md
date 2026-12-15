---
plan:
  id: '66'
  name: 66-decks-versions-manquantes-stats.md
  link: https://github.com/Exe64/mtg-collector/blob/main/doc/roadmap/done/66-decks-versions-manquantes-stats.md
status: done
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
- [x] Étape 2 — Versions : enregistrer avec un libellé, lister, comparer à l'état actuel (cartes ajoutées, retirées, écart de coût), restaurer ; 20 versions gardées par deck (M · standard → Sonnet)
- [x] Étape 3 — Vérif deck : prix par carte et total pour compléter, « Copier les manquantes », « Manquantes en wishlist » sans enregistrer le deck ; « Copier les manquantes » aussi sur la fiche deck (S · standard → Sonnet)
- [x] Étape 4 — Statistiques : coût de mana moyen, terrains face à la cible du format, symboles demandés face aux sources par couleur, Game Changers en Commander (S · standard → Sonnet)
- [x] Étape 5 — Main de départ : terrains en main et mulligan, premier gratuit en Commander (XS · standard → Sonnet)
- [x] 🧪 Tests — Rédiger et exécuter la procédure de test
- [x] ✅ Validation — Vérifier les résultats des tests et clôturer

## Décisions techniques

| Décision | Choix retenu | Justification |
|----------|-------------|---------------|
| Nombre de versions | 20 par deck, la plus ancienne est supprimée au-delà | Validé le 2026-12-10 |
| Mulligan | Inclus, alors qu'il avait été écarté au cadrage de #56 | Validé le 2026-12-10 avec les points decks |
| Sources de mana | L'identité de couleur d'un terrain sert d'approximation | La table `cards` n'a pas de colonne de mana produit ; l'écart est un repère, pas une règle |
| Prix dans Vérif deck | Impression la moins chère, présentée avec la date du dernier relevé | Principe « dire la fraîcheur des données » |

## Tests

### Prérequis pour les tests

- Une base PostgreSQL et un Redis jetables, jamais ceux de l'instance réelle. Variables : `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `RUN_DB_TESTS=1`, `NODE_ENV=test`
- Schéma à jour : `npm run migrate` dans `backend/` (crée `deck_versions`)
- Parcours de bout en bout : image `mcr.microsoft.com/playwright:v1.65.2-noble`, variables `E2E_DATABASE_URL` et `E2E_REDIS_URL` pointant sur la base jetable

### Procédure de test

| # | Test | Commande | Attendu |
|---|------|----------|---------|
| T1 | Suite backend complète (unitaire et intégration) | `cd backend && npm run migrate && npm test` | 0 échec ; les sous-tests du plan dans `test/integration/decks.test.js` et `diffVersion` dans `test/decks.test.js` passent |
| T2 | Duplication (intégration) | sous-test « duplication : copie indépendante… » | 201 et nouvel identifiant ; nom « Original (copie) », format, notes, image de fond et lignes (zone, finition) repris ; modifier la copie ne change pas l'original ; deck d'un autre compte ou inconnu : 404 ; nom de 200 caractères : copie tronquée à 192 + « (copie) » |
| T3 | Versions (intégration) | sous-test « versions : enregistrer, comparer… » | libellé vide : 400 ; version listée avec son nombre de cartes ; sans changement : aucun écart ; après −1 Bolt foil, Comet retirée, Meteor passée au principal : ajoutée Meteor 10 €, retirées Comet 1 € et Lightning Bolt 5 €, écart +4 € ; restauration : liste d'origine, zones et finitions comprises ; l'état remplacé est listé « Avant restauration de « Départ » » et se restaure à son tour ; version d'un autre deck : 404 sans effet ; 20 versions gardées, restaurer la plus ancienne au moment où elle est évincée fonctionne ; supprimer le deck supprime ses versions |
| T4 | Écart entre versions (unitaire) | `diffVersion` dans `test/decks.test.js` | même carte dans une impression plus chère : ni ajoutée ni retirée, comptée dans l'écart de coût ; nom comparé à la face avant ; carte sans prix : 0 € ; réserve et « peut-être » hors comparaison |
| T5 | Vérif deck chiffrée (intégration) | sous-test « Vérif deck : coût des manquantes… » | chaque manquante porte le prix de l'impression la moins chère ; total 15 € ; 1 carte sans prix connu comptée à part ; `pricedAt` = le plus ancien relevé utilisé ; rien à compléter : 0 € et pas de date ; wishlist sans deck : 3 ajoutées sur 4 manquantes (l'inconnue reste de côté), note « Vérif deck », second envoi sans doublon, aucun deck créé ; liste vide ou réduite au « peut-être » : 400 |
| T6 | Données des statistiques (intégration) | sous-test « fiche deck : Game Changers et terrains de toutes couleurs… » | `any_color` vrai pour Command Tower et Evolving Wilds, faux pour un terrain bicolore et pour un artefact au même texte ; `game_changer` vrai pour Rhystic Study ; le texte de règles n'est pas renvoyé |
| T7 | Logique du frontend (unitaire) | `cd frontend && npm test` | 0 échec ; `deckStats` (coût moyen, terrains, symboles et sources par couleur, Game Changers en Commander seulement), `missingText`, `mulliganBottom` (premier gratuit en Commander et Brawl, pas en Duel ni en format libre) |
| T8 | Lint et construction | `cd backend && npx eslint src test` ; `cd frontend && npm run lint && npm run build` | aucun avertissement, construction réussie |
| T9 | Parcours « main de départ » | `npx playwright test` dans `e2e/` | 7 cartes, terrains de la main comptés, pioche ; mulligan : 7 cartes repiochées, 1 à remettre dessous, pioche bloquée tant qu'elle est due, puis main de 6 et 4 cartes en bibliothèque ; nouvelle main : plus de mulligan |
| T10 | Parcours « statistiques du deck » | idem | coût moyen 1.00 ; 8 terrains pour un repère de 24 ; bleu 0 symbole et 1 source (11 %), rouge 2 symboles (100 %) et 8 sources (89 %) ; pas de bloc Game Changers hors Commander |
| T11 | Parcours « versions et duplication » | idem | version enregistrée (10 cartes) ; un terrain ajouté apparaît « ajouté depuis » à 0.10 €, écart +0.10 € ; restauration : retour à 7 Mountain, l'état remplacé gardé (11 cartes) ; copie « Deck E2E (copie) » passée en Commander (Game Changers (0), repère de 36) puis supprimée ; l'original est intact |
| T12 | Parcours « Vérif deck » | idem | 2 cartes manquantes, 3 exemplaires, 5.50 € pour compléter, prix relevés au plus tôt le 15 novembre 2026 ; ligne Counterspell 4.00 € (2 × 2.00 €) ; presse-papiers « 2 Counterspell / 1 Lightning Bolt » ; wishlist : 1 ajoutée, 1 déjà présente ; aucun deck créé |
| T13 | Non-régression des 12 autres parcours | idem | 16 parcours au total, tous verts |
| T14 | Intégration continue | `gh run list` sur le dernier commit | jobs backend, integration, frontend, e2e, stack, updater verts |

Non couvert : un vrai deck Moxfield (l'appel réseau n'est pas joué, seule la liste collée l'est) ; le rendu sur téléphone des nouveaux boutons, vérifié à la lecture du code seulement ; l'exactitude du repère des brackets Commander, qui suit les règles publiées et non un test.

### Résultats joués et vérifiés

| Date | Test | Attendu | Observé | Verdict |
|------|------|---------|---------|---------|
| 2026-12-15 | T1 (vérificateur indépendant, HEAD ca8caca) | 0 échec | `npm test` backend : 131 tests, 131 réussis ; `diffVersion` et les 5 sous-tests du plan passent | ✅ PASS |
| 2026-12-15 | T2 (vérificateur indépendant, HEAD ca8caca) | copie indépendante, 404, troncature | 201, « Original (copie) », lignes reprises, original intact, 404 pour un autre compte et un deck inconnu, 192 + « (copie) » | ✅ PASS |
| 2026-12-15 | T3 (vérificateur indépendant, HEAD ca8caca) | versions complètes | 400 sur libellé vide ; écart +4 € (Meteor ajoutée, Comet et Bolt retirées) ; restauration fidèle ; état remplacé gardé ; 20 gardées | ✅ PASS |
| 2026-12-15 | T4 (vérificateur indépendant, HEAD ca8caca) | écart par nom | impression plus chère comptée dans l'écart seulement ; face avant ; sans prix 0 € ; réserve exclue | ✅ PASS |
| 2026-12-15 | T5 (vérificateur indépendant, HEAD ca8caca) | 15 €, wishlist sans deck | total 15 €, 1 sans prix, `pricedAt` 2026-11-01 ; deck complet 0 € ; wishlist 3 ajoutées sur 4, second envoi 0 | ✅ PASS |
| 2026-12-15 | T6 (vérificateur indépendant, HEAD ca8caca) | any_color, game_changer | Command Tower et Evolving Wilds vrais, bicolore et artefact faux, Rhystic Study Game Changer, pas de texte de règles | ✅ PASS |
| 2026-12-15 | T7 (vérificateur indépendant, HEAD ca8caca) | 0 échec | `npm test` frontend : 26 réussis, dont deckStats, mulliganBottom, missingText | ✅ PASS |
| 2026-12-15 | T8 (vérificateur indépendant, HEAD ca8caca) | lint et build propres | lint backend (`npm run lint`) et frontend sans avertissement, build réussi | ✅ PASS |
| 2026-12-15 | T9 (vérificateur indépendant, HEAD ca8caca) | main de départ | 7 cartes, pioche 8, mulligan 7 puis 1 dessous, pioche bloquée, main de 6 et 4 en bibliothèque | ✅ PASS |
| 2026-12-15 | T10 (vérificateur indépendant, HEAD ca8caca) | statistiques | coût moyen 1.00 ; 8 terrains / 24 ; bleu 0 symbole 1 source (11 %), rouge 2 (100 %) 8 sources (89 %) | ✅ PASS |
| 2026-12-15 | T11 (vérificateur indépendant, HEAD ca8caca) | versions et duplication | 10 cartes, +0.10 €, restauration à 7 Mountain, version 11 cartes ; copie Commander (Game Changers (0), 36) supprimée | ✅ PASS |
| 2026-12-15 | T12 (vérificateur indépendant, HEAD ca8caca) | Vérif deck | 3 exemplaires, 5.50 €, 15 novembre 2026, Counterspell 4.00 €, presse-papiers correct, wishlist 1 + 1, aucun deck créé | ✅ PASS |
| 2026-12-15 | T13 (vérificateur indépendant, HEAD ca8caca) | tous les parcours verts | 17 parcours réussis (16 prévus + celui de #68) | ✅ PASS |
| 2026-12-15 | T14 (vérificateur indépendant, HEAD ca8caca) | CI verte | run 49449775475 sur ca8caca : backend, integration, frontend, e2e, stack, updater en succès | ✅ PASS |

## Journal de session

### Session 2026-12-10
- ✅ Fait : analyse du code, cadrage, issue #66 et plan créés
- 📋 Prochain : étape 1, après la clôture de #65

### Session 2026-12-15
- ✅ Fait : procédure T1–T14 jouée par un vérificateur indépendant, 14/14 PASS ; plan clôturé
