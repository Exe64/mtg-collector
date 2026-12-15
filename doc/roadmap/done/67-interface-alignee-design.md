---
plan:
  id: '67'
  name: 67-interface-alignee-design.md
  link: https://github.com/Exe64/mtg-collector/blob/main/doc/roadmap/done/67-interface-alignee-design.md
status: done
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
    - frontend/src/components/decks/SampleHand.jsx
    - frontend/src/components/decks/Versions.jsx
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
- Main de départ (`frontend/src/components/decks/SampleHand.jsx:40`, plafonnée à `max-w-4xl`) et fiche carte (`frontend/src/components/ui/CardModal.jsx:121`, `max-w-3xl`, image de 256 px) illisibles sur grand écran (demande du 2026-12-15)
- Septième confirmation native ajoutée par #66 : `frontend/src/components/decks/Versions.jsx:63`

### Hors scope
- Toute refonte de mise en page
- Nouveaux composants au-delà de ce que demande une confirmation

## Étapes

- [x] Étape 1 — Les six confirmations natives du navigateur passent par la fenêtre de l'application (S · standard → Sonnet)
- [x] Étape 2 — Emojis remplacés par des icônes Lucide (XS · standard → Sonnet)
- [x] Étape 3 — Messages de réussite dans la couleur prévue par DESIGN.md ; état de la base et de Redis lisible sans dépendre de la couleur (XS · standard → Sonnet)
- [x] Étape 4 — Main de départ et fiche carte agrandies : cartes lisibles sur grand écran (XS · standard → Sonnet)
- [x] 🧪 Tests — Rédiger et exécuter la procédure de test
- [x] ✅ Validation — Vérifier les résultats des tests et clôturer

## Décisions techniques

| Décision | Choix retenu | Justification |
|----------|-------------|---------------|
| Ordre | Après #63 à #66 | Ces plans modifient les mêmes fichiers ; passer en dernier évite de reprendre deux fois les mêmes écrans |
| Référence | DESIGN.md tel qu'il est | Les règles sont déjà décidées ; le plan n'en crée aucune |
| Confirmations | Hook `useConfirm` (`frontend/src/components/ui/useConfirm.jsx`) sur la `Modal` existante, bouton rose pour une suppression | Une seule fenêtre pour les sept confirmations, même allure que « Remplacer la collection » |
| Couleur des réussites | `gain-400` (le vert) | DESIGN.md ne nomme pas de couleur de réussite ; `emerald` était le vert d'avant la refonte et c'est devenu le bleu des montants ; le vert restant est `gain` |
| Pastilles base et Redis | Pastille plus texte « en ligne » / « hors ligne » | Lisible sans la couleur, et par un lecteur d'écran |

## Tests

### Prérequis pour les tests

- Base PostgreSQL et Redis jetables (conteneurs `mtg-it-pg` et `mtg-it-redis`), jamais ceux de l'instance réelle
- Parcours de bout en bout dans l'image `mcr.microsoft.com/playwright:v1.65.2-noble`, variables `E2E_DATABASE_URL` et `E2E_REDIS_URL`

### Procédure de test

| # | Test | Commande | Attendu |
|---|------|----------|---------|
| T1 | Plus aucune confirmation native | `grep -rn "window.confirm" frontend/src` | aucune occurrence hors du commentaire de `useConfirm.jsx` |
| T2 | Plus aucun emoji dans l'interface | recherche des caractères emoji dans `frontend/src/**/*.jsx` | aucun emoji ; seuls restent des signes typographiques (→, ✓, ✕, ★ foil) |
| T3 | Plus de `emerald` pour une réussite | lecture des occurrences de `emerald` dans `frontend/src` | uniquement montants, jauges, quantité possédée |
| T4 | Lint, tests unitaires, build du frontend | `cd frontend && npm run lint && npm test && npm run build` | aucun avertissement, 0 échec, build réussi |
| T5 | Confirmations dans la fenêtre de l'application | `npx playwright test` dans `e2e/` | parcours « versions et duplication » : la restauration et la suppression du deck passent par une fenêtre « Restaurer « Avant essai » ? » et « Supprimer le deck « Deck E2E (copie) » ? » |
| T6 | État de la base et de Redis en texte | idem, parcours « administration » | lignes Base de données et Redis : « en ligne » |
| T7 | Non-régression | idem | 17 parcours, tous verts |
| T8 | Agrandissement des fenêtres | lecture du code | main de départ jusqu'à 100rem (7 colonnes dès `lg`), fiche carte `max-w-5xl` avec image de 320 à 384 px |
| T9 | Intégration continue | `gh run list` sur le commit poussé | backend, integration, frontend, e2e, stack, updater verts |

