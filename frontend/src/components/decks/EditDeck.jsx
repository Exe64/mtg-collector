import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CopyPlus, Trash2 } from 'lucide-react';
import { api } from '../../api/client';
import Modal from '../ui/Modal';
import { useConfirm } from '../ui/useConfirm';
import { FORMATS } from './logic';
import { CloseButton, field, modalClass } from './ui';

/** Nom, format et notes du deck ; duplication, suppression. */
export default function EditDeck({ deck, onClose, onSaved }) {
  const navigate = useNavigate();
  const [name, setName] = useState(deck.name);
  const [format, setFormat] = useState(deck.format);
  const [notes, setNotes] = useState(deck.notes || '');
  const [error, setError] = useState(null);
  const [confirm, confirmDialog] = useConfirm();

  async function save(e) {
    e.preventDefault();
    try {
      await api(`/decks/${deck.id}`, { method: 'PATCH', body: { name: name.trim(), format, notes } });
      onSaved();
    } catch (err) {
      setError(err.message);
    }
  }

  // Copie de l'état enregistré : de quoi essayer une variante sans toucher à l'original.
  async function duplicate() {
    try {
      const r = await api(`/decks/${deck.id}/duplicate`, { method: 'POST' });
      onClose();
      navigate(`/decks/${r.id}`);
    } catch (err) {
      setError(err.message);
    }
  }

  async function remove() {
    if (!await confirm(`Supprimer le deck « ${deck.name} » ?`, { body: "Ta collection n'est pas modifiée.", action: 'Supprimer', danger: true })) return;
    try {
      await api(`/decks/${deck.id}`, { method: 'DELETE' });
      navigate('/decks', { replace: true });
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <Modal onClose={onClose} label="Modifier le deck" className={modalClass}>
      <form onSubmit={save} className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <h2 className="font-display text-2xl font-semibold text-slate-50">Modifier le deck</h2>
          <CloseButton onClose={onClose} />
        </div>
        <label className="block text-xs text-slate-400">
          Nom
          <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={200} className={`${field} mt-1`} />
        </label>
        <label className="block text-xs text-slate-400">
          Format
          <select value={format} onChange={(e) => setFormat(e.target.value)} className={`${field} mt-1`}>
            {FORMATS.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
          </select>
        </label>
        <label className="block text-xs text-slate-400">
          Notes
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={4} maxLength={5000} className={`${field} mt-1`} />
        </label>
        {error && <p role="alert" className="text-sm text-rose-400">{error}</p>}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button type="button" onClick={remove} className="mr-auto flex items-center gap-1.5 rounded-md px-3 py-2 text-sm text-rose-300 hover:bg-rose-500/10">
            <Trash2 size={14} /> Supprimer
          </button>
          <button type="button" onClick={duplicate} className="flex items-center gap-1.5 rounded-md px-3 py-2 text-sm text-slate-300 hover:text-slate-50">
            <CopyPlus size={14} /> Dupliquer
          </button>
          <button type="button" onClick={onClose} className="rounded-md px-4 py-2 text-sm text-slate-300 hover:text-slate-50">Annuler</button>
          <button type="submit" className="rounded-md bg-indigo-600 hover:bg-indigo-500 text-slate-900 px-4 py-2 text-sm">Enregistrer</button>
        </div>
      </form>
      {confirmDialog}
    </Modal>
  );
}
