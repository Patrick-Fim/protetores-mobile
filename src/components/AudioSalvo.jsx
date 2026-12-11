import { useEffect, useRef, useState } from 'react';
import { FaPause, FaPlay, FaTriangleExclamation } from 'react-icons/fa6';
import { carregarMidia, duracaoTexto } from '../lib/midias';

const VELOCIDADES = [1, 1.5, 2];

// Mensagem de áudio: play/pausa, barra de progresso (toque para pular), tempo e velocidade.
// O arquivo só é baixado no primeiro play (e fica guardado no aparelho, ver midias.js).
// midia: { id, tipo: 'audio', duracao }
export default function AudioSalvo({ midia, minha = false }) {
  const audio = useRef(null);
  const [estado, setEstado] = useState('parado'); // parado | baixando | tocando | pausado | erro
  const [tempo, setTempo] = useState(0);
  const [velocidade, setVelocidade] = useState(1);
  // O WebM gravado no navegador não traz a duração: usamos a guardada na mensagem.
  const [duracao, setDuracao] = useState(midia?.duracao || 0);

  useEffect(() => () => audio.current?.pause(), []);

  const alternar = async (e) => {
    e.stopPropagation();
    if (estado === 'baixando') return;
    if (estado === 'tocando') {
      audio.current.pause();
      return;
    }
    try {
      if (!audio.current.src) {
        setEstado('baixando');
        audio.current.src = await carregarMidia(midia.id);
      }
      audio.current.playbackRate = velocidade;
      await audio.current.play();
    } catch {
      setEstado('erro');
    }
  };

  const pular = (e) => {
    e.stopPropagation();
    const el = audio.current;
    if (!el?.src || !duracao) return;
    const r = e.currentTarget.getBoundingClientRect();
    const fracao = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    el.currentTime = fracao * duracao;
    setTempo(el.currentTime);
  };

  const trocarVelocidade = (e) => {
    e.stopPropagation();
    const proxima = VELOCIDADES[(VELOCIDADES.indexOf(velocidade) + 1) % VELOCIDADES.length];
    setVelocidade(proxima);
    if (audio.current) audio.current.playbackRate = proxima;
  };

  const progresso = duracao ? Math.min(1, tempo / duracao) : 0;
  const corBarra = minha ? 'bg-white/35' : 'bg-foreground/15';
  const corPreenchida = minha ? 'bg-white' : 'bg-primary';
  const tocandoOuPausado = estado === 'tocando' || estado === 'pausado';

  return (
    <div className="flex w-56 max-w-full items-center gap-2.5 py-0.5 pr-4">
      <audio
        ref={audio}
        preload="none"
        onPlay={() => setEstado('tocando')}
        onPause={() => setEstado((s) => (s === 'erro' ? s : 'pausado'))}
        onEnded={() => {
          setEstado('parado');
          setTempo(0);
          if (audio.current) audio.current.currentTime = 0;
        }}
        onTimeUpdate={(e) => setTempo(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => Number.isFinite(e.currentTarget.duration) && e.currentTarget.duration > 0 && setDuracao(e.currentTarget.duration)}
        onError={() => audio.current?.src && setEstado('erro')}
      />

      <button
        type="button"
        onClick={alternar}
        aria-label={estado === 'tocando' ? 'Pausar áudio' : 'Ouvir áudio'}
        className={`flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-sm ${
          minha ? 'bg-white/25 text-current' : 'bg-primary/15 text-primary-text'
        }`}
      >
        {estado === 'baixando' ? (
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
        ) : estado === 'erro' ? (
          <FaTriangleExclamation aria-hidden="true" />
        ) : estado === 'tocando' ? (
          <FaPause aria-hidden="true" />
        ) : (
          <FaPlay aria-hidden="true" className="translate-x-px" />
        )}
      </button>

      <div className="min-w-0 flex-1">
        <div
          role="slider"
          tabIndex={-1}
          aria-label="Posição do áudio"
          aria-valuemin={0}
          aria-valuemax={Math.round(duracao)}
          aria-valuenow={Math.round(tempo)}
          onClick={pular}
          className="flex h-5 cursor-pointer items-center"
        >
          <div className={`relative h-1 w-full rounded-full ${corBarra}`}>
            <div className={`absolute inset-y-0 left-0 rounded-full ${corPreenchida}`} style={{ width: `${progresso * 100}%` }} />
            <span
              className={`absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full ${corPreenchida}`}
              style={{ left: `${progresso * 100}%` }}
            />
          </div>
        </div>
        <div className="flex items-center justify-between text-[11px] opacity-80">
          <span>{estado === 'erro' ? 'Não foi possível tocar' : duracaoTexto(tocandoOuPausado ? tempo : duracao)}</span>
          {tocandoOuPausado && (
            <button type="button" onClick={trocarVelocidade} aria-label={`Velocidade ${velocidade}x`} className="cursor-pointer rounded-full px-1.5 font-bold">
              {String(velocidade).replace('.', ',')}x
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
