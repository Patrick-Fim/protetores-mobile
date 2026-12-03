import { useCallback, useState } from 'react';
import { createPortal } from 'react-dom';
import { raizPortal } from '../lib/portal';
import { FaCircleCheck, FaTriangleExclamation, FaXmark } from 'react-icons/fa6';

// Aviso rápido (toast) acima da barra de abas.
export function useAviso() {
  const [aviso, setAviso] = useState(null);
  const mostrar = useCallback((tipo, texto) => {
    setAviso({ tipo, texto, id: Date.now() });
    setTimeout(() => setAviso((atual) => (atual?.texto === texto ? null : atual)), 4000);
  }, []);
  return [aviso, mostrar, () => setAviso(null)];
}

export default function Aviso({ aviso, onFechar }) {
  if (!aviso) return null;
  return createPortal(
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-24 left-1/2 z-[95] flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center gap-3 rounded-2xl px-4 py-3 shadow-2xl animate-fadeIn ${
        aviso.tipo === 'erro' ? 'bg-ring-fire text-white' : 'bg-accent-text text-white dark:text-slate-950'
      }`}
    >
      {aviso.tipo === 'erro' ? <FaTriangleExclamation aria-hidden="true" /> : <FaCircleCheck aria-hidden="true" />}
      <span className="flex-1 text-sm font-semibold">{aviso.texto}</span>
      <button onClick={onFechar} aria-label="Fechar aviso" className="cursor-pointer rounded-md p-1">
        <FaXmark aria-hidden="true" />
      </button>
    </div>,
    raizPortal()
  );
}
