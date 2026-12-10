/** Versions d'un deck (plan #66) : la liste des cartes à un instant donné, 20 gardées par deck. */
export const up = (pgm) => {
  pgm.sql(`
    CREATE TABLE IF NOT EXISTS deck_versions (
      id         SERIAL PRIMARY KEY,
      deck_id    INTEGER NOT NULL REFERENCES decks(id) ON DELETE CASCADE,
      label      VARCHAR(100) NOT NULL,
      -- [{ card_id, zone, quantity, finish }] : les lignes de deck_cards telles qu'elles étaient
      cards      JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS idx_deck_versions_deck ON deck_versions (deck_id, id DESC);
  `);
};

export const down = (pgm) => {
  pgm.sql('DROP TABLE IF EXISTS deck_versions;');
};
