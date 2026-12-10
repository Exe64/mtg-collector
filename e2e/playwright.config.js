import { defineConfig, devices } from '@playwright/test';

// Base et Redis jetables, nommés à part : `global-setup.js` VIDE cette base.
const { E2E_DATABASE_URL, E2E_REDIS_URL } = process.env;
if (!E2E_DATABASE_URL || !E2E_REDIS_URL) {
  throw new Error('E2E_DATABASE_URL et E2E_REDIS_URL sont requis (base de test jetable : elle est vidée).');
}
const API_PORT = process.env.E2E_API_PORT || '3901';
const WEB_PORT = process.env.E2E_WEB_PORT || '3900';
const API_URL = `http://127.0.0.1:${API_PORT}`;
const WEB_URL = `http://127.0.0.1:${WEB_PORT}`;
// Version construite, servie à part pour le parcours hors ligne (même valeur par défaut dans smoke.spec.js).
const PREVIEW_PORT = process.env.E2E_PREVIEW_PORT || '3902';

export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.js',
  globalSetup: './global-setup.js',
  workers: 1,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: { ...devices['Desktop Chrome'], baseURL: WEB_URL, trace: 'retain-on-failure' },
  // E2E_NO_SERVERS=1 : serveurs déjà lancés à la main (runner Playwright en conteneur, par exemple).
  webServer: process.env.E2E_NO_SERVERS ? undefined : [
    {
      // `npm start` migre la base puis démarre l'API.
      command: 'npm start',
      cwd: '../backend',
      url: `${API_URL}/api/auth/setup-status`,
      env: {
        PORT: API_PORT,
        DATABASE_URL: E2E_DATABASE_URL,
        REDIS_URL: E2E_REDIS_URL,
        JWT_SECRET: 'e2e-secret-e2e-secret-e2e-secret-e2e-secret',
        JWT_REFRESH_SECRET: 'e2e-refresh-e2e-refresh-e2e-refresh-e2e-refresh',
        COOKIE_SECURE: 'false',
        TRUST_PROXY: '0',
        NODE_ENV: 'test',
        // Les parcours rechargent la page des dizaines de fois par minute : au-delà du plafond de 300 requêtes.
        GLOBAL_RATE_LIMIT: '5000',
      },
    },
    {
      command: `npx vite --port ${WEB_PORT} --strictPort --host 127.0.0.1`,
      cwd: '../frontend',
      url: WEB_URL,
      env: { API_URL },
    },
    {
      // Le service worker n'existe que dans la version construite : sans lui, pas de démarrage sans réseau.
      command: `npx vite build && npx vite preview --port ${PREVIEW_PORT} --strictPort --host 127.0.0.1`,
      cwd: '../frontend',
      url: `http://127.0.0.1:${PREVIEW_PORT}`,
      timeout: 120000,
      env: { API_URL },
    },
  ],
});
