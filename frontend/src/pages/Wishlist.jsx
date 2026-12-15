import { useState, useEffect, useCallback, useRef } from 'react';
import { api } from '../api/client';
import { useCardModal } from '../stores/cardModal';
import { X, Minus, Plus, Copy, Check, Zap } from 'lucide-react';
import { artCrop } from '../constants';

const eur = (n) => `${Number(n).toFixed(2)} €`;

// Liste d'achat à coller : « 2 Nom de carte », une ligne par nom (impressions regroupées).
function buyList(items) {
  const byName = new Map();
  for (const it of items) byName.set(it.name, (byName.get(it.name) || 0) + it.quantity);
  return [...byName].sort(([a], [b]) => a.localeCompare(b)).map(([name, qty]) => `${qty} ${name}`).join('\n');
}

const step = 'w-11 h-11 sm:w-8 sm:h-8 flex items-center justify-center rounded-md border border-white/10 text-slate-300 hover:text-slate-50 hover:border-gold-500/50 disabled:opacity-40';

// Quantité voulue et prix cible d'une ligne. Le prix cible part à la sortie du champ.
function BuyControls({ it, onQuantity, onTarget }) {
  const shown = it.target_eur == null ? '' : Number(it.target_eur).toFixed(2);
  function commit(e) {
    const raw = e.target.value.trim().replace(',', '.');
    const value = raw === '' ? null : Number(raw);
    if (value !== null && !(value > 0)) { e.target.value = shown; return; }
    if ((value ?? '') !== (it.target_eur == null ? '' : Number(it.target_eur))) onTarget(it, value);
  }
  return (
    <div className="flex items-center gap-2 px-3 pb-3">
      <div role="group" aria-label={`Quantité voulue de ${it.name}`} className="flex items-center gap-1">
        <button type="button" onClick={() => onQuantity(it, it.quantity - 1)} disabled={it.quantity <= 1} aria-label="Un exemplaire de moins" className={step}>
          <Minus size={14} />
        </button>
        <span className="w-7 text-center text-sm tabular-nums" aria-live="polite">{it.quantity}</span>
        <button type="button" onClick={() => onQuantity(it, it.quantity + 1)} disabled={it.quantity >= 999} aria-label="Un exemplaire de plus" className={step}>
          <Plus size={14} />
        </button>
      </div>
      <label className="ml-auto flex items-center gap-1.5 text-xs text-slate-400">
        Prix cible
        <input
          key={shown}
          defaultValue={shown}
          inputMode="decimal"
          placeholder="—"
          aria-label={`Prix cible de ${it.name} en euros`}
          onFocus={(e) => e.target.select()}
          onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur(); }}
          onBlur={commit}
          className="w-20 rounded-md bg-slate-800 border border-edge px-2 py-1.5 text-sm text-right text-slate-100"
        />
        €
      </label>
    </div>
  );
}

