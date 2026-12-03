import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { FaXmark, FaMagnifyingGlassPlus, FaMagnifyingGlassMinus } from 'react-icons/fa6';
import { carregarImagem } from '../lib/servicos';
import { raizPortal } from '../lib/portal';
import { useVoltarAndroid } from '../lib/rotas';

// Imagem em tela cheia, inteira (sem cortes). Toque duplo ou a lupa aproxima (2x) e
// dá para arrastar para os lados; o botão voltar do Android fecha.
export default function VisualizadorImagem({ id, src: srcInicial, alt = '', onFechar }) {
  const [src, setSrc] = useState(srcInicial || null);
  const [zoom, setZoom] = useState(false);
  useVoltarAndroid(true, onFechar, 190);

  useEffect(() => {
    if (srcInicial || !id) return undefined;
    let ativo = true;
    carregarImagem(id).then((dados) => ativo && setSrc(dados));
    return () => {
      ativo = false;
    };
  }, [id, srcInicial]);

  useEffect(() => {
    const tecla = (e) => e.key === 'Escape' && onFechar();
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [onFechar]);

  const botao = 'flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-black/50 text-xl text-white';

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Imagem ampliada"
      className="fixed inset-0 z-[140] bg-black/95 animate-fadeIn"
      onClick={(e) => {
        e.stopPropagation();
        if (!zoom) onFechar();
      }}
    >
      <div className={`h-full w-full ${zoom ? 'overflow-auto' : 'flex items-center justify-center overflow-hidden p-2'}`}>
        {src ? (
          <img
            src={src}
            alt={alt}
            onClick={(e) => e.stopPropagation()}
            onDoubleClick={() => setZoom((z) => !z)}
            className={zoom ? 'max-w-none' : 'max-h-full max-w-full object-contain'}
            style={zoom ? { width: '200%' } : undefined}
          />
        ) : (
          <span className="h-10 w-10 animate-spin rounded-full border-4 border-white/30 border-t-white" />
        )}
      </div>
      <div className="absolute right-3 top-[calc(var(--ion-safe-area-top)+0.75rem)] flex gap-2" onClick={(e) => e.stopPropagation()}>
        <button type="button" onClick={() => setZoom((z) => !z)} aria-label={zoom ? 'Afastar' : 'Aproximar'} className={botao}>
          {zoom ? <FaMagnifyingGlassMinus aria-hidden="true" /> : <FaMagnifyingGlassPlus aria-hidden="true" />}
        </button>
        <button type="button" onClick={onFechar} aria-label="Fechar imagem" className={botao}>
          <FaXmark aria-hidden="true" />
        </button>
      </div>
    </div>,
    raizPortal()
  );
}
