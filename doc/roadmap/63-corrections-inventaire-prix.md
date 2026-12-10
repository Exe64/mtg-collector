---
plan:
  id: '63'
  name: 63-corrections-inventaire-prix.md
  link: https://github.com/Exe64/mtg-collector/blob/main/doc/roadmap/63-corrections-inventaire-prix.md
status: active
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
- [ ] 🧪 Tests — Rédiger et exécuter la procédure de test
- [ ] ✅ Validation — Vérifier les résultats des tests et clôturer

## Décisions techniques

| Décision | Choix retenu | Justification |
|----------|-------------|---------------|
| Bouton − avec plusieurs variantes | Une variante : retrait direct. Plusieurs : liste de choix (emplacement, état, langue, quantité) | Validé le 2026-12-10 ; on choisit de quel classeur la carte sort |
| Job de prix en panne partielle | Le lot en échec est écarté après les nouvelles tentatives ; relevé de valeur et alertes quand même ; le compte rendu donne le nombre de cartes non mises à jour | Validé le 2026-12-10 ; principe « dire la fraîcheur des données » |
| Plafond d'envoi nginx | 5 Mo | Celui que le backend accepte déjà (`backend/src/routes/import.js:9`) |
| Points d'inventaire ajoutés | Groupes tronqués à 500 lignes et pourcentage de complétion | Validé le 2026-12-10 : ce sont des affichages faux ; prix hors ligne et export réimportable restent dehors |
| Livraison | Commit et push sur main à chaque étape, aucune release | Validé le 2026-12-10 |

## Tests

### Prérequis pour les tests

### Procédure de test

### Résultats joués et vérifiés

| Date | Test | Attendu | Observé | Verdict |
|------|------|---------|---------|---------|

## Journal de session

### Session 2026-12-10
- ✅ Fait : analyse du code, cadrage, issue #63 et plan créés
- 📋 Prochain : étape 1
- 🚧 Blocages : le plafond nginx est lu dans la configuration, pas reproduit ; un proxy Traefik en amont peut imposer sa propre limite
