import { test, expect } from '@playwright/test';
import { CARDS } from './global-setup.js';

// Parcours principaux, enchaînés sur une même session : compte, collection, deck.
test.describe.configure({ mode: 'serial' });

const EMAIL = 'e2e@test.io';
const PASSWORD = 'Password1';
// Version construite (service worker actif), servie par `vite preview` : voir playwright.config.js.
const BUILT_URL = `http://127.0.0.1:${process.env.E2E_PREVIEW_PORT || '3902'}`;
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

async function signIn(on = page) {
  await on.getByLabel('Email').fill(EMAIL);
  await on.getByLabel('Mot de passe', { exact: true }).fill(PASSWORD);
  await on.locator('button[type=submit]').click();
  await expect(on.getByText('Déconnexion')).toBeVisible();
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

test('retrait rapide : choix de la variante ; « Remplacer » demande confirmation', async () => {
  // Second exemplaire dans un autre état : la carte existe alors en deux variantes.
  await page.goto('/add');
  await page.getByLabel('Rechercher une carte').fill('Lightning');
  await page.getByLabel('Rechercher une carte').press('Enter');
  const adjusted = () => page.waitForResponse((r) => r.url().endsWith('/api/collection/adjust'));
  await page.getByRole('combobox', { name: 'État' }).selectOption('PL');
  const added = adjusted();
  await page.getByRole('button', { name: 'Ajouter Normale' }).click();
  expect((await added).status()).toBe(200);

  await page.getByRole('button', { name: 'Retirer Normale' }).click();
  const picker = page.getByRole('dialog', { name: 'Retirer un exemplaire de Lightning Bolt' });
  await expect(picker.getByRole('listitem')).toHaveCount(2);
  const removed = adjusted();
  await picker.getByRole('listitem').filter({ hasText: 'Near Mint' }).getByRole('button').click();
  expect((await removed).request().postDataJSON()).toMatchObject({ delta: -1, condition: 'NM', finish: 'nonfoil' });
  await expect(picker).toHaveCount(0);

  // Même composant sur le détail d'extension : il reste 1 Played, le « + » y ajoute 1 Near Mint.
  await page.goto('/sets/tst');
  const tile = page.locator('.rounded-tile').filter({ hasText: /#1 (Foudre|Lightning Bolt)/ });
  const plus = adjusted();
  await tile.getByRole('button', { name: 'Ajouter Normale' }).click();
  expect((await plus).status()).toBe(200);
  await expect(tile.getByText('×2')).toBeVisible();
  await tile.getByRole('button', { name: 'Retirer Normale' }).click();
  await expect(picker.getByRole('listitem')).toHaveCount(2);
  const played = adjusted();
  await picker.getByRole('listitem').filter({ hasText: 'Played' }).getByRole('button').click();
  expect((await played).request().postDataJSON()).toMatchObject({ delta: -1, condition: 'PL' });
  await expect(picker).toHaveCount(0);
  await expect(tile.getByText('×1')).toBeVisible(); // compteur repris de la réponse du serveur

  // Une seule variante restante : retrait direct, sans liste ; puis retour à l'état de départ (1 Near Mint).
  const last = adjusted();
  await tile.getByRole('button', { name: 'Retirer Normale' }).click();
  expect((await last).request().postDataJSON()).toMatchObject({ delta: -1, condition: 'NM' });
  await expect(picker).toHaveCount(0);
  await expect(tile.getByText(/×\d/)).toHaveCount(0);
  const back = adjusted();
  await tile.getByRole('button', { name: 'Ajouter Normale' }).click();
  expect((await back).status()).toBe(200);
  await expect(tile.getByText('×1')).toBeVisible();

  // Import en mode « Remplacer » : rien ne part avant la confirmation, et « Annuler » n'envoie rien.
  await page.goto('/import');
  let sent = 0;
  page.on('request', (r) => { if (r.url().endsWith('/api/import/csv')) sent += 1; });
  await page.locator('input[type=file]').setInputFiles({
    name: 'lot.csv', mimeType: 'text/csv', buffer: Buffer.from('Count,Name,Edition\n1,Lightning Bolt,tst\n'),
  });
  await page.getByRole('radio', { name: 'Remplacer la collection' }).check();
  await page.getByRole('button', { name: 'Importer', exact: true }).click();
  const confirm = page.getByRole('dialog', { name: 'Remplacer la collection' });
  await expect(confirm).toContainText('1 entrées actuelles (1 cartes)');
  await confirm.getByRole('button', { name: 'Annuler' }).click();
  await expect(confirm).toHaveCount(0);
  expect(sent).toBe(0);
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

test('sécurité : changement de mot de passe, la session en cours continue', async () => {
  await page.goto('/security');
  const change = async (from, to, confirm = to) => {
    await page.getByLabel('Mot de passe actuel').fill(from);
    await page.getByLabel('Nouveau mot de passe', { exact: true }).fill(to);
    await page.getByLabel('Nouveau mot de passe, à nouveau').fill(confirm);
    await page.getByRole('button', { name: 'Changer le mot de passe' }).click();
  };
  await change(PASSWORD, 'Password2', 'Password3');
  await expect(page.getByRole('status')).toHaveText(/ne correspondent pas/);
  await change('Mauvais123', 'Password2');
  await expect(page.getByRole('status')).toHaveText('Mot de passe actuel incorrect');
  await change(PASSWORD, 'Password2');
  await expect(page.getByRole('status')).toHaveText(/Mot de passe modifié/);

  // La session ouverte survit au changement (nouveau cookie) : la page se recharge sans repasser par la connexion.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Sécurité' })).toBeVisible();
  // Retour au mot de passe des autres parcours.
  await change('Password2', PASSWORD);
  await expect(page.getByRole('status')).toHaveText(/Mot de passe modifié/);
});

test('administration : état des jobs et des sauvegardes lisible sans aucun passage enregistré', async () => {
  await page.goto('/accounts');
  await expect(page.getByRole('heading', { name: 'Administration' })).toBeVisible();
  const row = (label) => page.getByText(label, { exact: true }).locator('..');
  // Base de test vierge de tout passage : chaque job, et le test de restauration, disent « jamais lancé ».
  for (const label of ['Sync bulk-data', 'Sync noms FR', 'MAJ des prix', 'Cache commandants', 'Dernier test de restauration']) {
    await expect(row(label)).toContainText('jamais lancé');
  }
  await expect(row('Dernier sync bulk')).toContainText('—');
  await expect(row('Dernière sauvegarde')).toContainText(/dossier non monté|fichier\(s\)/);
});

test('hors ligne : démarrage sans réseau sur la copie de l\'appareil', async ({ browser }) => {
  // Même compte et même base que les parcours précédents : 1 Lightning Bolt possédé, 2 lignes de wishlist.
  const context = await browser.newContext({ baseURL: BUILT_URL });
  const app = await context.newPage();
  try {
    await app.goto('/login');
    await signIn(app);
    await app.goto('/offline');
    await expect(app.getByText('1 ligne(s) de collection, 2 en wishlist')).toBeVisible();
    await app.evaluate(() => navigator.serviceWorker.ready);

    await context.setOffline(true);
    await app.goto('/collection');
    await expect(app.getByText(/Serveur injoignable/)).toBeVisible();
    await app.getByLabel('Rechercher dans la copie').fill('foudre');
    const bolt = app.getByRole('region', { name: 'Résultats' }).getByRole('listitem').filter({ hasText: 'Lightning Bolt' }).first();
    await expect(bolt).toContainText('1 exemplaire(s)');
    await expect(bolt).toContainText('TST 1Normale · EN · Near Mint');
    await expect(bolt).toContainText('En wishlist : 1 voulu(s)');
    await expect(bolt).toContainText('cible atteinte');
    await app.getByLabel('Rechercher dans la copie').fill('vents');
    await expect(app.getByText('Non possédée')).toBeVisible();

    // Réseau revenu : l'application rouvre la session d'elle-même (« Réessayer » fait la même chose à la main).
    await context.setOffline(false);
    // Le bouton, pas le texte : l'écran hors ligne contient lui aussi le mot « déconnexion ».
    await app.getByRole('button', { name: 'Se déconnecter' }).click();
    await expect(app).toHaveURL(/\/login$/);
    expect(await app.evaluate(() => caches.has('mtg-offline'))).toBe(false);

    // Déconnecté, sans réseau : plus de copie, donc l'écran de connexion et non la collection.
    await context.setOffline(true);
    await app.goto('/collection');
    await expect(app.getByLabel('Email')).toBeVisible();
  } finally {
    await context.close();
  }
});
