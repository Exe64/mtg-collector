// Recherche avancée (#68) : formulaire → requête Scryfall.

export const EMPTY_CRITERIA = {
  name: '', type: '', subtype: '', keywords: '', text: '',
  colors: [], colorField: 'c', colorOp: '>=',
  mv: '', mvOp: '=', rarity: '', set: '', format: '', raw: '',
};

const quote = (v) => (/[\s"]/.test(v) ? `"${v.replace(/"/g, '')}"` : v);

/** Critères du formulaire → requête Scryfall (chaîne vide si aucun critère). */
export function buildScryfallQuery(c) {
  const parts = [];
  const add = (prefix, v) => { const t = String(v || '').trim(); if (t) parts.push(`${prefix}${quote(t)}`); };
  if (c.name.trim()) parts.push(c.name.trim());
  add('t:', c.type);
  add('t:', c.subtype);
  for (const kw of c.keywords.split(',')) add('kw:', kw);
  add('o:', c.text);
  if (c.colors.includes('C')) parts.push(`${c.colorField}:c`);
  else if (c.colors.length) parts.push(`${c.colorField}${c.colorOp}${c.colors.join('').toLowerCase()}`);
  if (String(c.mv).trim() !== '') parts.push(`mv${c.mvOp}${Number(c.mv)}`);
  add('r:', c.rarity);
  add('s:', c.set);
  add('f:', c.format);
  if (c.raw.trim()) parts.push(c.raw.trim());
  return parts.join(' ');
}
