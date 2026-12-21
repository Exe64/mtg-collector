# Roadmap MTG Collector

> Backlog actif. L'historique détaillé est archivé dans `_archives/`.
> Dernière mise à jour : 2026-12-21.

## Contexte

Backlog consolidé : plans nommés d'après leur issue GitHub (voir `doc/roadmap/`).
- « À faire » : travaux restants, triés par priorité.
- « Fait » : ce qui a été livré et validé.

---

## À faire



## Fait

- **[Issue: #69] `#69` — Bracket Commander estimé sur la fiche deck** (2026-12-21) 🔵 — Panneau « Bracket » sur les decks Commander : bracket estimé selon les Commander Brackets de Wizards (14 décembre 2026), raisons, cartes en cause et checklist par bracket ; Game Changers d'après Scryfall, fast mana d'après la liste de Wizards, combos à deux cartes, tours supplémentaires (boucles comprises) et destruction de terrains d'après Commander Spellbook ; estimation partielle signalée si Spellbook ne répond pas.
  [`69-bracket-commander-fiche-deck.md`](done/69-bracket-commander-fiche-deck.md)
- **[Issue: #67] `#67` — Interface alignée sur DESIGN.md** (2026-12-15) 🔵 — Confirmations dans la fenêtre de l'application, icônes Lucide à la place des emojis, réussites en vert, état de la base et de Redis en texte, main de départ et fiche carte agrandies.
  [`67-interface-alignee-design.md`](done/67-interface-alignee-design.md)
- **[Issue: #66] `#66` — Decks : versions, coût des manquantes, statistiques de mana et mulligan** (2026-12-15) 🔵 — Dupliquer un deck, versions (enregistrer, comparer, restaurer, 20 gardées), coût des manquantes et wishlist sans enregistrer dans Vérif deck, statistiques de mana et Game Changers, mulligan.
  [`66-decks-versions-manquantes-stats.md`](done/66-decks-versions-manquantes-stats.md)
- **[Issue: #68] `#68` — Recherche avancée : toutes les cartes, possédées ou manquantes** (2026-12-15) 🔵 — Page « Recherche » : type, type de créature (catalogue Scryfall), mots-clés, texte, couleurs ou identité, coût, rareté, édition, format et syntaxe Scryfall libre, sur toutes les cartes Scryfall ; nombre d'exemplaires possédés toutes éditions confondues ; filtre Toutes / Possédées / Manquantes (5 pages Scryfall au plus par appel) ; wishlist en un clic, ajout pré-rempli, lien vers ses exemplaires.
  [`68-recherche-avancee.md`](done/68-recherche-avancee.md)
- **[Issue: #65] `#65` — Valeur : mouvements pondérés, alertes réarmables, courbe et rapport hebdomadaire** (2026-12-10) 🔵 — Mouvements : nombre d'exemplaires et impact total par carte, tri par impact ou par prix unitaire, effet marché sur la période ; alertes : réarmement, seuil modifiable sur place, écart restant, pastille éteinte dès la lecture ; courbe de valeur sur tout l'historique, avec variation, minimum et maximum de la période ; rapport hebdomadaire le lundi dans les notifications et sur Discord, coupé d'un interrupteur ou demandé sur-le-champ.
  [`65-valeur-mouvements-alertes-rapport.md`](done/65-valeur-mouvements-alertes-rapport.md)
- **[Issue: #64] `#64` — Exploitation : suivi des jobs, mot de passe, test de restauration, CI sur la pile complète** (2026-12-10) 🔵 — Résultat de chaque job gardé en base et affiché dans l'Administration, alerte aux administrateurs (cloche et Discord) au premier échec, job de prix en retard relancé au démarrage ; changement de mot de passe sur la page Sécurité, autres appareils déconnectés, commande de secours ; test de restauration strict, comparé à la production, à planifier chaque semaine, résultat et ancienneté des sauvegardes signalés dans l'Administration ; CI qui construit les deux images et vérifie la pile à travers nginx, comme l'agent de mise à jour ; code de double authentification de la tranche voisine de nouveau accepté.
  [`64-exploitation-jobs-sauvegardes-ci.md`](done/64-exploitation-jobs-sauvegardes-ci.md)
- **[Issue: #63] `#63` — Corrections d'inventaire et de prix** (2026-12-10) 🔵 — Bouton − qui retire sur la variante réellement possédée (liste de choix s'il y en a plusieurs) ; import : confirmation avant « Remplacer », fichiers jusqu'à 5 Mo, aperçus hors limite de requêtes ; ajout et suppression écrits avec leur ligne de journal ; alertes et prix cibles sur la cote foil des impressions foil uniquement ; appels Scryfall avec délai maximal et nouvelles tentatives, lot en échec écarté et compté ; groupes de collection chargés en entier à la demande ; même pourcentage de complétion sur la tuile et le détail d'une extension.
  [`63-corrections-inventaire-prix.md`](done/63-corrections-inventaire-prix.md)
- **[Issue: #62] `#62` — Consultation hors ligne de la collection et de la wishlist** (2026-12-10) 🔵 — Copie locale en lecture seule, mise à jour une fois par jour ; sans réseau, l'application démarre sur un écran de recherche par nom français ou anglais (versions possédées, emplacement, wishlist) ; copie effacée à la déconnexion ; parcours hors ligne dans le test de bout en bout.
  [`62-consultation-hors-ligne.md`](done/62-consultation-hors-ligne.md)
- **[Issue: #61] `#61` — Wishlist orientée achat** (2026-12-10) 🔵 — Quantité voulue et prix cible par ligne ; notification unique (cloche et Discord) quand le prix cible est atteint, réarmée si la cible change ; coût estimé multiplié par la quantité ; « Manquantes en wishlist » reporte la quantité manquante ; « Copier la liste ».
  [`61-wishlist-achat.md`](done/61-wishlist-achat.md)
- **[Issue: #60] `#60` — Alertes de prix vers Discord** (2026-12-09) 🔵 — Webhook Discord par compte (page Alertes, envoi de test) ; après chaque mise à jour des prix, les alertes déclenchées partent en un message par compte ; seules les adresses `https://discord.com/api/webhooks/…` sont acceptées.
  [`60-alertes-prix-discord.md`](done/60-alertes-prix-discord.md)
- **[Issue: #56] `#56` — Decks hors Commander : règles 60/15/4 et main de départ** (2026-12-09) 🔵 — Formats construits (Standard, Pioneer, Modern, Legacy, Vintage, Pauper, Historic, Timeless, Premodern, Old School, Penny) : 60 cartes minimum, réserve de 15 maximum, 4 exemplaires maximum ; modale « Main de départ » sur la fiche deck (7 cartes du principal, nouvelle main, pioche).
  [`56-decks-hors-commander.md`](done/56-decks-hors-commander.md)
- **[Issue: #55] `#55` — Robustesse des decks et test de bout en bout** (2026-12-09) 🔵 — Noms français reconnus dans les listes collées (import de deck, Vérif deck, packs de lands) ; clics −/+ des terrains de base envoyés en quittant la fiche ; test de bout en bout Playwright (`e2e/`) avec job CI ; `DeckDetail.jsx` découpé en composants.
  [`55-robustesse-decks-e2e.md`](done/55-robustesse-decks-e2e.md)
- **[Issue: #54] `#54` — Documentation alignée sur « MTG Collector »** (2026-12-09) 🔵 — Un seul nom dans PRODUCT.md, DESIGN.md, API.md, roadmap.md et les package.json ; PRODUCT.md complété (Decks, Packs de lands, Commandants, Sécurité, EDHREC, Commander Spellbook).
  [`54-documentation-nom-mtg-collector.md`](done/54-documentation-nom-mtg-collector.md)
- **[Issue: #53] `#53` — Ajouter des terrains de base à un deck sans galère** (2026-12-09) 🔵 — Nom exact en tête de la recherche de cartes (Mountain n'est plus noyée) ; rangée « Terrains de base » sur la fiche deck : −/+ et nombre par terrain, limités à l'identité du commandant.
  [`53-terrains-de-base-deck.md`](done/53-terrains-de-base-deck.md)
- **[Issue: #52] `#52` — Packs de lands prêts à ajouter** (2026-12-09) 🔵 — Packs de lands personnels (page dédiée, suggestion par cycles, deck, liste collée, vide) ajoutés en un clic depuis la fiche deck, basiques complétés.
  [`52-packs-de-lands.md`](done/52-packs-de-lands.md)
- **[Issue: #51] `#51` — Recherche d'ajout filtrée par l'identité du commandant** (2026-12-08) 🔵 — Decks Commander : la recherche « Ajouter une carte » respecte l'identité de couleur du commandant (filtre `id<=`), sauf en zone Commandant.
  [`51-recherche-identite-commandant.md`](done/51-recherche-identite-commandant.md)

- **[Issue: #47] `#47` — Alias backend unique sur réseau partagé** (2026-12-01) 🚑 — Incident prod : 502 sur `/api`. Sur `web_network`, nginx résolvait `backend` vers le backend d'une autre app. Correctif : alias réseau `mtg-backend` (v1.3.3).
  [`47-alias-backend-reseau-partage.md`](done/47-alias-backend-reseau-partage.md)

- **[Issue: #4] `#4` — Trouver un commandant** (2026-11-16) 🔵 — Page « Commandants » façon find-commander de Manamancer : catalogue légal filtrable (classement EDHREC), Ma collection (% du deck moyen possédé et coût pour compléter), thèmes et typal, Matchmaker, présélection et comparaison ; fiche en page dédiée avec decklist complète, variantes EDHREC (thème, Budget / Cher, niveaux 1-5), combos Commander Spellbook ; possession par carte, toutes éditions. Cache EDHREC / Spellbook en base (7 j).
  [`4-trouver-un-commandant.md`](done/4-trouver-un-commandant.md)

- **[Issue: #39] `#39` — Decks : filtrer et grouper par format** (2026-11-16) 🔵 — Page Decks : une section par format (ordre alphabétique) et un filtre par format mémorisé dans l'URL (`?format=`) (v1.2.0).
  [`39-decks-filtre-format.md`](done/39-decks-filtre-format.md)

- **[Issue: #37] `#37` — Pied de page copyright et encart dons** (2026-11-16) 🔵 — Footer © Julien DUMUR / GitHub / Ko-fi / version / licence sur toutes les pages, encart « Soutenir le projet » avec boutons Ko-fi et PayPal à logos dans l'administration (v1.1.0 → v1.1.3).
  [`37-footer-copyright-dons.md`](done/37-footer-copyright-dons.md)

### Plans livrés (2026-11-16)

- **[Issue: #38] `#38` — Agent de mise à jour : fichiers compose de la stack en cours** (2026-11-16) 🔵 — L'agent reprend les fichiers compose des conteneurs en cours (label `config_files`), refuse avant tout arrêt si incohérent, et cite la vraie erreur de `docker compose` dans le statut. Suite de l'incident VPS (port 80 / `docker-compose.vps.yml` ignoré).
  [`38-agent-fichiers-compose.md`](done/38-agent-fichiers-compose.md)

- **[Issue: #33] `#33` — Mise à jour depuis l'application** (2026-11-16) 🔵 — Version unique + `npm run release`, release GitHub sur tag `vX.Y.Z` (v1.0.0 publiée), détection quotidienne dans l'admin, mise à jour en un clic via agent hôte systemd (sauvegarde, checkout du tag, rebuild, rollback automatique code + base), suivi live, doc `updating.md`, E2E systemd/SELinux.
  [`33-mise-a-jour-depuis-app.md`](done/33-mise-a-jour-depuis-app.md)

- **[Issue: #32] `#32` — README vitrine et préparation du dépôt public** (2026-11-17) 🔵 — README anglais vitrine + README.fr.md avec captures, guides installation / exploitation / sauvegardes dans doc/, LICENSE AGPL-3.0, SECURITY.md, CONTRIBUTING.md, audit gitleaks propre.
  [`32-readme-vitrine.md`](done/32-readme-vitrine.md)

- **[Issue: #35] `#35` — Suggestions qui restent ouvertes après la recherche** (2026-11-16) 🔵 — La liste d'autocomplétion de « Ajouter des cartes » ne s'ouvre plus que sur saisie, plus après Entrée ou clic sur une suggestion.
  [`35-suggestions-restent-ouvertes.md`](done/35-suggestions-restent-ouvertes.md)

- **[Issue: #36] `#36` — Codes de secours MFA** (2026-11-16) 🔵 — Codes de secours acceptés à la désactivation et à la connexion (`verifyTotp` ne lève plus sur un code non numérique) ; téléchargement .txt des codes après activation.
  [`36-mfa-codes-secours.md`](done/36-mfa-codes-secours.md)

- **[Issue: #34] `#34` — Alertes Dependabot** (2026-11-16) 🔵 — Override `glob` ^14.0.2 (backend + frontend, minimatch 11 inclus), brace-expansion 1.1.22 ; alerte deepmerge ignorée (aucun correctif publié, build seulement).
  [`34-alertes-dependabot.md`](done/34-alertes-dependabot.md)

### Plans livrés (2026-11-15)

- **[Issue: #31] `#31` — Gestion des decks** (2026-11-15) 🔵 — Decks comparés à la collection, impression possédée sinon la moins chère (ou l'édition et la finition de la liste importée), légalité par format et règles Commander, statistiques, image de fond, CCM et prix par ligne ; « Construire avec » et « Vérif deck » branchés.
  [`31-gestion-des-decks.md`](done/31-gestion-des-decks.md)

- **[Issue: #30] `#30` — Corrections de l'audit applicatif** (2026-11-15) 🔵 — +/- rapide, PATCH et édition en masse transactionnels ; déplacements journalisés ; csv-parse 7 et conteneur non-root ; validation des `:id` et dates ; synchro prix et import en lot ; cache nginx ; jobs sérialisés ; tests d'intégration des mutations.
  [`30-corrections-audit-applicatif.md`](done/30-corrections-audit-applicatif.md)

### Plans livrés (2026-10-05 → 2026-10-20)

- **[Issue: #3] `#3` — Refonte visuelle inspirée de Manamancer** (2026-10-20) 🔵 — Zinc chaud et sable doré, titres Cormorant SC, barre fine en verre, hero « MTG Collector » à fonds rotatifs tirés de la collection, tuiles illustrées, connexion « dans l'espace », largeur uniforme ; route `GET /api/collection/hero-arts`.
  [`3-refonte-visuelle-manamancer.md`](done/3-refonte-visuelle-manamancer.md)

- **[Issue: #2] `#2` — Corrections de l'audit d'interface** (2026-10-05) 🔵 — Contraste, focus, modales natives, étiquettes, cibles tactiles, couleurs des graphiques et chargement par route du frontend.
  [`2-corrections-audit-interface.md`](done/2-corrections-audit-interface.md)

---

## Archivé
