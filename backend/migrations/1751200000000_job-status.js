/** État durable des jobs (plan #64) : dernier lancement, dernière réussite, dernier échec. */
export const up = (pgm) => {
  pgm.sql(`
    CREATE TABLE IF NOT EXISTS job_status (
      name            VARCHAR(40) PRIMARY KEY,
      last_started_at TIMESTAMPTZ,
      last_ok_at      TIMESTAMPTZ,
      last_ok_info    JSONB,
      last_fail_at    TIMESTAMPTZ,
      last_error      TEXT
    );
  `);
};

export const down = (pgm) => {
  pgm.sql('DROP TABLE IF EXISTS job_status;');
};
