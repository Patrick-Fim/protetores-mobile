import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { raizPortal } from '../lib/portal';
import { useVoltarAndroid } from '../lib/rotas';
import { FaXmark } from 'react-icons/fa6';
import { usePresenca, useSaidaAnimada } from '../lib/animacoes';

// Abre subindo (celular) ou crescendo (telas maiores) e fecha com a animação inversa:
// fechar pelo X, pelo fundo, Esc ou voltar do Android anima a saída antes de chamar onClose.
// Se o pai fechar por conta própria (isOpen = false), a saída também é animada.
export default function Modal({ isOpen, onClose, title, children }) {
  const botaoFecharRef = useRef(null);
  const [montado, saindoPorFora] = usePresenca(isOpen);
  const [saindoPorDentro, fechar] = useSaidaAnimada(onClose, undefined, isOpen);
  const saindo = saindoPorFora || saindoPorDentro;
  // Durante a saída, mostra o último conteúdo (o pai pode já ter limpado os dados).
  const ultimo = useRef({ title, children });
  if (isOpen) ultimo.current = { title, children };
  useVoltarAndroid(isOpen && !saindo, fechar, 170);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') fechar();
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
      botaoFecharRef.current?.focus();
    }
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, fechar]);

  if (!montado) return null;

  // Portal no ion-app (fora do IonPage): o contain: layout do IonPage não prende o modal e a TabBar não fica por cima.
  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      {/* Clique na camada externa fecha o modal. */}
      <div
        aria-hidden="true"
        onClick={fechar}
        className={`absolute inset-0 bg-slate-950/60 backdrop-blur-sm ${saindo ? 'saida-fade' : 'animate-fadeIn'}`}
      />

      <div className={`relative max-h-[90vh] w-full overflow-y-auto rounded-t-3xl border border-border bg-card pb-[var(--ion-safe-area-bottom)] shadow-2xl sm:max-w-lg sm:rounded-2xl sm:pb-0 ${saindo ? 'saida-folha' : 'animate-folha'}`}>
        <div className="flex items-start justify-between gap-4 border-b border-border px-6 py-5">
          <h2 id="modal-title" className="text-xl font-bold leading-snug text-foreground">
            {ultimo.current.title}
          </h2>
          <button
            ref={botaoFecharRef}
            onClick={() => fechar()}
            aria-label="Fechar"
            className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-foreground-muted transition-colors hover:bg-foreground/5 hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <FaXmark aria-hidden="true" />
          </button>
        </div>

        <div className="px-6 py-5 text-foreground">{ultimo.current.children}</div>
      </div>
    </div>,
    raizPortal()
  );
}