Non couvert : rendu visuel des nouvelles tailles sur l'écran de l'utilisateur, à vérifier en ouvrant la main de départ et une fiche carte.

**Corrections après le tour 1 :** ⏳ remplacé par l'icône `Hourglass` ; `row()` du parcours « administration » ne retient plus les boutons ; `Modal` arrête la propagation de `cancel` ; « Ajoutées depuis » en `gain-400`.

### Résultats joués et vérifiés

| Date | Test | Attendu | Observé | Verdict |
|------|------|---------|---------|---------|
| 2026-12-15 | T1 (tour 1) | aucune confirmation native | seul le commentaire de `useConfirm.jsx` contient `window.confirm` | ✅ PASS |
| 2026-12-15 | T2 (tour 1) | aucun emoji | ⏳ restant 3 fois (`UpdateCard.jsx:164`, `:200`, `Accounts.jsx:25`) | ❌ FAIL |
| 2026-12-15 | T3 (tour 1) | emerald réservé | montants, jauges et possession seulement ; « Ajoutées depuis » des versions en emerald, limite | ✅ PASS |
| 2026-12-15 | T4 (tour 1) | lint, 26 tests, build | lint propre, 26/26, build réussi | ✅ PASS |
| 2026-12-15 | T5 (tour 1) | confirmations dans l'application | parcours « versions et duplication » vert, via les deux fenêtres | ✅ PASS |
| 2026-12-15 | T6 (tour 1) | « en ligne » | non atteint : parcours « administration » en échec avant | ⚠️ bloqué |
| 2026-12-15 | T7 (tour 1) | 17 parcours verts | 15 réussis, 1 échec (« administration » : le texte des boutons Sync bulk-data, Sync noms FR et MAJ des prix, sans emoji, est identique à celui des lignes de job → violation de mode strict), 1 non joué | ❌ FAIL |
| 2026-12-15 | T8 (tour 1) | tailles | main jusqu'à 100rem, 7 colonnes dès `lg` ; fiche `max-w-5xl`, image 320 à 384 px | ✅ PASS |
| 2026-12-15 | Revue (tour 1) | — | Échap dans une confirmation ouverte dans une autre fenêtre (EditDeck, Versions) fermait aussi la fenêtre parente : React propage `cancel` | ❌ défaut |
| 2026-12-15 | T2 (tour 2) | aucun emoji | seuls des signes typographiques (✓ ✗ ✕ ✦ ★) ; aucun emoji | ✅ PASS |
| 2026-12-15 | T6 (tour 2) | « en ligne » | Base de données et Redis : « en ligne », parcours « administration » vert | ✅ PASS |
| 2026-12-15 | T7 (tour 2) | 17 parcours verts | 17 réussis (58.9 s), aucune reprise | ✅ PASS |
| 2026-12-15 | Revue (tour 2) | Échap ne ferme que la fenêtre du dessus | `stopPropagation` dans `Modal` : la fenêtre parente reste ouverte, sans effet sur une fenêtre seule | ✅ PASS |
| 2026-12-15 | T9 CI GitHub, commit deec191 (run 49510248656) | 6 jobs verts | backend, integration, frontend, e2e, stack, updater : success | ✅ PASS |

## Journal de session

### Session 2026-12-10
- ✅ Fait : analyse du code, cadrage, issue #67 et plan créés
- 📋 Prochain : étape 1, après la clôture de #63 à #66

### Session 2026-12-15
- ✅ Fait : étapes 1 à 4 (confirmations, icônes, couleur des réussites et pastilles, fenêtres agrandies), tests T1–T8 verts au tour 2
- ✅ Fait : T9 CI verte (run 49510248656), plan clôturé
- ➕ Retouche demandée après clôture : fiche carte portée à 1280 px (`max-w-7xl`), image à 448 px dès `lg` ; lint, 26 tests unitaires et build verts ; publié en v1.3.4
- ➕ Retouche : image de la fiche carte réduite d'environ 10 % (448 → 400 px dès `lg`, 320 → 288 px dès `md`), texte de la fiche agrandi d'un cran (`text-xs`→`text-sm`, `text-sm`→`text-base`, titre `text-3xl`)
