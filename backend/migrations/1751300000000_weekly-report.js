/** Rapport hebdomadaire de valeur (plan #65) : activé par défaut, chaque compte peut le couper. */
export const up = (pgm) => {
  pgm.sql('ALTER TABLE users ADD COLUMN IF NOT EXISTS weekly_report BOOLEAN NOT NULL DEFAULT TRUE;');
};

export const down = (pgm) => {
  pgm.sql('ALTER TABLE users DROP COLUMN IF EXISTS weekly_report;');
};
