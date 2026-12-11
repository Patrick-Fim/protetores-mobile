import { useEffect, useRef, useState } from 'react';
import { FaMusic, FaPause, FaPlay, FaTriangleExclamation, FaArrowUpRightFromSquare } from 'react-icons/fa6';
import { assumirTocador, linkNoDeezer, previaDaMusica } from '../lib/deezer';

// Música da publicação: capa, nome, artista e o trecho de 30 s do Deezer (toca ao tocar no play).
// "Ouvir no Deezer" abre a música inteira no app ou no site do Deezer.
export default function MusicaPost({ musica, className = '' }) {
  const audio = useRef(null);
  const [estado, setEstado] = useState('parado'); // parado | carregando | tocando | erro
  const [progresso, setProgresso] = useState(0);

  useEffect(() => () => audio.current?.pause(), []);

  if (!musica?.id) return null;

  const alternar = async (e) => {
    e.stopPropagation();
    const el = audio.current;
    if (estado === 'carregando') return;
    if (estado === 'tocando') return el.pause();
    try {
      setEstado('carregando');
      if (!el.src) el.src = await previaDaMusica(musica.id);
      assumirTocador(el);
      await el.play();
    } catch {
      // O link do trecho pode ter expirado: busca de novo uma vez.
      try {
        el.src = await previaDaMusica(musica.id);
        assumirTocador(el);
        await el.play();
      } catch {
        setEstado('erro');
      }
    }
  };

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className={`mt-2.5 flex items-center gap-3 overflow-hidden rounded-2xl border border-border bg-foreground/[0.03] p-2 ${className}`}
    >
      <audio
        ref={audio}
        preload="none"
        onPlay={() => setEstado('tocando')}
        onPause={() => setEstado((s) => (s === 'erro' ? s : 'parado'))}
        onEnded={() => setProgresso(0)}
        onTimeUpdate={(e) => setProgresso(e.currentTarget.duration ? e.currentTarget.currentTime / e.currentTarget.duration : 0)}
      />
      <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-foreground/10">
        {musica.capa ? (
          <img src={musica.capa} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
        ) : (
          <FaMusic aria-hidden="true" className="absolute inset-0 m-auto text-xl text-foreground-muted" />
        )}
        <button
          type="button"
          onClick={alternar}
          aria-label={estado === 'tocando' ? `Pausar ${musica.titulo}` : `Ouvir ${musica.titulo}`}
          className="absolute inset-0 flex cursor-pointer items-center justify-center bg-black/35 text-lg text-white"
        >
          {estado === 'carregando' ? (
            <span className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
          ) : estado === 'erro' ? (
            <FaTriangleExclamation aria-hidden="true" />
          ) : estado === 'tocando' ? (
            <FaPause aria-hidden="true" />
          ) : (
            <FaPlay aria-hidden="true" className="translate-x-px" />
          )}
        </button>
      </div>

      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 truncate text-sm font-bold text-foreground">
          <FaMusic aria-hidden="true" className={`shrink-0 text-xs text-primary-text ${estado === 'tocando' ? 'animate-pulse' : ''}`} />
          <span className="truncate">{musica.titulo}</span>
        </p>
        <p className="truncate text-xs text-foreground-muted">{musica.artista}</p>
        <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-foreground/10">
          <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${progresso * 100}%` }} />
        </div>
        <p className="mt-1 flex items-center justify-between gap-2 text-[10px] text-foreground-muted">
          <span>{estado === 'erro' ? 'Não foi possível tocar agora' : 'Trecho de 30 s · Deezer'}</span>
          <a
            href={linkNoDeezer(musica.id)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="inline-flex items-center gap-1 font-bold text-primary-text"
          >
            Ouvir no Deezer <FaArrowUpRightFromSquare aria-hidden="true" className="text-[9px]" />
          </a>
        </p>
      </div>
    </div>
  );
}
