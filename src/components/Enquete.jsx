import { useState } from 'react';
import { FaCheck } from 'react-icons/fa6';
import { votarEnquete } from '../lib/feed';
import { useAuth } from '../context/AuthContext';

// Enquete de uma publicação: toque numa opção para votar (toque de novo para tirar o voto).
// Depois de votar (ou para o autor), mostra a porcentagem de cada opção.
export default function Enquete({ post, onErro }) {
  const { usuario } = useAuth();
  const { opcoes = [], votos = {} } = post.enquete || {};
  const [enviando, setEnviando] = useState(false);

  const meuVoto = usuario ? votos[usuario.uid] : undefined;
  const total = Object.keys(votos).length;
  const contagem = opcoes.map((_, i) => Object.values(votos).filter((v) => v === i).length);
  const mostrarResultado = meuVoto !== undefined || usuario?.uid === post.autorUid || !usuario;

  const votar = async (e, indice) => {
    e.stopPropagation();
    if (!usuario) return onErro?.('Entre para votar na enquete.');
    if (enviando) return;
    try {
      setEnviando(true);
      await votarEnquete(post, meuVoto === indice ? null : indice);
    } catch (erro) {
      onErro?.(erro.message);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="mt-2.5 space-y-1.5" onClick={(e) => e.stopPropagation()}>
      {opcoes.map((opcao, i) => {
        const pct = total ? Math.round((contagem[i] / total) * 100) : 0;
        const minha = meuVoto === i;
        return (
          <button
            key={i}
            type="button"
            onClick={(e) => votar(e, i)}
            disabled={enviando}
            aria-pressed={minha}
            className={`relative flex w-full cursor-pointer items-center gap-2 overflow-hidden rounded-xl border px-3 py-2 text-left text-sm font-semibold transition active:scale-[0.99] ${
              minha ? 'border-primary text-foreground' : 'border-border text-foreground'
            }`}
          >
            {mostrarResultado && (
              <span
                aria-hidden="true"
                className={`absolute inset-y-0 left-0 transition-[width] duration-500 ${minha ? 'bg-primary/25' : 'bg-foreground/8'}`}
                style={{ width: `${pct}%` }}
              />
            )}
            <span className="relative flex-1">{opcao}</span>
            {minha && <FaCheck aria-label="Seu voto" className="relative text-primary-text" />}
            {mostrarResultado && <span className="relative text-xs font-black text-foreground-muted">{pct}%</span>}
          </button>
        );
      })}
      <p className="text-xs text-foreground-muted">
        {total} {total === 1 ? 'voto' : 'votos'}
        {meuVoto !== undefined && ' · toque no seu voto para desfazer'}
      </p>
    </div>
  );
}
