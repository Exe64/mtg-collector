import { createRequire } from 'node:module';
import { test, expect } from '@playwright/test';
import { CARDS } from './global-setup.js';

// Accès direct à la base de test, pour poser ce que seul le job de prix écrit (historique, relevés, alerte déclenchée).
const { Client } = createRequire(new URL('../backend/package.json', import.meta.url))('pg');
async function sql(text, params = []) {
  const db = new Client({ connectionString: process.env.E2E_DATABASE_URL });
  await db.connect();
  try {
    return (await db.query(text, params)).rows;
  } finally {
    await db.end();
  }
}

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

test('main de départ : 7 cartes du principal, terrains comptés, pioche, mulligan et nouvelle main', async () => {
  // Deck porté à 10 cartes au principal (2 Lightning Bolt, 1 Steam Vents, 7 Mountain).
  const saved = page.waitForResponse((r) => /\/api\/decks\/\d+\/cards$/.test(r.url()) && r.request().method() === 'POST');
  const plus = page.getByRole('button', { name: 'Ajouter un terrain Mountain' });
  for (let i = 0; i < 5; i += 1) await plus.click();
  await saved;
  await expect(page.getByLabel('Nombre de Mountain')).toHaveValue('7');

  await page.getByRole('button', { name: 'Main de départ' }).click();
  const dialog = page.getByRole('dialog', { name: 'Main de départ' });
  const status = dialog.getByRole('status');
  const landsInHand = () => dialog.getByRole('listitem').filter({ hasText: /Mountain|Steam Vents/ }).count();
  await expect(dialog.getByRole('listitem')).toHaveCount(7);
  await expect(status).toHaveText(`7 cartes en main, dont ${await landsInHand()} terrains · 3 en bibliothèque (zone Principal)`);
  await dialog.getByRole('button', { name: 'Piocher' }).click();
  await expect(status).toHaveText(`8 cartes en main, dont ${await landsInHand()} terrains · 2 en bibliothèque (zone Principal)`);

  // Mulligan (format libre, aucun gratuit) : 7 cartes repiochées, une à remettre dessous avant de piocher.
  await dialog.getByRole('button', { name: 'Mulligan' }).click();
  await expect(dialog.getByRole('listitem')).toHaveCount(7);
  await expect(status).toContainText('Mulligan 1 : choisis encore 1 carte à remettre sous la bibliothèque.');
  await expect(dialog.getByRole('button', { name: 'Piocher' })).toBeDisabled();
  await dialog.getByRole('button', { name: /^Remettre .+ sous la bibliothèque$/ }).first().click();
  await expect(dialog.getByRole('listitem')).toHaveCount(6);
  await expect(status).toContainText('4 en bibliothèque (zone Principal)');
  await expect(status).toContainText('Mulligan 1 : main de 6 cartes.');
  await expect(dialog.getByRole('button', { name: /^Remettre / })).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: 'Piocher' })).toBeEnabled();

  await dialog.getByRole('button', { name: 'Nouvelle main' }).click();
  await expect(dialog.getByRole('listitem')).toHaveCount(7);
  await expect(status).not.toContainText('Mulligan');
  await dialog.getByRole('button', { name: 'Fermer' }).click();
  await expect(dialog).toHaveCount(0);
});

test('statistiques du deck : coût moyen, terrains face au repère, symboles face aux sources', async () => {
  // 2 Lightning Bolt ({R}), 1 Steam Vents (bleu-rouge), 7 Mountain ; format libre : repère de 24 terrains.
  const stats = page.getByRole('region', { name: 'Statistiques' });
  await expect(stats.getByText('(hors terrains, coût moyen 1.00)')).toBeVisible();
  await expect(stats.getByText('8 terrains pour un repère de 24 dans ce format.')).toBeVisible();
  const mana = stats.getByRole('list', { name: 'Symboles et sources par couleur' }).getByRole('listitem');
  await expect(mana).toHaveText([/Bleu.*0 symbole \(0 %\).*1 source \(11 %\)/, /Rouge.*2 symboles \(100 %\).*8 sources \(89 %\)/]);
  await expect(page.getByRole('region', { name: 'Bracket' })).toHaveCount(0); // Commander seulement
});

