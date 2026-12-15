---
plan:
  id: '47'
  name: 47-alias-backend-reseau-partage.md
  link: https://github.com/Exe64/mtg-collector/blob/main/doc/roadmap/done/47-alias-backend-reseau-partage.md
status: done
date: 2026-12-01
description: >
  Incident prod : 502 sur toutes les routes /api. nginx résolvait l'alias
  « backend » vers le backend d'une autre app sur le réseau partagé web_network.
  Le backend reçoit un alias réseau unique, mtg-backend.
priority: high
complexity: XS
intent: null
depends_on: []
blocks: []
scope:
  modules:
    - docker-compose.yml
    - frontend/nginx.conf
  patterns: []
issue:
  id: 47
  url: https://github.com/Exe64/mtg-collector/issues/47
---

# [🚑] Plan #47 - Alias backend unique sur réseau partagé

> Urgence (PROD DOWN) : correctif appliqué avant planification, traçabilité après coup.

## Objectif

Rendre la résolution de l'upstream nginx déterministe quand le frontend partage un réseau Docker avec d'autres stacks.

## Contexte

- Symptôme : « Erreur 502 » au login sur https://collection.magicthegathering.fr. Toutes les routes `/api` étaient en 502, mais le frontend statique restait servi.
- En prod (VPS OVH), `docker-compose.vps.yml` branche le frontend sur `default` + `web_network` (Traefik).
- Sur `web_network`, `hycu_wizard_api` porte aussi l'alias `backend`.
- nginx résout `backend` une seule fois, au démarrage. Après le redéploiement v1.3.2, il a obtenu 172.18.0.2 (HYCU), d'où `connect() failed (111: Connection refused)`.
- Avant, ça marchait par chance : le DNS Docker répondait d'abord avec la bonne IP.

## Étapes

- [x] Mitigation prod : `docker restart mtg-collector-frontend-1` → `backend` résolu en 172.22.0.3, `/api/health` 200.
- [x] `docker-compose.yml` : alias `mtg-backend` sur le réseau `default` du backend.
- [x] `frontend/nginx.conf` : `proxy_pass http://mtg-backend:3001`.
- [x] Release patch v1.3.3.
- [x] Déploiement prod v1.3.3 (Administration → Mettre à jour).
- [x] 🧪 Tests
- [x] ✅ Validation

## Tests

| # | Procédure | Attendu | Résultat |
|---|---|---|---|
| 1 | Dev : `docker compose up -d --build backend frontend` puis `docker exec mtg-collector-frontend-1 getent hosts mtg-backend` | IP du backend mtg | ✅ 172.20.0.4 |
| 2 | Dev : `curl http://localhost/api/health` | 200 | ✅ 200 |
| 3 | Dev : `POST /api/auth/login` avec de faux identifiants | 401 « Identifiants invalides » | ✅ 401 |
| 4 | Prod après déploiement v1.3.3 : `curl https://collection.magicthegathering.fr/api/health` | 200, version 1.3.3 | ⏳ en attente du déploiement |

## Validation

Voir le résultat du test 4, ajouté après le déploiement.

### Session 2026-12-15
- ✅ Fait : déploiement prod v1.3.3 confirmé par l'utilisateur, plan clôturé
