import { useState } from 'react';
import Modal from './Modal';

/**
 * In-app replacement for window.confirm (DESIGN.md: no native dialogs).
 * `confirm(title, { body, action, danger })` resolves true/false; render `dialog` once.
 */
export function useConfirm() {
  const [ask, setAsk] = useState(null); // { title, body, action, danger, resolve }

  const confirm = (title, opts = {}) => new Promise((resolve) => setAsk({ title, resolve, ...opts }));
  const answer = (ok) => { ask.resolve(ok); setAsk(null); };

  const dialog = ask && (
    <Modal onClose={() => answer(false)} label={ask.title} className="rounded-2xl w-[calc(100%-2rem)] max-w-md p-4">
      <h2 className="text-sm font-semibold mb-2">{ask.title}</h2>
      {ask.body && <div className="text-sm text-slate-300 whitespace-pre-line">{ask.body}</div>}
      <div className="flex justify-end gap-2 pt-4">
        <button type="button" onClick={() => answer(false)} className="text-slate-400 hover:text-slate-200 text-sm px-3 py-1.5">Annuler</button>
        <button type="button" onClick={() => answer(true)}
          className={`rounded-md px-4 py-1.5 text-sm ${ask.danger ? 'bg-rose-700 hover:bg-rose-600 text-white' : 'bg-indigo-600 hover:bg-indigo-500 text-slate-900'}`}>
          {ask.action || 'Confirmer'}
        </button>
      </div>
    </Modal>
  );

  return [confirm, dialog];
}
