import { useRef, useState } from 'react';
import { FaChevronLeft, FaChevronRight } from 'react-icons/fa6';
import ImagemSalva from './ImagemSalva';

// Fotos de uma publicação. Uma foto: como sempre. Várias: carrossel (arraste para o lado ou use
// as setas), com o contador "2/10" e os pontinhos. Tocar numa foto chama onAbrir(id).
export default function GaleriaFotos({ ids, alt = 'Imagem da publicação', completo = false, onAbrir }) {
  const trilho = useRef(null);
  const [atual, setAtual] = useState(0);
  if (!ids?.length) return null;

  const classeFoto = completo ? 'max-h-[70vh] w-full object-contain' : 'aspect-[4/3] max-h-[28rem] w-full object-cover';
  const botaoFoto = (id, i) => (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onAbrir?.(id);
      }}
      aria-label={ids.length > 1 ? `Ver foto ${i + 1} de ${ids.length} inteira` : 'Ver imagem inteira'}
      className="block w-full cursor-zoom-in"
    >
      <ImagemSalva id={id} alt={ids.length > 1 ? `${alt} (${i + 1} de ${ids.length})` : alt} className={classeFoto} />
    </button>
  );

  if (ids.length === 1) {
    return <div className="mt-2.5 overflow-hidden rounded-2xl border border-border bg-foreground/5">{botaoFoto(ids[0], 0)}</div>;
  }

  const irPara = (i) => {
    const el = trilho.current;
    setAtual(i);
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' });
  };
  const seta = 'absolute top-1/2 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-black/55 text-sm text-white';

  return (
    <div className="relative mt-2.5 overflow-hidden rounded-2xl border border-border bg-foreground/5" onClick={(e) => e.stopPropagation()}>
      <div
        ref={trilho}
        onScroll={(e) => setAtual(Math.round(e.currentTarget.scrollLeft / Math.max(1, e.currentTarget.clientWidth)))}
        className="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {ids.map((id, i) => (
          <div key={`${id}-${i}`} className="w-full shrink-0 snap-center">
            {botaoFoto(id, i)}
          </div>
        ))}
      </div>

      <span className="pointer-events-none absolute right-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-xs font-bold text-white">
        {atual + 1}/{ids.length}
      </span>
      {atual > 0 && (
        <button type="button" onClick={() => irPara(atual - 1)} aria-label="Foto anterior" className={`${seta} left-2`}>
          <FaChevronLeft aria-hidden="true" />
        </button>
      )}
      {atual < ids.length - 1 && (
        <button type="button" onClick={() => irPara(atual + 1)} aria-label="Próxima foto" className={`${seta} right-2`}>
          <FaChevronRight aria-hidden="true" />
        </button>
      )}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-2 flex justify-center gap-1">
        {ids.map((id, i) => (
          <span key={`${id}-${i}`} className={`h-1.5 w-1.5 rounded-full ${i === atual ? 'bg-white' : 'bg-white/45'}`} />
        ))}
      </div>
    </div>
  );
}
