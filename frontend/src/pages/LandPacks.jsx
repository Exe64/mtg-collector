import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft, Pencil, Plus, Search, Trash2, X,
} from 'lucide-react';
import { api } from '../api/client';
import Modal from '../components/ui/Modal';
import { useConfirm } from '../components/ui/useConfirm';
import { ColorPips } from '../components/commanders/parts';

const field = 'w-full rounded-lg bg-slate-800 border border-edge px-3 py-2 text-sm';
const COLOR_LABEL = { W: 'Blanc', U: 'Bleu', B: 'Noir', R: 'Rouge', G: 'Vert' };
// Land cycles by group (keys = backend `LAND_CYCLES`), and presets.
const CYCLE_GROUPS = [
  ['Premium', [['dual', 'Duals originaux'], ['fetchland', 'Fetchlands'], ['shockland', 'Shocklands'], ['triome', 'Triomes'], ['fastland', 'Fastlands'], ['canopyland', 'Canopy / Horizon'], ['pathway', 'Pathways'], ['bondland', 'Bondlands']]],
  ['Milieu de gamme', [['checkland', 'Checklands'], ['painland', 'Painlands'], ['filterland', 'Filterlands'], ['slowland', 'Slowlands'], ['battleland', 'Battlelands'], ['surveilland', 'Surveil lands'], ['snarl', 'Snarls']]],
  ['Budget', [['gainland', 'Gainlands'], ['scryland', 'Scrylands (Temples)'], ['bounceland', 'Bouncelands'], ['triland', 'Tri-lands'], ['bikeland', 'Cyclelands']]],
  ['Utilitaires', [['utility', 'Multicolores (Command Tower…)'], ['colorless', 'Incolores (Reliquary Tower…)']]],
];
const keysOf = (...groups) => CYCLE_GROUPS.filter(([g]) => groups.includes(g)).flatMap(([, l]) => l.map(([k]) => k));
const PRESETS = [
  ['Optimisé', [...keysOf('Premium'), 'utility']],
  ['Budget', [...keysOf('Milieu de gamme', 'Budget'), 'utility']],
];

const BASES = [['suggest', 'Suggestion'], ['deck', 'Un deck'], ['paste', 'Liste'], ['search', 'Recherche']];

/** "1 Watery Grave (RNA) 259 *F*" → { name, quantity } ; comments and blank lines ignored. */
function parseList(text) {
  return text.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('//')).map((l) => {
    const m = l.match(/^(\d+)\s*x?\s+(.+)$/i);
    const name = (m ? m[2] : l).replace(/\s+\*F\*$/i, '').replace(/\s+\([^)]*\)(\s+\S+)?$/, '').trim();
    return { name, quantity: m ? Number(m[1]) : 1 };
  });
}

/** Appends entries, merging same names (case-insensitive). */
function merge(list, more) {
  const out = list.map((e) => ({ ...e }));
  for (const e of more) {
    const hit = out.find((x) => x.name.toLowerCase() === e.name.toLowerCase());
    if (hit) hit.quantity += e.quantity;
    else out.push({ ...e });
  }
  return out;
}

