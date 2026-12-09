import { api } from './api/client.js';

// Copie locale de la collection et de la wishlist (plan #62) : la réponse de
// GET /api/collection/offline, rangée telle quelle dans le Cache API de l'appareil.
// Elle reste lisible sans réseau ni mot de passe jusqu'à la déconnexion (`clearCopy`).
const CACHE = 'mtg-offline';
const KEY = '/offline-copy';
const DAY = 24 * 60 * 60 * 1000;

// Hors contexte sécurisé (http sur le réseau local), ni Cache API ni service worker : pas de copie.
export const canStore = () => Boolean(globalThis.caches);

export async function readCopy() {
  if (!canStore()) return null;
  try {
    const hit = await (await caches.open(CACHE)).match(KEY);
    return hit ? await hit.json() : null;
  } catch {
    return null;
  }
}

export async function refreshCopy() {
  const copy = await api('/collection/offline');
  if (canStore()) await (await caches.open(CACHE)).put(KEY, new Response(JSON.stringify(copy)));
  return copy;
}

export const clearCopy = () => (canStore() ? caches.delete(CACHE).catch(() => false) : Promise.resolve(false));

export const isStale = (copy, userId, now = Date.now()) => !copy || copy.user !== userId || now - Date.parse(copy.at) > DAY;

let syncing = null;
/** Copie du compte, téléchargée si elle manque, vient d'un autre compte ou a plus de 24 h. */
export function syncCopy(userId) {
  if (!canStore()) return Promise.resolve(null);
  syncing ||= readCopy()
    .then((copy) => (isStale(copy, userId) ? refreshCopy() : copy))
    .finally(() => { syncing = null; });
  return syncing;
}

// Minuscules sans accents : « eclair » trouve « Éclair ».
export const fold = (s) => (s || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

// Noms repliés d'une copie, calculés une fois : la recherche tourne à chaque frappe sur des dizaines de milliers de lignes.
const names = new WeakMap();
function foldedNames(copy) {
  if (!names.has(copy)) {
    const rows = (list) => list.map(([name, nameFr]) => [fold(name), fold(nameFr)]);
    names.set(copy, { collection: rows(copy.collection), wishlist: rows(copy.wishlist) });
  }
  return names.get(copy);
}

/**
 * Cartes de la copie dont le nom français ou anglais contient `query` : versions possédées
 * et lignes de wishlist, regroupées par nom. Les noms qui commencent par la recherche d'abord,
 * puis l'ordre de la copie (alphabétique, cartes seulement en wishlist à la fin).
 */
export function searchCopy(copy, query, limit = 50) {
  const q = fold(query).trim();
  if (q.length < 2) return [];
  const { collection, wishlist } = foldedNames(copy);
  const cards = new Map();
  const hit = ([name, nameFr], [en, fr]) => {
    if (!en.includes(q) && !fr.includes(q)) return null;
    if (!cards.has(name)) cards.set(name, { name, nameFr, owned: 0, versions: [], wanted: [], first: en.startsWith(q) || fr.startsWith(q) });
    return cards.get(name);
  };
  copy.collection.forEach((row, i) => {
    const card = hit(row, collection[i]);
    if (!card) return;
    const [, , set, number, finish, language, condition, quantity, location] = row;
    card.owned += quantity;
    card.versions.push({ set, number, finish, language, condition, quantity, location });
  });
  copy.wishlist.forEach((row, i) => {
    const [, , set, number, quantity, target, eur] = row;
    hit(row, wishlist[i])?.wanted.push({ set, number, quantity, target, eur });
  });
  // La copie arrive triée par nom : pas de tri ici (une recherche large ramène des milliers de cartes).
  const all = [...cards.values()];
  return [...all.filter((c) => c.first), ...all.filter((c) => !c.first)]
    .slice(0, limit)
    .map(({ first: _first, ...card }) => card);
}
