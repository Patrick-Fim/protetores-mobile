import { useCallback, useEffect, useRef, useState } from 'react';
import { FaXmark } from 'react-icons/fa6';
import { descartarPrevia, enviarMidia, prepararMidia } from '../lib/midias';

// Vídeo ou GIF anexado numa caixa de texto (nova publicação, chat), antes de enviar.
// anexar(arquivo) prepara (e comprime o vídeo, se preciso); enviar() sobe e devolve a referência.
export function useAnexoMidia(onErro) {
  const [midia, setMidia] = useState(null); // resultado de prepararMidia
  const [progresso, setProgresso] = useState(null); // { valor: 0..1, rotulo }
  const atual = useRef(null);
  const geracao = useRef(0);

  const trocar = (nova) => {
    descartarPrevia(atual.current);
    atual.current = nova;
    setMidia(nova);
  };

  useEffect(() => () => descartarPrevia(atual.current), []);

  const anexar = useCallback(
    async (arquivo) => {
      const minha = ++geracao.current;
      trocar(null);
      setProgresso({ valor: 0, rotulo: arquivo.type === 'image/gif' ? 'Preparando o GIF...' : 'Preparando o vídeo...' });
      try {
        const pronta = await prepararMidia(arquivo, (valor, rotulo) => {
          if (minha === geracao.current) setProgresso((p) => ({ valor, rotulo: rotulo || p?.rotulo }));
        });
        if (minha !== geracao.current) return descartarPrevia(pronta);
        trocar(pronta);
      } catch (erro) {
        if (minha === geracao.current) onErro?.(erro.message || 'Não foi possível usar este arquivo.');
      } finally {
        if (minha === geracao.current) setProgresso(null);
      }
    },
    [onErro]
  );

  const remover = useCallback(() => {
    geracao.current += 1;
    setProgresso(null);
    trocar(null);
  }, []);

  // Sobe o arquivo. Devolve { id, tipo, ... } para guardar na publicação/mensagem.
  const enviar = useCallback(async () => {
    if (!atual.current) return null;
    setProgresso({ valor: 0, rotulo: 'Enviando...' });
    try {
      return await enviarMidia(atual.current, (valor) => setProgresso({ valor, rotulo: 'Enviando...' }));
    } finally {
      setProgresso(null);
    }
  }, []);

  return { midia, progresso, ocupado: Boolean(progresso), anexar, remover, enviar };
}

// Pré-visualização do anexo, com barra de progresso e botão de remover.
export function PreviaAnexoMidia({ anexo, compacto = false }) {
  const { midia, progresso, remover } = anexo;
  if (!midia && !progresso) return null;
  const pct = Math.round((progresso?.valor || 0) * 100);

  return (
    <div className={`relative overflow-hidden rounded-2xl border border-border bg-black ${compacto ? 'h-24 w-24 shrink-0' : 'mt-2 w-full'}`}>
      {midia ? (
        midia.tipo === 'gif' ? (
          <img src={midia.previa} alt="GIF escolhido" className={compacto ? 'h-full w-full object-cover' : 'max-h-80 w-full object-contain'} />
        ) : (
          <video src={midia.previa} poster={midia.capa || undefined} muted playsInline controls={!compacto} className={compacto ? 'h-full w-full object-cover' : 'max-h-80 w-full object-contain'} />
        )
      ) : (
        <div className={`${compacto ? 'h-full' : 'aspect-video'} w-full animate-pulse bg-foreground/10`} />
      )}

      {progresso && (
        <div className="absolute inset-x-0 bottom-0 bg-black/70 px-2 py-1.5 text-white">
          {!compacto && <p className="mb-1 text-xs font-semibold">{progresso.rotulo} {pct > 0 && `${pct}%`}</p>}
          <div className="h-1.5 overflow-hidden rounded-full bg-white/25" role="progressbar" aria-label={progresso.rotulo} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-white transition-[width]" style={{ width: `${Math.max(4, pct)}%` }} />
          </div>
        </div>
      )}

      {midia && !progresso && (
        <>
          <span className="absolute left-2 top-2 rounded bg-black/60 px-1.5 py-0.5 text-[11px] font-black text-white">{midia.tipo === 'gif' ? 'GIF' : 'VÍDEO'}</span>
          <button
            type="button"
            onClick={remover}
            aria-label={midia.tipo === 'gif' ? 'Remover GIF' : 'Remover vídeo'}
            className="absolute right-2 top-2 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-black/60 text-white"
          >
            <FaXmark aria-hidden="true" />
          </button>
        </>
      )}
    </div>
  );
}
