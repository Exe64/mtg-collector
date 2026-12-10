import { useState, useEffect, useCallback } from 'react';
import { api } from '../api/client';
import { useCardModal } from '../stores/cardModal';

const DIR_LABEL = { below: 'sous', above: 'au-dessus de' };

function fmtDate(iso) {
  return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
}

// Webhook Discord du compte : l'adresse vaut droit d'écriture sur le salon, le serveur ne la renvoie jamais.
function Discord() {
  const [configured, setConfigured] = useState(false);
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(null);

  useEffect(() => {
    api('/alerts/discord').then((d) => setConfigured(d.configured)).catch(() => {});
  }, []);

  async function run(action, done) {
    setBusy(true);
    setStatus(null);
    try {
      await action();
      setStatus({ ok: true, text: done });
    } catch (err) {
      setStatus({ ok: false, text: err.message });
    } finally {
      setBusy(false);
    }
  }

  function save(e) {
    e.preventDefault();
    run(async () => {
      await api('/alerts/discord', { method: 'PUT', body: { url: url.trim() } });
      setConfigured(true);
      setUrl('');
    }, 'Webhook enregistré.');
  }
  const remove = () => run(async () => {
    await api('/alerts/discord', { method: 'PUT', body: { url: null } });
    setConfigured(false);
  }, 'Webhook retiré.');
  const sendTest = () => run(() => api('/alerts/discord/test', { method: 'POST' }), 'Message de test envoyé.');

  return (
    <section className="bg-slate-800/50 border border-white/[0.06] rounded-xl p-4">
      <h2 className="text-sm font-semibold text-slate-300 mb-2">Discord</h2>
      <p className="text-xs text-slate-400 mb-3">
        Les alertes déclenchées sont aussi envoyées dans un salon Discord, en un message par mise à jour des prix.
        Dans Discord : Modifier le salon, Intégrations, Webhooks, puis « Copier l&apos;URL du webhook ».
      </p>
      {configured && (
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <span className="text-sm text-emerald-400 mr-auto">Webhook enregistré</span>
          <button type="button" onClick={sendTest} disabled={busy} className="btn-outline disabled:opacity-50">Envoyer un test</button>
          <button type="button" onClick={remove} disabled={busy} className="rounded-md px-3 py-2 text-sm text-rose-400 hover:text-rose-300 disabled:opacity-50">Retirer</button>
        </div>
      )}
      <form onSubmit={save} className="flex flex-wrap items-end gap-2">
        <label className="flex-1 min-w-[16rem] text-xs text-slate-400">
          {configured ? 'Remplacer par une autre adresse' : 'Adresse du webhook'}
          <input
            type="url"
            required
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://discord.com/api/webhooks/…"
            autoComplete="off"
            className="mt-1 w-full rounded-lg bg-slate-800 border border-edge px-3 py-2 text-sm text-slate-100"
          />
        </label>
        <button type="submit" disabled={busy} className="rounded-md bg-indigo-600 hover:bg-indigo-500 text-slate-900 px-4 py-2 text-sm disabled:opacity-50">Enregistrer</button>
      </form>
      <p role="status" className={`mt-2 text-xs min-h-4 ${status?.ok ? 'text-emerald-400' : 'text-rose-400'}`}>{status?.text}</p>
    </section>
  );
}

// Rapport hebdomadaire de valeur (#65) : interrupteur du compte, et envoi à la demande.
function WeeklyReport({ onSent }) {
  const [enabled, setEnabled] = useState(null); // null tant que le réglage n'est pas chargé
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(null);

  useEffect(() => {
    api('/alerts/report').then((d) => setEnabled(d.enabled))
      .catch((err) => setStatus({ ok: false, text: `Réglage illisible pour le moment : ${err.message}` }));
  }, []);

  async function run(action) {
    setBusy(true);
    setStatus(null);
    try {
      setStatus({ ok: true, text: await action() });
    } catch (err) {
      setStatus({ ok: false, text: err.message });
    } finally {
      setBusy(false);
    }
  }
  const toggle = (e) => {
    const next = e.target.checked;
    run(async () => {
      await api('/alerts/report', { method: 'PUT', body: { enabled: next } });
      setEnabled(next);
      return next ? 'Rapport hebdomadaire activé.' : 'Rapport hebdomadaire coupé.';
    });
  };
  const sendNow = () => run(async () => {
    const { message } = await api('/alerts/report/send', { method: 'POST' });
    if (!message) return 'Pas encore de relevé de valeur : le rapport viendra après la première mise à jour des prix.';
    onSent();
    return 'Rapport envoyé : il est dans les notifications ci-dessus.';
  });

  return (
    <section className="bg-slate-800/50 border border-white/[0.06] rounded-xl p-4">
      <h2 className="text-sm font-semibold text-slate-300 mb-2">Rapport hebdomadaire</h2>
      <p className="text-xs text-slate-400 mb-3">
        Chaque lundi matin : valeur de la collection, variation sur la semaine, effet des prix, plus forte hausse et plus forte baisse.
        Il arrive dans les notifications, et sur Discord si un webhook est enregistré.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm mr-auto">
          <input type="checkbox" role="switch" checked={enabled === true} disabled={busy || enabled == null} onChange={toggle} className="h-4 w-4 accent-indigo-500" />
          Recevoir le rapport hebdomadaire
        </label>
        <button type="button" onClick={sendNow} disabled={busy} className="btn-outline disabled:opacity-50">Recevoir le rapport maintenant</button>
      </div>
      <p role="status" className={`mt-2 text-xs min-h-4 ${status?.ok ? 'text-emerald-400' : 'text-rose-400'}`}>{status?.text}</p>
    </section>
  );
}

