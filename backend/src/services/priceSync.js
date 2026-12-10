import { query } from '../config/db.js';
import { logger } from '../config/logger.js';
import * as scryfall from './scryfall.js';
import { mapScryfallCard, upsertResilient } from './cards.js';

const BATCH = 75; // limite Scryfall /cards/collection
// Panne installée : après ce nombre de lots en échec d'affilée on arrête d'insister
// (chaque lot coûte jusqu'à 45 s de tentatives, et insister sur un 429 expose à un bannissement).
const MAX_FAILED_BATCHES = 3;

// Cartes à suivre : possédées ∪ en wishlist ∪ sous alerte active.
// Élargit le périmètre pour que les mouvements wishlist et les alertes de prix
// disposent d'un prix frais et d'un historique, même sur des cartes non possédées.
const TRACKED_CARDS = `
  SELECT card_id FROM collection_entries
  UNION SELECT card_id FROM wishlist
  UNION SELECT card_id FROM price_alerts WHERE active`;

/**
 * Met à jour les prix des cartes suivies (collection, wishlist, alertes) via
 * POST /cards/collection (lots de 75), puis archive l'historique du jour.
 * Un lot encore en échec après les nouvelles tentatives est écarté : ses cartes
 * gardent leur prix précédent et sont comptées dans `failed` (#63). Si aucun lot
 * ne passe, le job échoue : un relevé entièrement périmé ne doit pas passer pour frais.
 * Renvoie { updated, failed, notFound }.
 */
export async function syncCollectionPrices() {
  const { rows } = await query(
    `SELECT DISTINCT c.scryfall_id
     FROM cards c WHERE c.id IN (${TRACKED_CARDS})`,
  );

  let updated = 0;
  let failed = 0;
  let notFound = 0;
  let consecutive = 0;
  for (let i = 0; i < rows.length; i += BATCH) {
    const chunk = rows.slice(i, i + BATCH);
    let data;
    try {
      // eslint-disable-next-line no-await-in-loop -- lots séquentiels (rate-limit Scryfall)
      data = await scryfall.getCardsCollection(chunk.map((r) => ({ id: r.scryfall_id })));
    } catch (err) {
      failed += chunk.length;
      logger.warn({ err: err.message, cards: chunk.length }, 'sync prix : lot écarté après nouvelles tentatives');
      consecutive += 1;
      if (consecutive >= MAX_FAILED_BATCHES) {
        const skipped = rows.length - i - chunk.length; // lots restants : pas tentés
        failed += skipped;
        logger.warn({ skipped }, 'sync prix : Scryfall en panne, lots restants abandonnés');
        break;
      }
      continue;
    }
    consecutive = 0;
    notFound += data?.not_found?.length || 0;
    const cards = (data?.data || []).map(mapScryfallCard);
    // eslint-disable-next-line no-await-in-loop -- un INSERT multi-lignes par lot (cartes déjà locales → sets présents)
    const written = await upsertResilient(cards);
    updated += written;
    failed += cards.length - written; // carte écartée à l'écriture : son prix reste celui d'hier
  }
  if (rows.length && failed === rows.length) throw new Error('Scryfall injoignable : aucun prix mis à jour');

  await appendCardPriceHistory();
  return { updated, failed, notFound };
}

/** Archive le prix du jour pour chaque carte suivie (alimente la courbe carte). */
async function appendCardPriceHistory() {
  await query(
    `INSERT INTO card_price_history
       (card_id, snapshot_date, eur, eur_foil, eur_etched, usd, usd_foil)
     SELECT c.id, CURRENT_DATE,
            c.prices_eur, c.prices_eur_foil, c.prices_eur_etched, c.prices_usd, c.prices_usd_foil
     FROM cards c WHERE c.id IN (${TRACKED_CARDS})
     ON CONFLICT (card_id, snapshot_date) DO UPDATE SET
       eur        = EXCLUDED.eur,
       eur_foil   = EXCLUDED.eur_foil,
       eur_etched = EXCLUDED.eur_etched,
       usd        = EXCLUDED.usd,
       usd_foil   = EXCLUDED.usd_foil`,
  );
}
