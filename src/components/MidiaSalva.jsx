import { useEffect, useRef, useState } from 'react';
import { FaPlay, FaTriangleExclamation } from 'react-icons/fa6';
import { carregarInfoMidia, carregarMidia, duracaoTexto } from '../lib/midias';

// Mostra um vídeo ou GIF guardado (ver lib/midias.js).
// midia: { id, tipo: 'video' | 'gif', largura, altura, duracao }
// - Vídeo: aparece a capa com o botão de play; o arquivo só é baixado ao tocar (economiza a cota).
// - GIF: baixa sozinho quando aparece na tela.
export default function MidiaSalva({ midia, className = '', maxAltura = '28rem' }) {
  const [info, setInfo] = useState(null);
  const [src, setSrc] = useState(null);
  const [estado, setEstado] = useState('parado'); // parado | baixando | pronto | erro
  const caixa = useRef(null);
  const video = useRef(null);
  const ehGif = midia?.tipo === 'gif';

  useEffect(() => {
    let ativo = true;
    carregarInfoMidia(midia?.id).then((i) => ativo && setInfo(i));
    return () => {
      ativo = false;
    };
  }, [midia?.id]);

  const baixar = async () => {
    if (estado === 'baixando' || estado === 'pronto') return;
    setEstado('baixando');
    try {
      setSrc(await carregarMidia(midia.id));
      setEstado('pronto');
    } catch {
      setEstado('erro');
    }
  };

  // GIF: baixa quando entra na tela.
  useEffect(() => {
    if (!ehGif || !caixa.current) return undefined;
    const obs = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) {
        obs.disconnect();
        baixar();
      }
    }, { rootMargin: '200px' });
    obs.observe(caixa.current);
    return () => obs.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ehGif, midia?.id]);

  // Vídeo baixado: começa a tocar (se o navegador deixar; senão fica o botão de play do player).
  useEffect(() => {
    if (!ehGif && src) video.current?.play().catch(() => {});
  }, [ehGif, src]);

  const largura = midia?.largura || info?.largura;
  const altura = midia?.altura || info?.altura;
  const proporcao = largura && altura ? `${largura} / ${altura}` : '16 / 9';
  const capa = info?.capa;
  const parar = (e) => e.stopPropagation();

  return (
    <div
      ref={caixa}
      onClick={parar}
      className={`relative overflow-hidden bg-black ${className}`}
      style={{ aspectRatio: proporcao, maxHeight: maxAltura }}
    >
      {ehGif && src ? (
        <img src={src} alt="GIF" className="h-full w-full object-contain" />
      ) : !ehGif && src ? (
        <video ref={video} src={src} poster={capa || undefined} controls playsInline className="h-full w-full object-contain" />
      ) : (
        <>
          {capa ? (
            <img src={capa} alt="" aria-hidden="true" className="h-full w-full object-contain" />
          ) : (
            <span aria-hidden="true" className="block h-full w-full animate-pulse bg-foreground/10" />
          )}

          {estado === 'erro' ? (
            <button type="button" onClick={baixar} className="absolute inset-0 flex cursor-pointer flex-col items-center justify-center gap-2 bg-black/60 text-sm font-semibold text-white">
              <FaTriangleExclamation aria-hidden="true" className="text-xl" />
              Não foi possível carregar. Tocar para tentar de novo.
            </button>
          ) : estado === 'baixando' ? (
            <span className="absolute inset-0 flex items-center justify-center bg-black/30">
              <span className="h-10 w-10 animate-spin rounded-full border-4 border-white/30 border-t-white" aria-label="Carregando" />
            </span>
          ) : (
            !ehGif && (
              <button type="button" onClick={baixar} aria-label="Assistir vídeo" className="absolute inset-0 flex cursor-pointer items-center justify-center">
                <span className="flex h-14 w-14 items-center justify-center rounded-full bg-black/60 text-xl text-white shadow-lg backdrop-blur-sm">
                  <FaPlay aria-hidden="true" className="ml-1" />
                </span>
              </button>
            )
          )}

          {ehGif && <span className="absolute bottom-2 left-2 rounded bg-black/60 px-1.5 py-0.5 text-[11px] font-black text-white">GIF</span>}
          {!ehGif && midia?.duracao ? (
            <span className="absolute bottom-2 right-2 rounded bg-black/60 px-1.5 py-0.5 text-[11px] font-bold text-white">{duracaoTexto(midia.duracao)}</span>
          ) : null}
        </>
      )}
    </div>
  );
}