const euros = (v) => `${Number(v).toFixed(2).replace('.', ',')} €`;

// Ce qui sépare le prix actuel du seuil, dit en clair. null sans prix connu.
function gapText(a) {
  if (a.current_eur == null) return null;
  const gap = a.direction === 'below' ? Number(a.current_eur) - Number(a.threshold_eur) : Number(a.threshold_eur) - Number(a.current_eur);
  if (gap <= 0) return 'seuil franchi : se déclenchera à la prochaine mise à jour des prix';
  return `doit ${a.direction === 'below' ? 'baisser' : 'monter'} encore de ${euros(gap)}`;
}

// Une alerte : seuil modifiable sur place, écart restant, réarmement une fois déclenchée.
function AlertRow({ a, onOpen, onRearm, onRemove }) {
  const [draft, setDraft] = useState(null); // seuil en cours de saisie, null hors édition
  const [error, setError] = useState(null);

  async function rearm(threshold) {
    setError(null);
    try {
      await onRearm(a.id, threshold);
      setDraft(null);
    } catch (err) {
      setError(err.message);
    }
  }
  function save(e) {
    e.preventDefault();
    rearm(Number(String(draft).replace(',', '.')));
  }

  return (
    <li className="py-1.5 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        {a.image_uri_small && <img loading="lazy" src={a.image_uri_small} alt="" className="w-7 rounded-sm" />}
        <button type="button" onClick={() => onOpen(a.scryfall_id)} className="flex-1 min-w-[10rem] text-left hover:text-indigo-300">
          <span className="block truncate">{a.name} <span className="text-xs text-slate-500 uppercase">{a.set_code}</span></span>
          <span className="block text-xs text-slate-400">
            Prix {DIR_LABEL[a.direction]} {euros(a.threshold_eur)}
            {a.current_eur != null && <span className="text-slate-500"> · actuel {euros(a.current_eur)}</span>}
            {a.active && gapText(a) && <span className="text-slate-500"> · {gapText(a)}</span>}
          </span>
        </button>
        {a.active ? (
          <span className="text-xs text-emerald-400 whitespace-nowrap">active</span>
        ) : (
          <span className="text-xs text-slate-400 whitespace-nowrap">déclenchée{a.triggered_at ? ` le ${fmtDate(a.triggered_at)}` : ''}</span>
        )}
        {/* Pendant la saisie d'un seuil, seul « Enregistrer le seuil » réarme : pas de seuil tapé puis perdu. */}
        {!a.active && draft == null && <button type="button" onClick={() => rearm()} className="btn-outline">Réarmer</button>}
        {draft == null && (
          <button type="button" onClick={() => setDraft(Number(a.threshold_eur).toFixed(2))} className="text-xs text-indigo-300 hover:text-indigo-200 px-1">
            Modifier le seuil
          </button>
        )}
        <button type="button" onClick={() => onRemove(a.id)} aria-label={`Supprimer l'alerte sur ${a.name}`} className="text-rose-400 hover:text-rose-300 px-1">✕</button>
      </div>
      {draft != null && (
        <form onSubmit={save} className="mt-2 flex flex-wrap items-end gap-2">
          <label className="text-xs text-slate-400">
            Nouveau seuil de {a.name}, en euros
            <input
              type="text"
              inputMode="decimal"
              required
              pattern="[0-9]+([.,][0-9]{1,2})?"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              autoFocus
              className="mt-1 block w-28 rounded-lg bg-slate-800 border border-edge px-3 py-2 text-sm text-slate-100"
            />
          </label>
          <button type="submit" className="rounded-md bg-indigo-600 hover:bg-indigo-500 text-slate-900 px-3 py-2 text-sm">Enregistrer le seuil</button>
          <button type="button" onClick={() => { setDraft(null); setError(null); }} className="rounded-md px-3 py-2 text-sm text-slate-400 hover:text-slate-200">Annuler</button>
          {!a.active && <span className="text-xs text-slate-500">L&apos;alerte sera réarmée.</span>}
        </form>
      )}
      {error && <p role="alert" className="mt-1 text-xs text-rose-400">{error}</p>}
    </li>
  );
}

