import { useEffect, useRef, useState } from 'react';
import { FaMagnifyingGlass, FaMusic, FaPause, FaPlay } from 'react-icons/fa6';
import Modal from './Modal';
import { assumirTocador, buscarMusicas } from '../lib/deezer';

// Escolher a música da publicação (Deezer): busca por nome ou artista, ouve o trecho e toca
// na linha para escolher. Sem busca, mostra as mais tocadas agora.
export default function SeletorMusica({ aberto, onFechar, onEscolher }) {
  const [termo, setTermo] = useState('');
  const [musicas, setMusicas] = useState([]);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState('');
  const [ouvindo, setOuvindo] = useState(null); // id da música tocando o trecho
  const audio = useRef(null);

  useEffect(() => {
    if (!aberto) return undefined;
    let ativo = true;
    const espera = setTimeout(
      () => {
        setCarregando(true);
        setErro('');
        buscarMusicas(termo)
          .then((lista) => ativo && setMusicas(lista))
          .catch((e) => ativo && setErro(e.message))
          .finally(() => ativo && setCarregando(false));
      },
      termo ? 450 : 0
    );
    return () => {
      ativo = false;
      clearTimeout(espera);
    };
  }, [aberto, termo]);

  // Fechou: para o trecho.
  useEffect(() => {
    if (!aberto) {
      audio.current?.pause();
      setOuvindo(null);
    }
  }, [aberto]);

  const ouvir = (m) => {
    const el = audio.current;
    if (ouvindo === m.id) {
      el.pause();
      return;
    }
    el.src = m.previa;
    assumirTocador(el);
    el.play().then(() => setOuvindo(m.id)).catch(() => setErro('Não foi possível tocar este trecho.'));
  };

  const escolher = (m) => {
    audio.current?.pause();
    onEscolher(m);
    onFechar();
  };

  return (
    <Modal isOpen={aberto} onClose={onFechar} title="Adicionar música">
      <audio ref={audio} onPause={() => setOuvindo(null)} onEnded={() => setOuvindo(null)} />
      <div className="relative">
        <FaMagnifyingGlass aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-foreground-muted" />
        <label htmlFor="busca-musica" className="sr-only">Buscar música</label>
        <input
          id="busca-musica"
          type="search"
          value={termo}
          onChange={(e) => setTermo(e.target.value)}
          placeholder="Buscar música ou artista"
          autoComplete="off"
          className="h-11 w-full rounded-xl border border-border bg-background pl-9 pr-3 text-[16px] text-foreground placeholder:text-foreground-muted/70 focus:border-primary focus:outline-none"
        />
      </div>
      <p className="mt-2 text-xs text-foreground-muted">
        {termo.trim() ? 'Resultados do Deezer' : 'As mais tocadas no Deezer agora'} · cada música toca um trecho de 30 s
      </p>

      {erro && <p role="alert" className="mt-3 text-sm font-semibold text-danger-text">{erro}</p>}

      <ul className="mt-2 max-h-[55vh] space-y-1 overflow-y-auto" aria-busy={carregando}>
        {carregando && !musicas.length
          ? Array.from({ length: 6 }, (_, i) => (
              <li key={i} aria-hidden="true" className="flex items-center gap-3 p-2">
                <span className="h-12 w-12 animate-pulse rounded-lg bg-foreground/10" />
                <span className="h-4 flex-1 animate-pulse rounded bg-foreground/10" />
              </li>
            ))
          : musicas.map((m) => (
              <li key={m.id} className="flex items-center gap-2 rounded-xl hover:bg-foreground/5">
                <button
                  type="button"
                  onClick={() => ouvir(m)}
                  aria-label={ouvindo === m.id ? `Pausar o trecho de ${m.titulo}` : `Ouvir o trecho de ${m.titulo}`}
                  className="relative ml-1 h-12 w-12 shrink-0 cursor-pointer overflow-hidden rounded-lg bg-foreground/10"
                >
                  {m.capa ? (
                    <img src={m.capa} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                  ) : (
                    <FaMusic aria-hidden="true" className="absolute inset-0 m-auto text-foreground-muted" />
                  )}
                  <span className="absolute inset-0 flex items-center justify-center bg-black/35 text-white">
                    {ouvindo === m.id ? <FaPause aria-hidden="true" /> : <FaPlay aria-hidden="true" className="translate-x-px" />}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => escolher(m)}
                  className="min-w-0 flex-1 cursor-pointer py-2 pr-2 text-left"
                >
                  <span className="block truncate text-sm font-bold text-foreground">{m.titulo}</span>
                  <span className="block truncate text-xs text-foreground-muted">{m.artista}</span>
                </button>
                <button
                  type="button"
                  onClick={() => escolher(m)}
                  aria-label={`Usar ${m.titulo}`}
                  className="mr-1 shrink-0 cursor-pointer rounded-full bg-primary-dark px-3 py-1 text-xs font-bold text-white dark:text-slate-950"
                >
                  Usar
                </button>
              </li>
            ))}
        {!carregando && !erro && !musicas.length && <li className="p-3 text-center text-sm text-foreground-muted">Nenhuma música encontrada.</li>}
      </ul>
    </Modal>
  );
}
