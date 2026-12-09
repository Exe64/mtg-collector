import { X } from 'lucide-react';

// Classes et bouton partagés par la fiche deck et ses modales.
export const panel = 'bg-slate-800/50 border border-white/[0.06] rounded-xl p-4';
export const field = 'w-full rounded-lg bg-slate-800 border border-edge px-3 py-2 text-sm';
export const h2 = 'text-sm font-semibold text-slate-300 mb-2';
export const modalClass = 'rounded-2xl w-[calc(100%-2rem)] max-w-lg max-h-[90vh] overflow-auto p-4';

export function CloseButton({ onClose }) {
  return (
    <button type="button" onClick={onClose} aria-label="Fermer" className="w-11 h-11 sm:w-8 sm:h-8 -mt-2 -mr-2 shrink-0 flex items-center justify-center rounded-md text-slate-400 hover:text-slate-50">
      <X size={18} />
    </button>
  );
}
