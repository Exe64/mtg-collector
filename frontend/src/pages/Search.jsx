import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Star, PlusCircle, Boxes, Check } from 'lucide-react';
import { api } from '../api/client';
import { useCardModal } from '../stores/cardModal';
import { identityTint } from '../constants';
import { FORMATS } from '../components/decks/logic';
import { EMPTY_CRITERIA, buildScryfallQuery } from '../components/search/logic';

// Recherche avancée (#68) : toutes les cartes Scryfall, possédées (badge) ou manquantes.
const TYPES = [
  ['', 'Type'], ['creature', 'Créature'], ['artifact', 'Artefact'], ['enchantment', 'Enchantement'],
  ['instant', 'Éphémère'], ['sorcery', 'Rituel'], ['land', 'Terrain'], ['planeswalker', 'Planeswalker'], ['battle', 'Bataille'],
];
const RARITIES = [['', 'Rareté'], ['common', 'Commune'], ['uncommon', 'Inhabituelle'], ['rare', 'Rare'], ['mythic', 'Mythique']];
const COLORS = [['W', 'Blanc'], ['U', 'Bleu'], ['B', 'Noir'], ['R', 'Rouge'], ['G', 'Vert'], ['C', 'Incolore']];
const OWNED = [['all', 'Toutes'], ['owned', 'Possédées'], ['missing', 'Manquantes']];
const PAGE = 175; // cartes par page Scryfall

const field = 'rounded-md bg-slate-800 border border-edge px-2 py-1.5 text-sm';

