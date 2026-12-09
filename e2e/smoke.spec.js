import { test, expect } from '@playwright/test';
import { CARDS } from './global-setup.js';

// Parcours principaux, enchaînés sur une même session : compte, collection, deck.
test.describe.configure({ mode: 'serial' });

const EMAIL = 'e2e@test.io';
const PASSWORD = 'Password1';
// Résultat de recherche servi à la place de Scryfall (même forme que `toClientCard`).
const BOLT = {
  scryfall_id: CARDS.bolt, name: 'Lightning Bolt', lang: 'en', colors: ['R'], set: 'tst', set_name: 'Test Set',
  collector_number: '1', rarity: 'common', image: null, image_small: null, color_identity: ['R'],
  finishes: ['nonfoil', 'foil'], prices: { eur: 1.5, eur_foil: null, eur_etched: null, usd: null, usd_foil: null },
};

let page;
// Les listes existent en double (table et cartes mobiles) : on vise la variante affichée.
const shown = (text) => page.getByText(text).filter({ visible: true }).first();

test.beforeAll(async ({ browser }) => {
  const context = await browser.newContext();
  // Hermétique : rien ne sort vers Internet (images Scryfall comprises).
  await context.route((url) => !['127.0.0.1', 'localhost'].includes(url.hostname), (route) => route.abort());
  await context.route('**/api/cards/search*', (route) => route.fulfill({
    json: { cards: [BOLT], total: 1, page: 1, hasMore: false },
  }));
  page = await context.newPage();
});

test.afterAll(() => page.context().close());

async function signIn() {
  await page.getByLabel('Email').fill(EMAIL);
  await page.getByLabel('Mot de passe', { exact: true }).fill(PASSWORD);
  await page.locator('button[type=submit]').click();
  await expect(page.getByText('Déconnexion')).toBeVisible();
}

test('premier compte, déconnexion, connexion', async () => {
  await page.goto('/register');
  await signIn();
  await page.getByText('Déconnexion').click();
  await expect(page).toHaveURL(/\/login$/);
  await signIn();
});

test('ajout à la collection depuis la recherche', async () => {
  await page.goto('/add');
  await page.getByLabel('Rechercher une carte').fill('Lightning');
  await page.getByLabel('Rechercher une carte').press('Enter');
  const saved = page.waitForResponse((r) => r.url().endsWith('/api/collection/adjust'));
  await page.getByRole('button', { name: 'Ajouter Normale' }).click();
  expect((await saved).status()).toBe(200);

  await page.goto('/collection');
  await expect(page.getByText('1 cartes · 1 uniques')).toBeVisible();
  await page.getByRole('button', { name: /Test Set \(TST\)/ }).click(); // groupée par extension
  await expect(shown(/Lightning Bolt|Foudre/)).toBeVisible();
});

test('import de deck : liste collée, noms français compris', async () => {
  await page.goto('/decks');
  await page.getByRole('button', { name: 'Nouveau deck' }).click();
  await page.getByRole('group', { name: 'Source du deck' }).getByRole('button', { name: 'Liste' }).click();
  await page.getByLabel('Nom').fill('Deck E2E');
  await page.getByLabel('Format').selectOption('casual');
  await page.getByLabel('Liste du deck').fill('2 Foudre\n1 Steam Vents');
  await page.getByRole('button', { name: 'Créer le deck' }).click();

  await expect(page).toHaveURL(/\/decks\/\d+$/);
  await expect(page.getByRole('heading', { name: 'Deck E2E' })).toBeVisible();
  await expect(shown(/Lightning Bolt|Foudre/)).toBeVisible();
  await expect(shown(/Steam Vents|Cheminées à vapeur/)).toBeVisible();
  await expect(page.getByText('non reconnu')).toHaveCount(0);
});

test('terrains de base : les clics partent même en quittant la fiche aussitôt', async () => {
  const deckUrl = page.url();
  const saved = page.waitForResponse((r) => /\/api\/decks\/\d+\/cards$/.test(r.url()) && r.request().method() === 'POST');
  const plus = page.getByRole('button', { name: 'Ajouter un terrain Mountain' });
  await plus.click();
  await plus.click();
  await page.getByRole('link', { name: 'Decks', exact: true }).first().click(); // avant la fin des 400 ms
  expect((await saved).status()).toBeLessThan(300);

  await page.goto(deckUrl);
  await expect(page.getByLabel('Nombre de Mountain')).toHaveValue('2');
});

