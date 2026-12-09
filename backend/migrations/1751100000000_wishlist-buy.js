/** Wishlist orientée achat (plan #61) : quantité voulue, prix cible, date du signal « cible atteinte ». */
export const up = (pgm) => {
  pgm.sql(`
    ALTER TABLE wishlist
      ADD COLUMN IF NOT EXISTS quantity           INTEGER NOT NULL DEFAULT 1 CHECK (quantity BETWEEN 1 AND 999),
      ADD COLUMN IF NOT EXISTS target_eur         NUMERIC(10,2) CHECK (target_eur > 0),
      ADD COLUMN IF NOT EXISTS target_notified_at TIMESTAMPTZ;
  `);
};

export const down = (pgm) => {
  pgm.sql(`
    ALTER TABLE wishlist
      DROP COLUMN IF EXISTS quantity,
      DROP COLUMN IF EXISTS target_eur,
      DROP COLUMN IF EXISTS target_notified_at;
  `);
};
