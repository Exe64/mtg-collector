import {
  useCallback, useEffect, useMemo, useState,
} from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, Check, Copy, Hand, History, Layers, Pencil, Star, TriangleAlert,
} from 'lucide-react';
import { api } from '../api/client';
import { artCrop } from '../constants';
import { ColorPips, CoverageBar, eur } from '../components/commanders/parts';
import {
  COMMANDER_FORMATS, ZONES, formatLabel, groupByType, missingText, savedDeckText,
} from '../components/decks/logic';
import { h2, panel } from '../components/decks/ui';
import AddCard from '../components/decks/AddCard';
import BasicLands from '../components/decks/BasicLands';
import Bracket from '../components/decks/Bracket';
import EditDeck from '../components/decks/EditDeck';
import EditLine from '../components/decks/EditLine';
import Group from '../components/decks/DeckList';
import LandPack from '../components/decks/LandPack';
import SampleHand from '../components/decks/SampleHand';
import Stats from '../components/decks/Stats';
import Versions from '../components/decks/Versions';

export default function DeckDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [d, setD] = useState(null);
  const [error, setError] = useState(null);
  const [missingOnly, setMissingOnly] = useState(false);
  const [editing, setEditing] = useState(null); // ligne en cours d'édition
  const [editDeck, setEditDeck] = useState(false);
  const [landPack, setLandPack] = useState(false);
  const [hand, setHand] = useState(false);
  const [versions, setVersions] = useState(false);
  const [copied, setCopied] = useState(null); // 'list' | 'missing' : ce qui vient d'être copié
  const [msg, setMsg] = useState(null);
  const unknown = location.state?.unknown || [];

  const load = useCallback(() => api(`/decks/${id}`).then(setD).catch((e) => setError(e.message)), [id]);
  useEffect(() => { load(); }, [load]);

  const zones = useMemo(() => {
    const shown = (d?.cards || []).filter((c) => !missingOnly || c.missing > 0);
    return ZONES.map(([zone, label]) => [zone, label, shown.filter((c) => c.zone === zone)]);
  }, [d, missingOnly]);

  const back = (
    <button type="button" onClick={() => navigate('/decks')} className="flex items-center gap-1.5 text-sm text-slate-400 hover:text-slate-100 mb-4">
      <ArrowLeft size={14} /> Decks
    </button>
  );
  if (error) return <div>{back}<p className="text-center text-rose-400 py-12">{error}</p></div>;
  if (!d) return <div>{back}<p className="text-center text-slate-500 py-12">Chargement du deck…</p></div>;

  const { deck, cards, summary, issues } = d;
  const commanders = cards.filter((c) => c.zone === 'commander');
  const identity = [...new Set(commanders.flatMap((c) => c.color_identity))];
  const commanderColors = commanders.length ? 'WUBRG'.split('').filter((c) => identity.includes(c)).join('') : null;
  const target = COMMANDER_FORMATS.has(deck.format) ? ' / 100' : '';

  async function copy(what) {
    try {
      await navigator.clipboard.writeText(what === 'missing' ? missingText(cards) : savedDeckText(cards));
      setCopied(what);
      setTimeout(() => setCopied(null), 2000);
    } catch { /* presse-papiers refusé */ }
  }

  async function toWishlist() {
    setMsg(null);
    try {
      const r = await api(`/decks/${id}/missing-to-wishlist`, { method: 'POST' });
      setMsg(r.missing === 0 ? 'Tu possèdes déjà toutes les cartes du deck.'
        : `${r.added} carte(s) ajoutée(s) à la wishlist${r.added < r.missing ? ` (${r.missing - r.added} y étaient déjà)` : ''}.`);
    } catch (err) {
      setMsg(err.message);
    }
  }

  return (
    <div>
      {back}

      <section className="relative overflow-hidden rounded-tile border border-white/[0.06] bg-slate-800 mb-4">
        {deck.cover && (
          <>
            <img src={artCrop(deck.cover)} alt="" className="absolute inset-0 w-full h-full object-cover opacity-50 blur-md scale-110" />
            {/* Whole art, sharp, on the right where there is no text; fades into the blurred backdrop */}
            <img
              src={artCrop(deck.cover)} alt=""
              className="hidden lg:block absolute inset-y-0 right-0 h-full w-auto max-w-[55%] object-cover"
              style={{ maskImage: 'linear-gradient(to right, transparent, black 35%)', WebkitMaskImage: 'linear-gradient(to right, transparent, black 35%)' }}
            />
          </>
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-slate-900/85 via-slate-900/55 to-slate-900/10" />
        <div className="relative p-4 sm:p-6">
          <div className="flex items-start gap-2">
            <h1 className="page-title flex-1 min-w-0 break-words">{deck.name}</h1>
            <button type="button" onClick={() => setVersions(true)} className="glass shrink-0 flex items-center gap-1.5 rounded-md px-3 h-11 sm:h-9 text-sm text-slate-200 hover:text-gold-200">
              <History size={14} /> Versions
            </button>
            <button type="button" onClick={() => setEditDeck(true)} className="glass shrink-0 flex items-center gap-1.5 rounded-md px-3 h-11 sm:h-9 text-sm text-slate-200 hover:text-gold-200">
              <Pencil size={14} /> Modifier
            </button>
          </div>
          <p className="text-sm text-slate-300 mt-1 flex flex-wrap items-center gap-2">
            <span>{formatLabel(deck.format)}</span>
            {commanders.length > 0 && <><span>· {commanders.map((c) => c.name).join(' + ')}</span><ColorPips identity={identity} /></>}
          </p>
          {deck.notes && <p className="mt-2 text-sm text-slate-300 whitespace-pre-line max-w-3xl">{deck.notes}</p>}

          <dl className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2 text-center max-w-2xl">
            <div className="glass rounded-lg p-2">
              <dt className="text-[10px] uppercase tracking-[0.12em] text-slate-400">Cartes</dt>
              <dd className="text-sm font-semibold">{summary.count}{target}</dd>
            </div>
            <div className="glass rounded-lg p-2">
              <dt className="text-[10px] uppercase tracking-[0.12em] text-slate-400">Possédé</dt>
              <dd className="text-sm font-semibold">{summary.pct === null ? '—' : `${summary.pct} %`}</dd>
            </div>
            <div className="glass rounded-lg p-2">
              <dt className="text-[10px] uppercase tracking-[0.12em] text-slate-400">Pour compléter</dt>
              <dd className="text-sm font-semibold text-emerald-400">{eur(summary.missingEur)}</dd>
            </div>
            <div className="glass rounded-lg p-2">
              <dt className="text-[10px] uppercase tracking-[0.12em] text-slate-400">Valeur</dt>
              <dd className="text-sm font-semibold">{eur(summary.valueEur)}</dd>
            </div>
          </dl>
          {summary.pct !== null && <div className="mt-3 max-w-2xl"><CoverageBar pct={summary.pct} /></div>}
          <p className="mt-2 text-xs text-slate-400 max-w-2xl">
            Possession comparée par nom, toutes éditions confondues ; {summary.missingDistinct
              ? `${summary.missingDistinct} carte(s) manquante(s), chiffrées à l'impression la moins chère.`
              : 'il ne manque rien.'} La valeur suit les impressions choisies. Le « peut-être » et la réserve ne comptent pas.
          </p>
        </div>
      </section>

      {unknown.length > 0 && (
        <p role="status" className="mb-4 rounded-lg border border-gold-500/30 bg-gold-500/5 p-3 text-sm text-gold-200">
          Non reconnues à l'import, donc non ajoutées : {unknown.join(', ')}.
        </p>
      )}

      {issues.length > 0 && (
        <section className={`${panel} mb-4`} aria-label="Contrôles de légalité">
          <h2 className={h2}>Légalité ({formatLabel(deck.format)})</h2>
          <ul className="space-y-1.5 text-sm">
            {issues.map((i) => (
              <li key={i.message} className="flex gap-2">
                <TriangleAlert size={15} className={`shrink-0 mt-0.5 ${i.level === 'error' ? 'text-rose-400' : 'text-gold-400'}`} aria-label={i.level === 'error' ? 'Erreur' : 'Avertissement'} />
                <span>
                  <span className={i.level === 'error' ? 'text-rose-300' : 'text-gold-200'}>{i.message}</span>
                  {i.cards.length > 0 && <span className="text-slate-400"> : {i.cards.join(', ')}</span>}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {deck.format === 'commander' && cards.length > 0 && <Bracket deckId={id} cards={cards} />}
      {cards.length > 0 && <Stats cards={cards} format={deck.format} />}

      <section className={`${panel} min-w-0`}>
        <AddCard deckId={id} onAdded={load} identity={COMMANDER_FORMATS.has(deck.format) && commanders.length ? identity.join('') : null} />
        <BasicLands deckId={id} cards={cards} identity={commanderColors} onChanged={load} />
        <div className="flex flex-wrap items-center gap-2 mt-4 mb-3">
          <label className="flex items-center gap-2 text-sm text-slate-300 mr-auto">
            <input type="checkbox" checked={missingOnly} onChange={(e) => setMissingOnly(e.target.checked)} />
            Manquantes seulement
          </label>
          <button type="button" onClick={() => setLandPack(true)} className="btn-outline flex items-center gap-1.5">
            <Layers size={14} /> Pack de lands
          </button>
          <button type="button" onClick={() => setHand(true)} disabled={!cards.some((c) => c.zone === 'main')} className="btn-outline flex items-center gap-1.5 disabled:opacity-50">
            <Hand size={14} /> Main de départ
          </button>
          <button type="button" onClick={() => copy('list')} disabled={!cards.length} className="btn-outline flex items-center gap-1.5 disabled:opacity-50">
            {copied === 'list' ? <Check size={14} /> : <Copy size={14} />} {copied === 'list' ? 'Liste copiée' : 'Copier la liste'}
          </button>
          <button type="button" onClick={() => copy('missing')} disabled={!summary.missingDistinct} className="btn-outline flex items-center gap-1.5 disabled:opacity-50">
            {copied === 'missing' ? <Check size={14} /> : <Copy size={14} />} {copied === 'missing' ? 'Manquantes copiées' : 'Copier les manquantes'}
          </button>
          <button type="button" onClick={toWishlist} disabled={!summary.missingDistinct} className="flex items-center gap-1.5 rounded-md bg-indigo-600 hover:bg-indigo-500 text-slate-900 disabled:opacity-50 px-4 py-2 text-sm">
            <Star size={14} /> Manquantes en wishlist
          </button>
        </div>
        {msg && <p role="status" className="text-xs text-slate-300 mb-3">{msg}</p>}

        {!cards.length ? (
          <p className="text-sm text-slate-500 py-6 text-center">Deck vide : cherche une carte pour l'ajouter.</p>
        ) : zones.every(([, , list]) => !list.length) ? (
          <p className="text-sm text-slate-500 py-6 text-center">Tu possèdes toutes les cartes du deck.</p>
        ) : zones.map(([zone, label, list]) => list.length > 0 && (
          <div key={zone} className="mb-2">
            {zone === 'main' ? (
              <>
                {zones[0][2].length > 0 && <h2 className={`${h2} mt-2`}>{label}</h2>}
                <div className="columns-1 md:columns-2 xl:columns-3 gap-6">
                  {groupByType(list).map(([g, gl]) => <Group key={g} label={g} cards={gl} onEdit={setEditing} />)}
                </div>
              </>
            ) : (
              <div className="md:w-1/2 xl:w-1/3"><Group label={label} cards={list} onEdit={setEditing} /></div>
            )}
          </div>
        ))}
      </section>
      <p className="mt-3 text-xs text-slate-500">
        <Layers size={12} className="inline text-gold-400 mr-1" aria-hidden="true" />
        Carte possédée déjà utilisée dans un autre deck. Un deck ne réserve aucun exemplaire.{' '}
        <Link to="/deck" className="underline hover:text-slate-300">Vérifier une autre liste</Link>
      </p>

      {editing && <EditLine deckId={id} line={editing} isCover={deck.cover_scryfall_id === editing.scryfall_id} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
      {landPack && <LandPack deckId={id} identity={commanderColors} onClose={() => setLandPack(false)} onAdded={() => { setLandPack(false); load(); }} />}
      {versions && <Versions deckId={id} onClose={() => setVersions(false)} onRestored={() => { setVersions(false); load(); }} />}
      {hand && <SampleHand cards={cards} format={deck.format} onClose={() => setHand(false)} />}
      {editDeck && <EditDeck deck={deck} onClose={() => setEditDeck(false)} onSaved={() => { setEditDeck(false); load(); }} />}
    </div>
  );
}
