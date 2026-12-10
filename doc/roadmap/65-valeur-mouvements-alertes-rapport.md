---
plan:
  id: '65'
  name: 65-valeur-mouvements-alertes-rapport.md
  link: https://github.com/Exe64/mtg-collector/blob/main/doc/roadmap/65-valeur-mouvements-alertes-rapport.md
status: active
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
- [ ] 🧪 Tests — Rédiger et exécuter la procédure de test
- [ ] ✅ Validation — Vérifier les résultats des tests et clôturer

## Décisions techniques

| Décision | Choix retenu | Justification |
|----------|-------------|---------------|
| Impact d'un mouvement | Variation unitaire multipliée par la quantité de la finition suivie seulement | La requête ne suit qu'une finition par carte ; multiplier par le total surévaluerait |
| Rapport hebdomadaire | Lundi matin, cloche et Discord, interrupteur sur la page Alertes | Validé le 2026-12-10 |
| Job de prix en échec dans la semaine | Le rapport le dit au lieu d'afficher une variation nulle | Principe « dire la fraîcheur des données » |
| Rapport : activation | Activé par défaut pour chaque compte, coupé d'un interrupteur | Un rapport éteint par défaut resterait invisible ; sans webhook, il ne sort pas de l'application |
| Rapport : envoi à la demande | Bouton « Recevoir le rapport maintenant » sur la page Alertes | Permet de le voir sans attendre lundi ; supplée un lundi passé à l'arrêt, qui n'est pas rattrapé |
| Rapport : horaire | Lundi 07:00 UTC | Après le job de prix de minuit UTC ; tous les jobs sont planifiés en UTC |
| Réarmement d'une alerte | Une seule route : réarme, avec un nouveau seuil s'il est donné | Modifier le seuil d'une alerte déclenchée la réarme, comme le fait déjà sa recréation |

## Tests

### Prérequis pour les tests

### Procédure de test

### Résultats joués et vérifiés

| Date | Test | Attendu | Observé | Verdict |
|------|------|---------|---------|---------|

## Journal de session

### Session 2026-12-10
- ✅ Fait : analyse du code, cadrage, issue #65 et plan créés
- 📋 Prochain : étape 1, après la clôture de #64
