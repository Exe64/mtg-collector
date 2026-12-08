/** Packs de lands personnels (plan #52) : terrains non-basiques par nom, couleurs déduites. */
export const up = (pgm) => {
  pgm.sql(`
    CREATE TABLE IF NOT EXISTS land_packs (
      id          SERIAL PRIMARY KEY,
      user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name        VARCHAR(100) NOT NULL,
      colors      VARCHAR(5) NOT NULL DEFAULT '',
      cards       JSONB NOT NULL DEFAULT '[]',
      created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS idx_land_packs_user ON land_packs (user_id);
  `);
};

export const down = (pgm) => {
  pgm.sql('DROP TABLE IF EXISTS land_packs;');
};
