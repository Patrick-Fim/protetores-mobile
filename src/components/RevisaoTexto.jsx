import { useEffect, useState } from 'react';
import { FaSpellCheck, FaCircleCheck, FaXmark, FaRotateRight } from 'react-icons/fa6';
import { aplicarSugestao, revisarTexto } from '../lib/revisao';

const ESPERA_MS = 1200; // revisa quando a pessoa para de digitar

// Revisão automática do texto: mostra os erros e aplica a sugestão tocada.
export default function RevisaoTexto({ texto, onCorrigir }) {
  const [problemas, setProblemas] = useState([]);
  const [estado, setEstado] = useState('ocioso'); // ocioso | revisando | ok | erro
  const [erro, setErro] = useState('');
  const [ignorados, setIgnorados] = useState([]);
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    const conteudo = texto.trim();
    if (conteudo.length < 4) {
      setProblemas([]);
      setEstado('ocioso');
      return undefined;
    }
    const controle = new AbortController();
    const timer = setTimeout(async () => {
      setEstado('revisando');
      try {
        const lista = await revisarTexto(texto, { signal: controle.signal });
        setProblemas(lista);
        setEstado('ok');
      } catch (falha) {
        if (falha.name === 'AbortError') return;
        setErro(falha.message);
        setEstado('erro');
      }
    }, ESPERA_MS);
    return () => {
      clearTimeout(timer);
      controle.abort();
    };
  }, [texto, tentativa]);

  const visiveis = problemas.filter((p) => !ignorados.includes(`${p.trecho}|${p.mensagem}`));

  const corrigir = (problema, sugestao) => {
    // Ajusta a posição dos outros erros e corrige na hora, sem esperar nova revisão.
    const diferenca = sugestao.length - problema.tamanho;
    setProblemas((lista) =>
      lista
        .filter((p) => p !== problema)
        .map((p) => (p.inicio > problema.inicio ? { ...p, inicio: p.inicio + diferenca } : p))
    );
    onCorrigir(aplicarSugestao(texto, problema, sugestao));
  };

  if (estado === 'ocioso') return null;

  if (estado === 'erro') {
    return (
      <p className="mt-2 flex items-center gap-2 text-xs text-foreground-muted">
        <FaSpellCheck aria-hidden="true" /> {erro}
        <button type="button" onClick={() => setTentativa((t) => t + 1)} className="flex items-center gap-1 font-bold text-primary-text">
          <FaRotateRight aria-hidden="true" /> Tentar novamente
        </button>
      </p>
    );
  }

  if (estado === 'revisando' && visiveis.length === 0) {
    return (
      <p className="mt-2 flex items-center gap-1.5 text-xs text-foreground-muted" aria-live="polite">
        <FaSpellCheck aria-hidden="true" className="animate-pulse" /> Revisando...
      </p>
    );
  }

  if (visiveis.length === 0) {
    return (
      <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-accent-text" aria-live="polite">
        <FaCircleCheck aria-hidden="true" /> Nenhum erro encontrado
      </p>
    );
  }

  return (
    <section aria-label="Sugestões de correção" aria-live="polite" className="mt-2 space-y-2">
      <p className="flex items-center gap-1.5 text-xs font-bold text-amber-600 dark:text-amber-400">
        <FaSpellCheck aria-hidden="true" />
        {visiveis.length === 1 ? '1 sugestão de correção' : `${visiveis.length} sugestões de correção`}
      </p>
      <ul className="space-y-2">
        {visiveis.map((p) => (
          <li key={`${p.inicio}-${p.trecho}`} className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2">
            <div className="flex items-start gap-2">
              <p className="min-w-0 flex-1 text-sm">
                <span className="font-bold text-ring-fire line-through decoration-2">{p.trecho}</span>
                <span className="ml-1.5 text-xs text-foreground-muted">{p.mensagem}</span>
              </p>
              <button
                type="button"
                onClick={() => setIgnorados((l) => [...l, `${p.trecho}|${p.mensagem}`])}
                aria-label={`Ignorar sugestão para "${p.trecho}"`}
                className="shrink-0 rounded-full p-1 text-foreground-muted"
              >
                <FaXmark aria-hidden="true" />
              </button>
            </div>
            {p.sugestoes.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {p.sugestoes.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => corrigir(p, s)}
                    className="rounded-full bg-accent-text px-3 py-1 text-xs font-bold text-white active:scale-95 dark:text-slate-950"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
