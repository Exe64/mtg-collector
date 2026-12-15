import PQueue from 'p-queue';

const BASE = 'https://api.scryfall.com';
const USER_AGENT = process.env.SCRYFALL_USER_AGENT || 'MagicCollectionManager/1.0';

// Scryfall : 10 req/s max, ~50-100ms entre requêtes (§8.2).
// On reste prudemment sous la limite : 8 requêtes / seconde, concurrence 4.
const queue = new PQueue({ interval: 1000, intervalCap: 8, concurrency: 4 });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const HEADERS = { 'User-Agent': USER_AGENT, Accept: 'application/json' };

const TIMEOUT_MS = 15000;
const fail = (message, status) => Object.assign(new Error(message), { status });

// Un appel Scryfall : délai maximal, puis nouvelles tentatives bornées avec attente
// croissante — 4 sur 429 (en respectant Retry-After), 2 sur erreur serveur ou panne
// réseau (délai dépassé compris). Sans cela, une erreur passagère faisait perdre tout
// un passage du job de prix (#63).
async function call(path, init = {}, attempt = 0) {
  const backoff = Math.min(2 ** attempt * 250, 4000);
  const retry = async (max, wait, err) => {
    if (attempt >= max) throw err;
    await sleep(wait);
    return call(path, init, attempt + 1);
  };
  let res;
  let body;
  try {
    res = await fetch(`${BASE}${path}`, {
      ...init,
      headers: { ...HEADERS, ...init.headers },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    // Corps lu ici : le délai court jusqu'à la fin de la réponse, et une coupure en
    // cours de corps est retentée comme une panne réseau.
    body = await res.text();
  } catch (e) {
    return retry(2, backoff, fail(`Scryfall injoignable : ${e.message}`, 503));
  }
  if (res.status === 429) {
    const retryAfter = Number(res.headers.get('retry-after')) || 0;
    return retry(4, retryAfter * 1000 || backoff, fail('Scryfall 429 (max retries)', 429));
  }
  if (res.status >= 500) return retry(2, backoff, fail(`Scryfall ${res.status}`, res.status));
  return { status: res.status, ok: res.ok, body };
}

async function doFetch(path) {
  const res = await call(path);
  // 404 → pas de résultat (ex. recherche vide) : on remonte null
  if (res.status === 404) return null;
  if (!res.ok) throw fail(`Scryfall ${res.status}: ${res.body.slice(0, 200)}`, res.status);
  return JSON.parse(res.body);
}

const request = (path) => queue.add(() => doFetch(path));

// POST (utilisé par /cards/collection pour la sync prix par lots de 75)
async function doPost(path, body) {
  const res = await call(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) throw fail(`Scryfall ${res.status}: ${res.body.slice(0, 200)}`, res.status);
  return JSON.parse(res.body);
}

/** POST /cards/collection — identifiers: [{ id }] (max 75). → { data[], not_found[] } */
export function getCardsCollection(identifiers) {
  return queue.add(() => doPost('/cards/collection', { identifiers }));
}

// --- Endpoints (§8.1) ------------------------------------------------------

export function searchCards(query, page = 1, { unique = 'cards', order = 'name', dir = 'auto' } = {}) {
  const q = encodeURIComponent(query);
  // include_multilingual : sans lui, Scryfall ne matche que les noms EN (nom FR → 404).
  return request(`/cards/search?q=${q}&unique=${unique}&order=${order}&dir=${dir}&page=${page}&include_multilingual=true`);
}

/** GET /catalog/:name (ex. creature-types) → { data: string[] } */
export function getCatalog(name) {
  return request(`/catalog/${encodeURIComponent(name)}`);
}

export function getCard(scryfallId) {
  return request(`/cards/${encodeURIComponent(scryfallId)}`);
}

/** Carte par nom exact, noms alternatifs compris (Godzilla, Universes Within…) ; null si inconnue. */
export function getCardByName(name) {
  return request(`/cards/named?exact=${encodeURIComponent(name)}`);
}

/** Toutes les impressions (éditions) d'une carte par nom exact, triées par date. */
export function searchPrints(name) {
  const q = encodeURIComponent(`!"${name}"`);
  return request(`/cards/search?q=${q}&unique=prints&order=released&dir=asc`);
}

/** Résolution précise par set + numéro de collecteur (null si 404). */
export function getCardBySetNumber(set, number) {
  return request(`/cards/${encodeURIComponent(set.toLowerCase())}/${encodeURIComponent(number)}`);
}

/** Rulings officiels (source Wizards/Gatherer, agrégés par Scryfall). */
export function getRulings(scryfallId) {
  return request(`/cards/${encodeURIComponent(scryfallId)}/rulings`);
}

export function getSets() {
  return request('/sets');
}

export function getSet(code) {
  return request(`/sets/${encodeURIComponent(code)}`);
}

export function getSetCards(code, page = 1) {
  const q = encodeURIComponent(`set:${code}`);
  return request(`/cards/search?q=${q}&unique=prints&order=set&page=${page}`);
}

/** Métadonnées d'un fichier bulk (default_cards par défaut) → { download_uri, ... } */
export async function getBulkData(type = 'default_cards') {
  const data = await request('/bulk-data');
  return data?.data?.find((b) => b.type === type) || null;
}

export { USER_AGENT };