test('main de départ : 7 cartes du principal, pioche et nouvelle main', async () => {
  // Deck porté à 10 cartes au principal (2 Lightning Bolt, 1 Steam Vents, 7 Mountain).
  const saved = page.waitForResponse((r) => /\/api\/decks\/\d+\/cards$/.test(r.url()) && r.request().method() === 'POST');
  const plus = page.getByRole('button', { name: 'Ajouter un terrain Mountain' });
  for (let i = 0; i < 5; i += 1) await plus.click();
  await saved;
  await expect(page.getByLabel('Nombre de Mountain')).toHaveValue('7');

  await page.getByRole('button', { name: 'Main de départ' }).click();
  const dialog = page.getByRole('dialog', { name: 'Main de départ' });
  await expect(dialog.getByRole('listitem')).toHaveCount(7);
  await expect(dialog.getByRole('status')).toHaveText('7 cartes en main · 3 en bibliothèque (zone Principal)');
  await dialog.getByRole('button', { name: 'Piocher' }).click();
  await expect(dialog.getByRole('status')).toHaveText('8 cartes en main · 2 en bibliothèque (zone Principal)');
  await dialog.getByRole('button', { name: 'Nouvelle main' }).click();
  await expect(dialog.getByRole('listitem')).toHaveCount(7);
  await dialog.getByRole('button', { name: 'Fermer' }).click();
  await expect(dialog).toHaveCount(0);
});

test('wishlist : manquantes du deck, quantité, prix cible, liste à copier', async () => {
  // Il manque au deck 1 Lightning Bolt (2 voulus, 1 possédé) et 1 Steam Vents.
  await page.getByRole('button', { name: 'Manquantes en wishlist' }).click();
  await expect(page.getByText('2 carte(s) ajoutée(s) à la wishlist.')).toBeVisible();

  await page.goto('/wishlist');
  await expect(page.getByText(/Coût estimé : 13\.50 € · 2 exemplaire\(s\), 2 carte\(s\)/)).toBeVisible();
  const saved = page.waitForResponse((r) => /\/api\/wishlist\/\d+$/.test(r.url()) && r.request().method() === 'PATCH');
  await page.getByRole('group', { name: 'Quantité voulue de Steam Vents' }).getByRole('button', { name: 'Un exemplaire de plus' }).click();
  expect((await saved).status()).toBe(204);
  await expect(page.getByText(/Coût estimé : 25\.50 € · 3 exemplaire\(s\), 2 carte\(s\)/)).toBeVisible();

  const target = page.getByLabel('Prix cible de Lightning Bolt en euros');
  await target.fill('2');
  await target.press('Enter');
  await expect(page.getByText('Cible atteinte · 1.50 €')).toBeVisible();

  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: 'Copier la liste' }).click();
  await expect(page.getByRole('button', { name: 'Liste copiée' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('1 Lightning Bolt\n2 Steam Vents');

  await page.reload();
  await expect(page.getByLabel('Prix cible de Lightning Bolt en euros')).toHaveValue('2.00');
  await expect(page.getByText(/3 exemplaire\(s\), 2 carte\(s\)/)).toBeVisible();
});

test('alertes : webhook Discord enregistré, puis retiré', async () => {
  await page.goto('/alerts');
  const field = page.getByLabel('Adresse du webhook');
  await field.fill('https://example.com/api/webhooks/1/x');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByRole('status')).toHaveText(/Adresse de webhook Discord attendue/);

  await field.fill('https://discord.com/api/webhooks/123456789/abc-DEF_123');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByRole('status')).toHaveText('Webhook enregistré.');
  await expect(page.getByRole('button', { name: 'Envoyer un test' })).toBeVisible();

  await page.reload();
  await page.getByRole('button', { name: 'Retirer' }).click();
  await expect(page.getByRole('status')).toHaveText('Webhook retiré.');
  await expect(page.getByRole('button', { name: 'Envoyer un test' })).toHaveCount(0);
});