export default function Wishlist() {
  const openCard = useCardModal((s) => s.open);
  const [data, setData] = useState({ items: [] });
  const [movers, setMovers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  // Une modification à la fois, dans l'ordre des clics : la dernière quantité cliquée est celle qui reste.
  const queue = useRef(Promise.resolve());

  const load = useCallback(async () => {
    try {
      setData(await api('/wishlist'));
    } finally {
      setLoading(false);
    }
  }, []);

  function patch(it, body) {
    setData((d) => ({ ...d, items: d.items.map((x) => (x.id === it.id ? { ...x, ...body } : x)) }));
    queue.current = queue.current
      .then(() => api(`/wishlist/${it.id}`, { method: 'PATCH', body }))
      .then(() => ('target_eur' in body ? load() : null)) // « cible atteinte » est calculé par le serveur
      .catch(load);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(buyList(data.items));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* presse-papiers refusé */ }
  }

  const copies = data.items.reduce((n, it) => n + it.quantity, 0);
  const total = data.items.reduce((s, it) => s + (Number(it.eur) || 0) * it.quantity, 0);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    api('/wishlist/movers?days=7').then((d) => setMovers(d.movers || [])).catch(() => {});
  }, []);

  async function remove(id) {
    await api(`/wishlist/${id}`, { method: 'DELETE' });
    load();
  }

  return (
    <div>
      <header className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="page-title">Liste de souhaits</h1>
        {data.items.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 text-sm text-slate-400">
            <span>
              Coût estimé : <span className="text-emerald-400 font-semibold">{eur(total)}</span> · {copies} exemplaire(s), {data.items.length} carte(s)
            </span>
            <button type="button" onClick={copy} className="btn-outline flex items-center gap-1.5">
              {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'Liste copiée' : 'Copier la liste'}
            </button>
          </div>
        )}
      </header>

      {movers.length > 0 && (
        <section className="mb-4 bg-slate-800/50 border border-white/[0.06] rounded-xl p-4">
          <h2 className="text-sm font-semibold text-slate-300 mb-2">
            <Zap size={14} className="inline -mt-0.5" /> Mouvements de prix (7 j) <span className="text-xs text-slate-500">— baisses en tête = signaux d'achat</span>
          </h2>
          <ul className="divide-y divide-slate-800">
            {movers.map((m) => {
              const up = Number(m.pct) >= 0;
              return (
                <li key={m.scryfall_id} className="flex items-center gap-2 py-1.5 text-sm">
                  {m.image_uri_small && <img loading="lazy" src={m.image_uri_small} alt="" className="w-7 rounded-sm" />}
                  <button type="button" onClick={() => openCard(m.scryfall_id)} className="flex-1 min-w-0 text-left hover:text-indigo-300">
                    <span className="block truncate">{m.name} <span className="text-xs text-slate-500 uppercase">{m.set_code}</span></span>
                    <span className="block text-xs text-slate-400">{m.past_eur} € → {m.current_eur} €</span>
                  </button>
                  <span className={`text-right font-semibold whitespace-nowrap ${up ? 'text-rose-400' : 'text-gain-400'}`}>
                    {up ? '▲' : '▼'} {Math.abs(Number(m.pct))}%
                    <span className="block text-xs font-normal">{up ? '+' : ''}{Number(m.diff_eur).toFixed(2)} €</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {loading ? (
        <div className="text-center text-slate-500 py-12">Chargement…</div>
      ) : data.items.length === 0 ? (
        <div className="text-center text-slate-500 py-12">
          Liste vide. Ouvre une carte et clique sur « Wishlist » pour l'ajouter.
        </div>
      ) : (
        <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {data.items.map((it) => (
            <li key={it.id} className="group relative rounded-tile overflow-hidden border border-white/[0.06] bg-slate-800 hover:border-gold-500/40">
              <button type="button" onClick={() => openCard(it.scryfall_id)} className="block w-full text-left">
                <div className="relative aspect-[16/9] bg-slate-700">
                  {it.image_uri_small && (
                    <img loading="lazy" src={artCrop(it.image_uri_small)} alt="" className="absolute inset-0 w-full h-full object-cover" />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-800 via-slate-800/10 to-transparent" />
                  {it.target_reached ? (
                    <span className="glass absolute top-2 right-2 rounded-md px-2 py-0.5 text-xs font-semibold text-gold-200 ring-1 ring-inset ring-gold-500/50">
                      Cible atteinte · {it.eur} €{it.foil_price ? ' foil' : ''}
                    </span>
                  ) : (
                    <span className="glass absolute top-2 right-2 rounded-md px-2 py-0.5 text-xs font-semibold text-emerald-400">
                      {it.eur ? `${it.eur} €${it.foil_price ? ' foil' : ''}` : '—'}
                    </span>
                  )}
                </div>
                <div className="relative -mt-6 px-3 pb-2">
                  <span className="block truncate font-display text-lg font-semibold leading-snug text-slate-50 group-hover:text-gold-200">{it.name}</span>
                  <span className="text-[11px] uppercase tracking-[0.12em] text-slate-400">{it.set_code} · {it.rarity}</span>
                  {it.note && <span className="block text-xs text-slate-400 truncate mt-1">{it.note}</span>}
                </div>
              </button>
              <BuyControls it={it} onQuantity={(x, quantity) => patch(x, { quantity })} onTarget={(x, target_eur) => patch(x, { target_eur })} />
              <button
                type="button"
                onClick={() => remove(it.id)}
                aria-label={`Retirer ${it.name}`}
                className="glass absolute top-2 left-2 w-11 h-11 sm:w-8 sm:h-8 flex items-center justify-center rounded-md text-slate-300 hover:text-rose-300"
              ><X size={16} /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