export default function Alerts() {
  const openCard = useCardModal((s) => s.open);
  const [alerts, setAlerts] = useState([]);
  const [notifs, setNotifs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [a, n] = await Promise.all([
        api('/alerts'),
        api('/alerts/notifications'),
      ]);
      setAlerts(a.alerts || []);
      setNotifs(n.notifications || []);
      // Ouvrir la page = prendre connaissance des notifications
      if ((n.unread || 0) > 0) api('/alerts/notifications/read', { method: 'POST' }).catch(() => {});
    } catch (err) {
      // Une liste vide passerait pour « aucune alerte » : on dit que la lecture a échoué.
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);
  // Seule la liste des notifications est relue, et marquée lue puisqu'affichée : après un envoi
  // à la demande, et au retour sur l'onglet (la pastille de la barre s'éteint sur cette page).
  const reloadNotifs = useCallback(() => api('/alerts/notifications')
    .then((n) => { setNotifs(n.notifications || []); return api('/alerts/notifications/read', { method: 'POST' }); })
    .catch(() => {}), []);
  useEffect(() => {
    const onReturn = () => { if (document.visibilityState === 'visible') reloadNotifs(); };
    document.addEventListener('visibilitychange', onReturn);
    return () => document.removeEventListener('visibilitychange', onReturn);
  }, [reloadNotifs]);

  // Retirée sur place : recharger la page fermerait un seuil en cours de saisie sur une autre ligne.
  async function remove(id) {
    await api(`/alerts/${id}`, { method: 'DELETE' });
    setAlerts((list) => list.filter((a) => a.id !== id));
  }
  // Réarme (avec un nouveau seuil s'il est donné) ; la ligne est mise à jour sur place.
  async function rearm(id, threshold) {
    await api(`/alerts/${id}`, { method: 'PATCH', body: threshold == null ? {} : { threshold_eur: threshold } });
    setAlerts((list) => list.map((a) => (a.id === id
      ? { ...a, threshold_eur: threshold ?? a.threshold_eur, active: true, triggered_at: null }
      : a)));
  }

  if (loading) return <div className="text-center text-slate-500 py-12">Chargement…</div>;

  return (
    <div className="space-y-5">
      <h1 className="page-title">Alertes de prix</h1>
      {error && <p role="alert" className="text-sm text-rose-400">Alertes et notifications illisibles pour le moment : {error}</p>}

      <section className="bg-slate-800/50 border border-white/[0.06] rounded-xl p-4">
        <h2 className="text-sm font-semibold text-slate-300 mb-2">Notifications récentes</h2>
        {notifs.length === 0 ? (
          !error && <p className="text-xs text-slate-500">Aucune notification. Les alertes déclenchées apparaîtront ici.</p>
        ) : (
          <ul className="divide-y divide-slate-800">
            {notifs.map((n) => (
              <li key={n.id} className="flex items-center gap-2 py-1.5 text-sm">
                <span className={`shrink-0 w-2 h-2 rounded-full ${n.read_at ? 'bg-transparent' : 'bg-indigo-400'}`} />
                {n.scryfall_id ? (
                  <button type="button" onClick={() => openCard(n.scryfall_id)} className="flex-1 text-left hover:text-indigo-300">{n.message}</button>
                ) : (
                  <span className="flex-1">{n.message}</span>
                )}
                <span className="text-xs text-slate-500 whitespace-nowrap">{fmtDate(n.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="bg-slate-800/50 border border-white/[0.06] rounded-xl p-4">
        <h2 className="text-sm font-semibold text-slate-300 mb-2">Alertes définies</h2>
        {alerts.length === 0 ? (
          !error && <p className="text-xs text-slate-500">
            Aucune alerte. Ouvre une carte et clique sur « 🔔 Alerte prix » pour en créer une.
          </p>
        ) : (
          <ul className="divide-y divide-slate-800">
            {alerts.map((a) => <AlertRow key={a.id} a={a} onOpen={openCard} onRearm={rearm} onRemove={remove} />)}
          </ul>
        )}
      </section>

      <WeeklyReport onSent={reloadNotifs} />
      <Discord />
    </div>
  );
}
