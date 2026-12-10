import { createRequire } from 'node:module';

// `pg` vient du backend : pas de seconde copie à installer ici.
const { Client } = createRequire(new URL('../backend/package.json', import.meta.url))('pg');

export const CARDS = {
  bolt: '44444444-4444-4444-4444-000000000001',
  vents: '44444444-4444-4444-4444-000000000002',
  mountain: '44444444-4444-4444-4444-000000000003',
};

/** Vide la base de test puis y pose trois cartes : aucun appel à Scryfall pendant les parcours. */
export default async function seed() {
  const db = new Client({ connectionString: process.env.E2E_DATABASE_URL });
  await db.connect();
  try {
    await db.query('TRUNCATE users, cards, sets, job_status RESTART IDENTITY CASCADE');
    await db.query("INSERT INTO sets (code, name) VALUES ('tst', 'Test Set')");
    await db.query(
      `INSERT INTO cards (scryfall_id, oracle_id, name, name_fr, set_code, set_name, collector_number,
                          type_line, mana_cost, cmc, colors, color_identity, rarity, finishes, prices_eur, legalities)
       VALUES ($1, $1, 'Lightning Bolt', 'Foudre', 'tst', 'Test Set', '1', 'Instant', '{R}', 1, '{R}', '{R}', 'common', '{nonfoil,foil}', 1.50, '{"modern":"legal"}'),
              ($2, $2, 'Steam Vents', 'Cheminées à vapeur', 'tst', 'Test Set', '2', 'Land — Island Mountain', '', 0, '{}', '{U,R}', 'rare', '{nonfoil,foil}', 12.00, '{"modern":"legal"}'),
              ($3, $3, 'Mountain', 'Montagne', 'tst', 'Test Set', '3', 'Basic Land — Mountain', '', 0, '{}', '{R}', 'common', '{nonfoil,foil}', 0.10, '{"modern":"legal"}')`,
      [CARDS.bolt, CARDS.vents, CARDS.mountain],
    );
  } finally {
    await db.end();
  }
}