test('versions et duplication : essayer une variante, comparer, revenir en arrière', async () => {
  const deckUrl = page.url();
  const dialog = page.getByRole('dialog', { name: 'Versions du deck' });
  const mountains = page.getByLabel('Nombre de Mountain');

  await page.getByRole('button', { name: 'Versions' }).click();
  await expect(dialog.getByText('Aucune version enregistrée.')).toBeVisible();
  await dialog.getByLabel('Libellé de la version').fill('Avant essai');
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(dialog.getByText('Avant essai')).toBeVisible();
  await expect(dialog.getByText(/· 10 carte\(s\)$/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Fermer' }).click();

  // La variante : un terrain de plus. La version le montre ajouté depuis, au prix du jour.
  const saved = page.waitForResponse((r) => /\/api\/decks\/\d+\/cards$/.test(r.url()) && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Ajouter un terrain Mountain' }).click();
  await saved;
  await expect(mountains).toHaveValue('8');
  await page.getByRole('button', { name: 'Versions' }).click();
  await dialog.getByRole('button', { name: 'Comparer' }).click();
  const diff = dialog.getByRole('status');
  await expect(diff).toContainText('Ajoutées depuis (1)1 Mountain0.10 €');
  await expect(diff).toContainText('Retirées depuis (0)Aucune.');
  await expect(diff).toContainText('Écart de coût depuis cette version : +0.10 €');

  // Restauration : le deck revient à 7 Mountain, et l'état remplacé reste disponible comme version.
  await dialog.getByRole('button', { name: 'Restaurer' }).click();
  await page.getByRole('dialog', { name: 'Restaurer « Avant essai » ?' }).getByRole('button', { name: 'Restaurer' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(mountains).toHaveValue('7');
  await page.getByRole('button', { name: 'Versions' }).click();
  await expect(dialog.getByText('Avant restauration de « Avant essai »')).toBeVisible();
  await expect(dialog.getByText(/· 11 carte\(s\)$/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Fermer' }).click();

  // Duplication : une copie indépendante, que l'on peut passer en Commander puis supprimer sans toucher à l'original.
  await page.getByRole('button', { name: 'Modifier', exact: true }).click();
  await page.getByRole('dialog', { name: 'Modifier le deck' }).getByRole('button', { name: 'Dupliquer' }).click();
  await expect(page.getByRole('heading', { name: 'Deck E2E (copie)' })).toBeVisible();
  expect(page.url()).not.toBe(deckUrl);
  await expect(mountains).toHaveValue('7');
  await page.getByRole('button', { name: 'Modifier', exact: true }).click();
  const edit = page.getByRole('dialog', { name: 'Modifier le deck' });
  await edit.getByLabel('Format').selectOption('commander');
  await edit.getByRole('button', { name: 'Enregistrer' }).click();
  const stats = page.getByRole('region', { name: 'Statistiques' });
  await expect(stats.getByText('8 terrains pour un repère de 36 dans ce format.')).toBeVisible();
  // Bracket : Commander Spellbook est appelé pour de vrai ; s'il ne répond pas, l'estimation partielle donne le même minimum.
  const bracket = page.getByRole('region', { name: 'Bracket' });
  await expect(bracket.getByRole('heading', { name: /bracket 2 · Battlecruiser/i })).toBeVisible({ timeout: 15000 });
  await expect(bracket.getByText('Game Changers (0)')).toBeVisible();
  await expect(stats.getByText('Game Changers')).toHaveCount(0);
  await page.getByRole('button', { name: 'Modifier', exact: true }).click();
  await edit.getByRole('button', { name: 'Supprimer' }).click();
  await page.getByRole('dialog', { name: 'Supprimer le deck « Deck E2E (copie) » ?' }).getByRole('button', { name: 'Supprimer' }).click();
  await expect(page).toHaveURL(/\/decks$/);
  await expect(page.getByText('Deck E2E').first()).toBeVisible();
  await expect(page.getByText('Deck E2E (copie)')).toHaveCount(0);

  await page.goto(deckUrl);
  await expect(page.getByRole('heading', { name: 'Deck E2E' })).toBeVisible();
  await expect(mountains).toHaveValue('7');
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

test('Vérif deck : coût des manquantes, liste à copier, wishlist sans enregistrer de deck', async () => {
  // Une carte de plus en base, au prix relevé un jour connu ; retirée à la fin : les parcours suivants comptent 2 lignes de wishlist.
  await sql(
    `INSERT INTO cards (scryfall_id, oracle_id, name, name_fr, set_code, set_name, collector_number, type_line, mana_cost, cmc,
                        colors, color_identity, rarity, finishes, prices_eur, legalities, updated_at)
     VALUES ($1, $1, 'Counterspell', 'Contresort', 'tst', 'Test Set', '4', 'Instant', '{U}{U}', 2,
             '{U}', '{U}', 'common', '{nonfoil}', 2.00, '{"modern":"legal"}', '2026-11-15T12:00:00Z')`,
    ['44444444-4444-4444-4444-000000000004'],
  );
  await page.goto('/deck');
  await page.getByLabel('Liste du deck').fill('2 Foudre\n2 Contresort\n4 Mountain');
  await page.getByRole('button', { name: 'Vérifier', exact: true }).click();

  // 1 Lightning Bolt possédé sur 2 (1.50 €), 2 Counterspell (2 × 2.00 €) ; les terrains de base ne manquent jamais.
  const summary = page.getByText('2 carte(s) manquante(s)').locator('..');
  await expect(summary).toContainText('(3 exemplaire(s)) sur 3 différentes. Pour compléter : 5.50 €');
  await expect(summary).toContainText('impression la moins chère, prix relevés au plus tôt le 15 novembre 2026.');
  await expect(page.getByRole('row', { name: /Counterspell/ })).toContainText('4.00 €2 × 2.00 €');
  await expect(page.getByRole('row', { name: /Lightning Bolt/ })).toContainText('1.50 €');

  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: 'Copier les manquantes' }).click();
  await expect(page.getByRole('button', { name: 'Manquantes copiées' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('2 Counterspell\n1 Lightning Bolt');

  // Lightning Bolt est déjà en wishlist ; Counterspell y entre avec la quantité manquante, sans qu'un deck soit créé.
  await page.getByRole('button', { name: 'Manquantes en wishlist' }).click();
  await expect(page.getByText('1 carte(s) ajoutée(s) à la wishlist ; 1 y étaient déjà ou sont inconnues de la base.')).toBeVisible();
  expect(await sql(
    `SELECT w.quantity, w.note FROM wishlist w JOIN cards c ON c.id = w.card_id WHERE c.name = 'Counterspell'`,
  )).toEqual([{ quantity: 2, note: 'Vérif deck' }]);
  expect(await sql('SELECT COUNT(*)::int AS n FROM decks')).toEqual([{ n: 1 }]);

  await sql(`DELETE FROM wishlist WHERE card_id IN (SELECT id FROM cards WHERE name = 'Counterspell')`);
  await sql(`DELETE FROM cards WHERE name = 'Counterspell'`);
});

test('recherche avancée : possédées et manquantes, wishlist, liens vers la collection et l\'ajout', async () => {
  // Scryfall simulé côté navigateur : Lightning Bolt possédé (×1), Mountain manquante.
  const MOUNTAIN = { ...BOLT, scryfall_id: CARDS.mountain, name: 'Mountain', collector_number: '3', color_identity: ['R'] };
  const asked = [];
  await page.route('**/api/cards/creature-types', (route) => route.fulfill({ json: { types: ['Elf', 'Goblin'] } }));
  await page.route('**/api/cards/advanced*', (route) => {
    const u = new URL(route.request().url());
    asked.push([u.searchParams.get('q'), u.searchParams.get('owned')]);
    const all = [{ ...BOLT, type_line: 'Instant', owned: 1 }, { ...MOUNTAIN, type_line: 'Basic Land — Mountain', owned: 0 }];
    const owned = u.searchParams.get('owned');
    const cards = all.filter((c) => owned === 'all' || (owned === 'owned') === (c.owned > 0));
    return route.fulfill({ json: { cards, total: 400, nextPage: 2, scanned: 1 } });
  });

  await page.goto('/search');
  await page.getByLabel('Type de carte').selectOption('creature');
  await page.getByLabel('Type de créature').fill('Elf');
  await page.getByRole('group', { name: 'Couleurs' }).getByRole('button', { name: 'Rouge' }).click();
  await page.getByLabel('Syntaxe Scryfall').fill('-t:legendary');
  await page.getByRole('button', { name: 'Rechercher', exact: true }).click();
  await expect(page.getByText('t:creature t:Elf c>=r -t:legendary', { exact: true })).toBeVisible();
  expect(asked.at(-1)).toEqual(['t:creature t:Elf c>=r -t:legendary', 'all']);
  await expect(page.getByTestId('search-card')).toHaveCount(2);
  await expect(page.getByLabel('1 exemplaire possédé')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Mes exemplaires' })).toHaveAttribute('href', '/collection?q=Lightning%20Bolt');
  await expect(page.getByText(/cartes parcourues/)).toHaveCount(0); // pas d'indication sur « Toutes »

  await page.getByRole('button', { name: 'Manquantes' }).click();
  await expect(page.getByTestId('search-card')).toHaveCount(1);
  expect(asked.at(-1)[1]).toBe('missing');
  await expect(page.getByText('175 cartes parcourues sur 400 : affine ta recherche pour aller plus vite.')).toBeVisible();

  const wished = page.waitForResponse((r) => r.url().endsWith('/api/wishlist') && r.request().method() === 'POST');
  await page.getByTestId('search-card').getByRole('button', { name: 'Wishlist' }).click();
  expect((await wished).status()).toBe(201);
  await expect(page.getByRole('button', { name: 'Dans la wishlist' })).toBeDisabled();
  expect(await sql(
    `SELECT w.quantity FROM wishlist w JOIN cards c ON c.id = w.card_id WHERE c.name = 'Mountain'`,
  )).toEqual([{ quantity: 1 }]);

  await page.getByTestId('search-card').getByRole('link', { name: 'Ajouter' }).click();
  await expect(page).toHaveURL(/\/add\?q=Mountain$/);
  await expect(page.getByLabel('Rechercher une carte')).toHaveValue('Mountain');

  // Les parcours suivants comptent 2 lignes de wishlist.
  await sql(`DELETE FROM wishlist WHERE card_id IN (SELECT id FROM cards WHERE name = 'Mountain')`);
  await page.unroute('**/api/cards/advanced*');
  await page.unroute('**/api/cards/creature-types');
});

test('alertes : webhook Discord enregistré, puis retiré', async () => {
  await page.goto('/alerts');
  // La page porte deux blocs à message d'état (rapport hebdomadaire, Discord) : on reste dans le second.
  const discord = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Discord' }) });
  const field = discord.getByLabel('Adresse du webhook');
  await field.fill('https://example.com/api/webhooks/1/x');
  await discord.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(discord.getByRole('status')).toHaveText(/Adresse de webhook Discord attendue/);

  await field.fill('https://discord.com/api/webhooks/123456789/abc-DEF_123');
  await discord.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(discord.getByRole('status')).toHaveText('Webhook enregistré.');
  await expect(discord.getByRole('button', { name: 'Envoyer un test' })).toBeVisible();

  await page.reload();
  await discord.getByRole('button', { name: 'Retirer' }).click();
  await expect(discord.getByRole('status')).toHaveText('Webhook retiré.');
  await expect(discord.getByRole('button', { name: 'Envoyer un test' })).toHaveCount(0);
});

test('valeur : impact des mouvements selon la quantité, courbe sur tout l\'historique', async () => {
  // 4 Lightning Bolt passés de 1,00 € à 1,50 € en 7 jours ; valeur relevée à 5 € puis 10 € deux jours
  // de suite la même année, il y a plus d'un an, puis à 20 € il y a 30 jours et 25 € aujourd'hui.
  const [{ id: bolt }] = await sql('SELECT id FROM cards WHERE scryfall_id = $1', [CARDS.bolt]);
  const [{ quantity }] = await sql('SELECT quantity FROM collection_entries WHERE card_id = $1', [bolt]);
  await sql('UPDATE collection_entries SET quantity = 4 WHERE card_id = $1', [bolt]);
  await sql(
    'INSERT INTO card_price_history (card_id, snapshot_date, eur) VALUES ($1, CURRENT_DATE - 7, 1.00), ($1, CURRENT_DATE, 1.50)',
    [bolt],
  );
  await sql(
    `INSERT INTO collection_snapshots (user_id, total_value_eur, total_value_usd, card_count, unique_card_count, snapshot_date)
     SELECT u.id, v.eur, 0, 4, 1, v.day
     FROM users u,
          -- loin d'un 1er janvier, pour que les deux premiers relevés tombent dans la même année
          (SELECT CURRENT_DATE - 400 + CASE WHEN extract(doy FROM CURRENT_DATE - 400) <= 2 THEN 3 ELSE 0 END AS old) o,
          LATERAL (VALUES (5.00, o.old - 1), (10.00, o.old), (20.00, CURRENT_DATE - 30), (25.00, CURRENT_DATE)) AS v(eur, day)
     WHERE u.email = $1`,
    [EMAIL],
  );

  await page.goto('/movements');
  await page.getByRole('button', { name: '7 j' }).click();
  const effect = page.getByText(/Effet marché sur 7 jours/).locator('..');
  await expect(effect).toContainText('+2,00 €');
  await expect(effect).toContainText('1 carte dont le prix a bougé');
  const rise = page.getByRole('listitem').filter({ hasText: 'Lightning Bolt' }).first();
  await expect(rise).toContainText('4 exemplaires');
  await expect(rise).toContainText('+2,00 €');
  await expect(rise).toContainText('+0,50 € l\'unité');
  const byUnit = page.waitForRequest(/price-movers.*sort=unit/);
  await page.getByRole('button', { name: 'Prix unitaire' }).click();
  await byUnit;
  await expect(rise).toContainText('4 exemplaires');

  // Courbe : 90 jours par défaut (20 € puis 25 €), « Tout » remonte au premier relevé (5 €).
  await page.goto('/');
  const summary = page.getByText(/Dernière valeur/);
  await expect(summary).toContainText('+5.00 € (+25.0 %)');
  await expect(summary).toContainText('Min 20.00 € · Max 25.00 €');
  await page.getByRole('button', { name: 'Tout', exact: true }).click();
  await expect(summary).toContainText('+20.00 € (+400.0 %)');
  await expect(summary).toContainText('Min 5.00 € · Max 25.00 €');
  // Un point par année : la courbe ne garde que le dernier relevé de chaque année (10 €, puis 25 €),
  // le résumé porte toujours sur toute la période.
  await page.getByRole('button', { name: 'Année', exact: true }).click();
  await expect(summary).toContainText('+20.00 € (+400.0 %)');
  await expect(summary).toContainText('Min 5.00 € · Max 25.00 €');

  // Rapport à la demande : mêmes chiffres, dans les notifications de la page Alertes.
  await page.goto('/alerts');
  const weekly = page.getByRole('switch', { name: 'Recevoir le rapport hebdomadaire' });
  await expect(weekly).toBeChecked();
  await page.getByRole('button', { name: 'Recevoir le rapport maintenant' }).click();
  await expect(page.getByText(/Rapport envoyé/)).toBeVisible();
  const report = page.getByRole('listitem').filter({ hasText: 'Rapport de la semaine' });
  await expect(report).toContainText('collection à 25,00 € (+5,00 €, +25,0 % depuis le');
  await expect(report).toContainText('Effet marché sur 7 jours : +2,00 € (1 carte). Plus forte hausse : Lightning Bolt ×4 (+2,00 €).');
  await weekly.click();
  await expect(page.getByText('Rapport hebdomadaire coupé.')).toBeVisible();
  await page.reload();
  await expect(weekly).toBeEnabled(); // réglage relu du serveur, pas simplement absent
  await expect(weekly).not.toBeChecked();

  await sql('UPDATE collection_entries SET quantity = $2 WHERE card_id = $1', [bolt, quantity]);
});

test('alertes : pastille éteinte dès la lecture, alerte réarmée, seuil modifié sur place', async () => {
  // Ce que laisse le job de prix quand une alerte se déclenche : alerte désactivée, notification non lue.
  await sql(
    `INSERT INTO price_alerts (user_id, card_id, direction, threshold_eur, active, triggered_at)
     SELECT u.id, c.id, 'below', 2.00, FALSE, NOW() FROM users u, cards c WHERE u.email = $1 AND c.scryfall_id = $2`,
    [EMAIL, CARDS.bolt],
  );
  await sql(
    `INSERT INTO notifications (user_id, card_id, type, message)
     SELECT u.id, c.id, 'price_alert', 'Lightning Bolt est descendue à 1.50 € (seuil 2.00 €)'
     FROM users u, cards c WHERE u.email = $1 AND c.scryfall_id = $2`,
    [EMAIL, CARDS.bolt],
  );

  await page.goto('/');
  const tools = page.getByRole('button', { name: /^Outils/ });
  await expect(tools).toHaveText(/Outils\s*1/);
  await tools.click();
  await page.getByRole('link', { name: 'Alertes' }).click();
  await expect(page.getByText('Lightning Bolt est descendue à 1.50 €')).toBeVisible();
  await expect(tools).toHaveText('Outils');
  // Sans recharger la page : la pastille reste éteinte en changeant d'écran.
  await page.getByRole('link', { name: 'Mouvements' }).click();
  await expect(page.getByRole('heading', { name: 'Mouvements de prix' })).toBeVisible();
  await expect(tools).toHaveText('Outils');

  // Arrivée directe sur la page Alertes avec une notification non lue : la pastille ne s'allume pas,
  // même si le compteur du serveur arrive après l'ouverture de la page.
  await sql(
    "INSERT INTO notifications (user_id, type, message) SELECT id, 'price_alert', 'Seconde notification' FROM users WHERE email = $1",
    [EMAIL],
  );
  await page.goto('/alerts');
  await expect(page.getByText('Seconde notification')).toBeVisible();
  await expect(tools).toHaveText('Outils');
  await page.getByRole('link', { name: 'Mouvements' }).click();
  await expect(page.getByRole('heading', { name: 'Mouvements de prix' })).toBeVisible();
  await expect(tools).toHaveText('Outils');

  await page.goto('/alerts');
  const row = page.getByRole('listitem').filter({ hasText: 'Prix sous' });
  await expect(row).toContainText('déclenchée le');
  await row.getByRole('button', { name: 'Réarmer' }).click();
  await expect(row).toContainText('active');
  await expect(row).toContainText('seuil franchi');
  await expect(row.getByRole('button', { name: 'Réarmer' })).toHaveCount(0);

  await row.getByRole('button', { name: 'Modifier le seuil' }).click();
  const field = row.getByLabel('Nouveau seuil de Lightning Bolt, en euros');
  await field.fill('1,00');
  await row.getByRole('button', { name: 'Enregistrer le seuil' }).click();
  await expect(row).toContainText('Prix sous 1,00 €');
  await expect(row).toContainText('doit baisser encore de 0,50 €');
  await page.reload();
  await expect(row).toContainText('Prix sous 1,00 €');
  await expect(row).toContainText('active');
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
  // Job lines only: the action buttons carry the same labels.
  const row = (label) => page.getByText(label, { exact: true }).and(page.locator(':not(button)')).locator('..');
  // Base de test vierge de tout passage : chaque job, et le test de restauration, disent « jamais lancé ».
  for (const label of ['Sync bulk-data', 'Sync noms FR', 'MAJ des prix', 'Cache commandants', 'Rapport hebdomadaire', 'Dernier test de restauration']) {
    await expect(row(label)).toContainText('jamais lancé');
  }
  await expect(row('Dernier sync bulk')).toContainText('—');
  await expect(row('Dernière sauvegarde')).toContainText(/dossier non monté|fichier\(s\)/);
  // État de la base et de Redis lisible sans la couleur de la pastille (#67).
  await expect(row('Base de données')).toContainText('en ligne');
  await expect(row('Redis')).toContainText('en ligne');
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
