/** Webhook Discord par compte pour les notifications (plan #60). */
export const up = (pgm) => {
  pgm.sql('ALTER TABLE users ADD COLUMN IF NOT EXISTS discord_webhook TEXT;');
};

export const down = (pgm) => {
  pgm.sql('ALTER TABLE users DROP COLUMN IF EXISTS discord_webhook;');
};