export default function Search() {
  const openCard = useCardModal((s) => s.open);
  const [crit, setCrit] = useState(EMPTY_CRITERIA);
  const [owned, setOwned] = useState('all');
  const [query, setQuery] = useState(''); // requête lancée
  const [cards, setCards] = useState([]);
  const [total, setTotal] = useState(0);
  const [nextPage, setNextPage] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [creatureTypes, setCreatureTypes] = useState([]);
  const [wished, setWished] = useState(() => new Set());

  useEffect(() => {
    api('/cards/creature-types').then((d) => setCreatureTypes(d.types || [])).catch(() => {});
  }, []);

  const set = (k) => (e) => setCrit((c) => ({ ...c, [k]: e.target.value }));
  const toggleColor = (col) => setCrit((c) => ({
    ...c, colors: c.colors.includes(col) ? c.colors.filter((x) => x !== col) : [...c.colors, col],
  }));

  async function run(q, filter, page = 1) {
    if (!q) return;
    setLoading(true);
    setError(null);
    try {
      const d = await api(`/cards/advanced?q=${encodeURIComponent(q)}&owned=${filter}&page=${page}`);
      setCards((prev) => (page === 1 ? d.cards : [...prev, ...d.cards]));
      setTotal(d.total);
      setNextPage(d.nextPage);
    } catch (e) {
      setError(e.message);
      if (page === 1) { setCards([]); setNextPage(null); }
    } finally {
      setLoading(false);
    }
  }

  function submit(e) {
    e.preventDefault();
    const q = buildScryfallQuery(crit);
    setQuery(q);
    run(q, owned);
  }

  function changeOwned(v) {
    setOwned(v);
    run(query, v);
  }

  async function wish(c) {
    try {
      await api('/wishlist', { method: 'POST', body: { scryfall_id: c.scryfall_id } });
      setWished((s) => new Set(s).add(c.scryfall_id));
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <div>
      <h1 className="page-title mb-1">Recherche</h1>
      <p className="text-sm text-slate-400 mb-4">
        Toutes les cartes Magic qui répondent à tes critères, celles de ta collection marquées de leur nombre d'exemplaires.
      </p>

      <form onSubmit={submit} className="rounded-xl bg-slate-800/50 border border-white/[0.06] p-4 mb-4 space-y-3">
        <div className="flex flex-wrap gap-2">
          <input value={crit.name} onChange={set('name')} placeholder="Nom" aria-label="Nom" className={`${field} flex-1 min-w-40`} />
          <select value={crit.type} onChange={set('type')} aria-label="Type de carte" className={field}>
            {TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <input value={crit.subtype} onChange={set('subtype')} list="creature-types" placeholder="Type de créature (Elf, Dragon…)"
            aria-label="Type de créature" className={`${field} w-56`} />
          <datalist id="creature-types">{creatureTypes.map((t) => <option key={t} value={t} />)}</datalist>
        </div>
        <div className="flex flex-wrap gap-2">
          <input value={crit.keywords} onChange={set('keywords')} placeholder="Mots-clés, séparés par des virgules (Flying, Trample)"
            aria-label="Mots-clés" className={`${field} flex-1 min-w-56`} />
          <input value={crit.text} onChange={set('text')} placeholder="Texte de règles (draw a card)"
            aria-label="Texte de règles" className={`${field} flex-1 min-w-56`} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select value={crit.colorField} onChange={set('colorField')} aria-label="Couleur ou identité" className={field}>
            <option value="c">Couleurs</option>
            <option value="id">Identité</option>
          </select>
          <select value={crit.colorOp} onChange={set('colorOp')} aria-label="Comparaison des couleurs" className={field}>
            <option value=">=">au moins</option>
            <option value="=">exactement</option>
            <option value="<=">au plus</option>
          </select>
          <div className="seg" role="group" aria-label="Couleurs">
            {COLORS.map(([v, l]) => (
              <button key={v} type="button" onClick={() => toggleColor(v)} aria-pressed={crit.colors.includes(v)}
                className={`seg-btn ${crit.colors.includes(v) ? 'seg-btn-on' : ''}`}>{l}</button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select value={crit.mvOp} onChange={set('mvOp')} aria-label="Comparaison de la valeur de mana" className={field}>
            <option value="=">Coût =</option>
            <option value=">=">Coût ≥</option>
            <option value="<=">Coût ≤</option>
          </select>
          <input type="number" min="0" value={crit.mv} onChange={set('mv')} placeholder="Valeur de mana"
            aria-label="Valeur de mana" className={`${field} w-32`} />
          <select value={crit.rarity} onChange={set('rarity')} aria-label="Rareté" className={field}>
            {RARITIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <input value={crit.set} onChange={set('set')} placeholder="Code extension (ex. MH3)" aria-label="Extension" className={`${field} w-44`} />
          <select value={crit.format} onChange={set('format')} aria-label="Légale en" className={field}>
            <option value="">Légale en…</option>
            {FORMATS.filter(([v]) => v !== 'casual').map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
        <div className="flex flex-wrap gap-2">
          <input value={crit.raw} onChange={set('raw')} placeholder="Syntaxe Scryfall en plus (ex. pow>tou -t:legendary)"
            aria-label="Syntaxe Scryfall" className={`${field} flex-1 min-w-56 font-mono`} />
          <button type="button" onClick={() => setCrit(EMPTY_CRITERIA)} className="text-xs text-slate-400 hover:text-slate-200 px-2">
            Réinitialiser
          </button>
          <button type="submit" disabled={!buildScryfallQuery(crit)}
            className="rounded-md bg-indigo-600 hover:bg-indigo-500 text-slate-900 font-medium px-4 py-2 text-sm disabled:opacity-50">
            Rechercher
          </button>
        </div>
      </form>

      {query && (
        <div className="flex flex-wrap items-center gap-3 mb-3">
          <div className="seg" role="group" aria-label="Possession">
            {OWNED.map(([v, l]) => (
              <button key={v} type="button" onClick={() => changeOwned(v)} aria-pressed={owned === v}
                className={`seg-btn ${owned === v ? 'seg-btn-on' : ''}`}>{l}</button>
            ))}
          </div>
          <span className="text-xs text-slate-400">
            <code className="text-slate-300">{query}</code> · {total} carte{total > 1 ? 's' : ''} sur Scryfall
          </span>
        </div>
      )}

      {error && <div role="alert" className="text-sm text-rose-400 mb-3">{error}</div>}

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-8 gap-3">
        {cards.map((c) => (
          <div key={c.scryfall_id} style={identityTint(c.color_identity)} data-testid="search-card"
            className={`relative rounded-tile overflow-hidden border bg-slate-800 ${c.owned ? 'border-emerald-500/70' : 'border-white/[0.06]'}`}>
            {c.owned > 0 && (
              <span className="absolute top-2 right-2 z-10 bg-emerald-500 text-slate-900 text-xs font-bold rounded-full px-2 py-0.5 shadow-md shadow-black/40"
                aria-label={`${c.owned} exemplaire${c.owned > 1 ? 's' : ''} possédé${c.owned > 1 ? 's' : ''}`}>
                ×{c.owned}
              </span>
            )}
            <button type="button" onClick={() => openCard(c.scryfall_id)} className="block w-full p-1.5 pb-0">
              {c.image ? (
                <img src={c.image} alt={c.name} loading="lazy"
                  className={`w-full rounded-[4.75%/3.5%] ${c.owned ? '' : 'opacity-50 saturate-50'}`} />
              ) : (
                <span className="aspect-[5/7] w-full flex items-center justify-center text-xs text-slate-500 p-2 text-center">{c.name}</span>
              )}
            </button>
            <div className="p-2.5">
              <div className="text-xs truncate" title={c.type_line ? `${c.name} · ${c.type_line}` : c.name}>{c.name}</div>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {c.owned > 0 ? (
                  <Link to={`/collection?q=${encodeURIComponent(c.name)}`}
                    className="inline-flex items-center gap-1 rounded bg-slate-700 hover:bg-slate-600 px-2 py-1 text-xs">
                    <Boxes size={12} aria-hidden="true" /> Mes exemplaires
                  </Link>
                ) : (
                  <>
                    <button type="button" onClick={() => wish(c)} disabled={wished.has(c.scryfall_id)}
                      className="inline-flex items-center gap-1 rounded bg-slate-700 hover:bg-slate-600 px-2 py-1 text-xs disabled:opacity-60">
                      {wished.has(c.scryfall_id) ? <Check size={12} aria-hidden="true" /> : <Star size={12} aria-hidden="true" />}
                      {wished.has(c.scryfall_id) ? 'Dans la wishlist' : 'Wishlist'}
                    </button>
                    <Link to={`/add?q=${encodeURIComponent(c.name)}`}
                      className="inline-flex items-center gap-1 rounded bg-slate-700 hover:bg-slate-600 px-2 py-1 text-xs">
                      <PlusCircle size={12} aria-hidden="true" /> Ajouter
                    </Link>
                  </>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {loading && <div className="text-center text-slate-500 py-6">Recherche…</div>}
      {!loading && query && !error && cards.length === 0 && !nextPage && (
        <div className="text-center text-slate-500 py-8">Aucune carte correspondante.</div>
      )}
      {!loading && nextPage && (
        <div className="text-center py-4 space-y-2">
          {owned !== 'all' && (
            <p className="text-xs text-slate-400">
              {Math.min((nextPage - 1) * PAGE, total)} cartes parcourues sur {total} : affine ta recherche pour aller plus vite.
            </p>
          )}
          <button type="button" onClick={() => run(query, owned, nextPage)}
            className="rounded-md bg-slate-800 hover:bg-slate-700 border border-edge px-4 py-2 text-sm">
            Charger plus
          </button>
        </div>
      )}
    </div>
  );
}