/** Starting points: auto suggestion, a deck's lands, pasted list, land search. */
function AddFrom({ initialColors, onAdd }) {
  const [base, setBase] = useState(initialColors ? 'suggest' : 'search');
  const [colors, setColors] = useState(initialColors || '');
  const [cycles, setCycles] = useState(new Set(PRESETS[0][1]));
  const [decks, setDecks] = useState(null);
  const [deckId, setDeckId] = useState('');
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [results, setResults] = useState([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  useEffect(() => {
    if (base === 'deck' && !decks) api('/decks').then((r) => setDecks(r.decks)).catch((e) => setMsg(e.message));
  }, [base, decks]);

  useEffect(() => {
    const term = q.trim();
    if (base !== 'search' || term.length < 2) { setResults([]); return undefined; }
    let cancelled = false;
    const t = setTimeout(() => {
      api(`/cards/search?q=${encodeURIComponent(`${term} t:land -t:basic`)}`)
        .then((r) => { if (!cancelled) setResults(r.cards.slice(0, 8)); })
        .catch(() => { if (!cancelled) setResults([]); });
    }, 300);
    return () => { cancelled = true; clearTimeout(t); };
  }, [q, base]);

  async function run(fn) {
    setBusy(true);
    setMsg(null);
    try {
      const added = await fn();
      setMsg(added.length ? `${added.length} terrain(s) ajouté(s) au pack.` : 'Rien à ajouter.');
      onAdd(added);
    } catch (e) {
      setMsg(e.message);
    } finally {
      setBusy(false);
    }
  }

  const suggest = () => run(async () => (await api(`/land-packs/suggest?colors=${colors}&cycles=${[...cycles].join(',')}`)).cards);
  const flip = (k) => setCycles((cur) => { const n = new Set(cur); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const fromDeck = () => run(async () => {
    const d = await api(`/decks/${deckId}`);
    return d.cards.filter((c) => /\bLand\b/.test(String(c.type_line).split(' // ')[0]) && !c.basic && ['main', 'commander'].includes(c.zone))
      .map((c) => ({ name: c.name, quantity: c.qty }));
  });
  const toggle = (c) => setColors((cur) => 'WUBRG'.split('').filter((x) => (x === c ? !cur.includes(c) : cur.includes(x))).join(''));
  const btn = 'btn-outline disabled:opacity-50';

  return (
    <div className="rounded-lg border border-white/[0.06] p-3 space-y-2">
      <div className="seg" role="group" aria-label="Ajouter depuis">
        {BASES.map(([v, label]) => (
          <button key={v} type="button" aria-pressed={base === v} onClick={() => { setBase(v); setMsg(null); }} className={`seg-btn ${base === v ? 'seg-btn-on' : ''}`}>{label}</button>
        ))}
      </div>
      {base === 'suggest' && (
        <>
          <div className="flex flex-wrap gap-2">
            {'WUBRG'.split('').map((c) => (
              <label key={c} className="flex items-center gap-1.5 text-sm text-slate-300">
                <input type="checkbox" checked={colors.includes(c)} onChange={() => toggle(c)} />
                <i className={`ms ms-${c.toLowerCase()} ms-cost`} aria-hidden="true" /> {COLOR_LABEL[c]}
              </label>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            Préréglages :
            {PRESETS.map(([label, keys]) => (
              <button key={label} type="button" onClick={() => setCycles(new Set(keys))} className="rounded-md border border-white/10 px-2 py-1 text-slate-200 hover:border-gold-500/50">{label}</button>
            ))}
            <button type="button" onClick={() => setCycles(new Set())} className="px-1 hover:text-slate-200">Aucun</button>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {CYCLE_GROUPS.map(([group, list]) => (
              <fieldset key={group}>
                <legend className="text-[10px] uppercase tracking-[0.12em] text-slate-400 mb-1">{group}</legend>
                {list.map(([k, label]) => (
                  <label key={k} className="flex items-center gap-1.5 text-sm text-slate-300">
                    <input type="checkbox" checked={cycles.has(k)} onChange={() => flip(k)} /> {label}
                  </label>
                ))}
              </fieldset>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={suggest} disabled={busy || !cycles.size} className={btn}>Proposer</button>
            {colors.length < 2 && <span className="text-xs text-slate-500">Moins de 2 couleurs : seuls les utilitaires incolores sont proposés.</span>}
          </div>
        </>
      )}
      {base === 'deck' && (
        <div className="flex gap-2">
          <select aria-label="Deck" value={deckId} onChange={(e) => setDeckId(e.target.value)} className={field}>
            <option value="">{decks ? 'Choisis un deck' : 'Chargement…'}</option>
            {decks?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <button type="button" onClick={fromDeck} disabled={busy || !deckId} className={`${btn} shrink-0`}>Reprendre ses terrains</button>
        </div>
      )}
      {base === 'paste' && (
        <>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} aria-label="Liste de terrains" placeholder={'1 Watery Grave\n1 Blood Crypt\n…'} className={`${field} font-mono`} />
          <button type="button" onClick={() => run(async () => { const l = parseList(text); setText(''); return l; })} disabled={!text.trim()} className={btn}>Ajouter la liste</button>
        </>
      )}
      {base === 'search' && (
        <div className="relative">
          <label className="relative block">
            <span className="sr-only">Chercher un terrain</span>
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher un terrain…" className={`${field} pl-9`} />
          </label>
          {results.length > 0 && (
            <ul className="absolute z-20 inset-x-0 mt-1 rounded-lg border border-white/10 bg-slate-800 shadow-2xl shadow-black/50 overflow-hidden">
              {results.map((c) => (
                <li key={c.scryfall_id}>
                  <button type="button" onClick={() => { onAdd([{ name: c.name, quantity: 1 }]); setQ(''); }} className="w-full flex items-center gap-2 px-3 py-2 text-left text-sm hover:bg-white/5">
                    {c.image_small && <img src={c.image_small} alt="" className="w-7 rounded-sm" />}
                    <span className="truncate">{c.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {msg && <p role="status" className="text-xs text-slate-300">{msg}</p>}
    </div>
  );
}

/** Create (pack null) or edit a pack. */
function PackEditor({ pack, initialColors, onClose, onSaved }) {
  const [id, setId] = useState(pack?.id || null);
  const [name, setName] = useState(pack?.name || '');
  const [cards, setCards] = useState(pack?.cards || []);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const [error, setError] = useState(null);

  const setQty = (i, v) => setCards((l) => l.map((e, j) => (j === i ? { ...e, quantity: Math.max(1, Math.min(99, Number(v) || 1)) } : e)));
  const remove = (i) => setCards((l) => l.filter((_, j) => j !== i));
  const total = cards.reduce((n, e) => n + e.quantity, 0);

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const r = await api(id ? `/land-packs/${id}` : '/land-packs', { method: id ? 'PUT' : 'POST', body: { name: name.trim(), cards } });
      if (!r.unknown.length && !r.skipped.length) { onSaved(); return; }
      // Saved, but something was set aside: show it and keep editing the saved pack.
      setId(r.pack.id);
      setCards(r.pack.cards);
      setNotice([
        r.unknown.length && `Non reconnus : ${r.unknown.join(', ')}.`,
        r.skipped.length && `Écartés (terrains de base, ajoutés automatiquement, ou non-terrains) : ${r.skipped.join(', ')}.`,
      ].filter(Boolean).join(' '));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal onClose={onClose} label={id ? 'Modifier le pack' : 'Nouveau pack'} className="rounded-2xl w-[calc(100%-2rem)] max-w-2xl max-h-[90vh] overflow-auto p-0">
      <form onSubmit={save} className="p-4 space-y-3">
        <h2 className="font-display text-2xl font-semibold text-slate-50">{id ? 'Modifier le pack' : 'Nouveau pack'}</h2>
        <label className="block text-xs text-slate-400">
          Nom
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required placeholder="Grixis budget" className={`${field} mt-1`} />
        </label>
        <AddFrom initialColors={pack ? '' : initialColors} onAdd={(more) => setCards((l) => merge(l, more))} />
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>{cards.length} terrain(s), {total} exemplaire(s). Les terrains de base sont ajoutés au deck automatiquement.</span>
          {cards.length > 0 && <button type="button" onClick={() => setCards([])} className="hover:text-rose-300">Vider</button>}
        </div>
        {cards.length > 0 && (
          <ul className="text-sm divide-y divide-white/5">
            {cards.map((c, i) => (
              <li key={c.name} className="flex items-center gap-2 py-1">
                <input type="number" min={1} max={99} value={c.quantity} onChange={(e) => setQty(i, e.target.value)} aria-label={`Quantité de ${c.name}`} className="w-14 rounded bg-slate-800 border border-edge px-2 py-1 text-sm" />
                <span className="flex-1 truncate">{c.name}</span>
                <button type="button" onClick={() => remove(i)} aria-label={`Retirer ${c.name}`} className="p-1 text-slate-400 hover:text-rose-300"><X size={15} /></button>
              </li>
            ))}
          </ul>
        )}
        {notice && <p role="status" className="text-sm text-gold-200">{notice}</p>}
        {error && <p role="alert" className="text-sm text-rose-400">{error}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={notice ? onSaved : onClose} className="rounded-md px-4 py-2 text-sm text-slate-300 hover:text-slate-50">{notice ? 'Fermer' : 'Annuler'}</button>
          <button type="submit" disabled={busy || !name.trim()} className="rounded-md bg-indigo-600 hover:bg-indigo-500 text-slate-900 disabled:opacity-50 px-4 py-2 text-sm">
            {busy ? 'Enregistrement…' : 'Enregistrer'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/** Personal land packs: list, create, edit, delete. `?new=UBR` opens a new pack for these colors. */
export default function LandPacks() {
  const [params, setParams] = useSearchParams();
  const [packs, setPacks] = useState(null);
  const [error, setError] = useState(null);
  const [confirm, confirmDialog] = useConfirm();
  const [editing, setEditing] = useState(params.has('new') ? { pack: null, colors: params.get('new') } : null);

  const load = () => api('/land-packs').then((r) => setPacks(r.packs)).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const close = () => { setEditing(null); if (params.has('new')) setParams({}, { replace: true }); };
  const saved = () => { close(); load(); };

  async function del(p) {
    if (!await confirm(`Supprimer le pack « ${p.name} » ?`, { action: 'Supprimer', danger: true })) return;
    try {
      await api(`/land-packs/${p.id}`, { method: 'DELETE' });
      load();
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <div>
      {confirmDialog}
      <Link to="/decks" className="flex items-center gap-1.5 text-sm text-slate-400 hover:text-slate-100 mb-4 w-fit">
        <ArrowLeft size={14} /> Decks
      </Link>
      <div className="flex flex-wrap items-center gap-3 mb-1">
        <h1 className="page-title mr-auto">Packs de lands</h1>
        <button type="button" onClick={() => setEditing({ pack: null, colors: '' })} className="btn-outline flex items-center gap-1.5">
          <Plus size={15} /> Nouveau pack
        </button>
      </div>
      <p className="text-sm text-slate-400 mb-5">
        Tes bases de terrains non-basiques, à ajouter en un clic depuis la fiche d'un deck. Les couleurs viennent des terrains ; les basiques complètent à l'ajout.
      </p>
      {error && <p className="text-sm text-rose-400 mb-3">{error}</p>}
      {packs && !packs.length && <p className="text-center py-16 text-slate-400">Aucun pack pour l'instant.</p>}
      <ul className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
        {packs?.map((p) => (
          <li key={p.id} className="rounded-xl border border-white/[0.06] bg-slate-800 p-3">
            <div className="flex items-start gap-2">
              <span className="flex-1 min-w-0">
                <span className="block truncate font-display text-lg font-semibold text-slate-50">{p.name}</span>
                <span className="flex items-center gap-2 text-xs text-slate-400">
                  <ColorPips identity={p.colors.split('')} /> {p.cards.reduce((n, c) => n + c.quantity, 0)} terrain(s)
                </span>
              </span>
              <button type="button" onClick={() => setEditing({ pack: p })} aria-label={`Modifier ${p.name}`} className="p-1.5 text-slate-400 hover:text-gold-200"><Pencil size={15} /></button>
              <button type="button" onClick={() => del(p)} aria-label={`Supprimer ${p.name}`} className="p-1.5 text-slate-400 hover:text-rose-300"><Trash2 size={15} /></button>
            </div>
            <p className="mt-2 text-xs text-slate-400 line-clamp-3">{p.cards.map((c) => c.name).join(' · ')}</p>
          </li>
        ))}
      </ul>
      {editing && <PackEditor pack={editing.pack} initialColors={editing.colors} onClose={close} onSaved={saved} />}
    </div>
  );
}
