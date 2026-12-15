import { useLayoutEffect, useRef } from 'react';

// <dialog> natif : piège et retour du focus, Échap et rôle fournis par le navigateur.
// Le contenu doit être monté uniquement quand la modale est ouverte.
export default function Modal({ onClose, label, className = '', children }) {
  const ref = useRef(null);

  useLayoutEffect(() => {
    const d = ref.current;
    d.showModal();
    return () => d.close();
  }, []);

  // Clic sur le voile : la cible est le <dialog> lui-même, hors de sa boîte.
  // (Un « clic » clavier a des coordonnées nulles mais vise un enfant.)
  const onBackdrop = (e) => {
    if (e.target !== ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (!inside) onClose();
  };

  return (
    <dialog
      ref={ref}
      aria-label={label}
      // stopPropagation: React bubbles cancel through the tree, Escape in a nested Modal would close its parent too.
      onCancel={(e) => { e.preventDefault(); e.stopPropagation(); onClose(); }}
      onClick={onBackdrop}
      className={`bg-slate-800 text-slate-100 border border-white/10 shadow-2xl shadow-black/60 backdrop:bg-black/60 ${className}`}
    >
      {children}
    </dialog>
  );
}
