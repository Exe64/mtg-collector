---
plan:
  id: '60'
  name: 60-alertes-prix-discord.md
  link: https://github.com/Exe64/mtg-collector/blob/main/doc/roadmap/60-alertes-prix-discord.md
status: active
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

- [ ] Étape 1 — Adresse de webhook par compte : migration, lecture et écriture, validation stricte de l'adresse, envoi de test (S · standard → Sonnet)
- [ ] Étape 2 — Envoi après le job de prix : un message par compte avec les notifications créées (S · standard → Sonnet)
- [ ] Étape 3 — Page Alertes : champ webhook et bouton « Envoyer un test » (S · standard → Sonnet)
- [ ] 🧪 Tests — Rédiger et exécuter la procédure de test
- [ ] ✅ Validation — Vérifier les résultats des tests et clôturer

## Décisions techniques

| Décision | Choix retenu | Justification |
|----------|-------------|---------------|
| Canal | Webhook Discord | Validé le 2026-12-09 ; une requête HTTP, aucune dépendance |
| Hôtes autorisés | Uniquement `https://discord.com/api/webhooks/…` (et `discordapp.com`) | L'adresse est saisie par l'utilisateur et appelée par le serveur : aucune autre destination possible (pas de requête vers le réseau interne) |
| Réglage | Par compte, page Alertes | Validé le 2026-12-09 ; chaque compte reçoit ses propres alertes |
| Regroupement | Un message par compte et par job | Évite une rafale de messages quand plusieurs seuils sont franchis |

## Tests

### Prérequis pour les tests

### Procédure de test

### Résultats joués et vérifiés

| Date | Test | Attendu | Observé | Verdict |
|------|------|---------|---------|---------|

## Journal de session

### Session 2026-12-09
- ✅ Fait : cadrage, issue #60 et plan créés
- 📋 Prochain : étape 1
