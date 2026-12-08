import { forwardRef, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { FaSpellCheck, FaCircleCheck, FaRotateRight, FaXmark } from 'react-icons/fa6';
import { aplicarSugestao, revisarTexto } from '../lib/revisao';

const ESPERA_MS = 1200; // revisa quando a pessoa para de digitar

// Revisão automática (LanguageTool): guarda os erros do texto atual.
function useRevisao(texto) {
  const [problemas, setProblemas] = useState([]);
  const [estado, setEstado] = useState('ocioso'); // ocioso | revisando | ok | erro
  const [erro, setErro] = useState('');
  const [ignorados, setIgnorados] = useState([]);
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    if (texto.trim().length < 4) {
      setProblemas([]);
      setEstado('ocioso');
      return undefined;
    }
    // Enquanto digita, some com sublinhados que já não batem com o texto.
    setProblemas((lista) => lista.filter((p) => texto.slice(p.inicio, p.inicio + p.tamanho) === p.trecho));
    const controle = new AbortController();
    const timer = setTimeout(async () => {
      setEstado('revisando');
      try {
        setProblemas(await revisarTexto(texto, { signal: controle.signal }));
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

  const chave = (p) => `${p.trecho}|${p.mensagem}`;
  const visiveis = problemas.filter((p) => !ignorados.includes(chave(p)));

  // Corrige na hora e ajusta a posição dos outros erros, sem esperar nova revisão.
  const corrigir = useCallback(
    (problema, sugestao) => {
      const diferenca = sugestao.length - problema.tamanho;
      setProblemas((lista) =>
        lista.filter((p) => p !== problema).map((p) => (p.inicio > problema.inicio ? { ...p, inicio: p.inicio + diferenca } : p))
      );
      return aplicarSugestao(texto, problema, sugestao);
    },
    [texto]
  );

  return {
    problemas: visiveis,
    estado,
    erro,
    corrigir,
    ignorar: (p) => setIgnorados((l) => [...l, chave(p)]),
    tentarDeNovo: () => setTentativa((t) => t + 1),
  };
}

// Quebra o texto em pedaços normais e pedaços com erro (para sublinhar).
function pedacos(texto, problemas) {
  const ordenados = [...problemas].sort((a, b) => a.inicio - b.inicio);
  const lista = [];
  let pos = 0;
  ordenados.forEach((p) => {
    if (p.inicio < pos) return; // erros sobrepostos: fica o primeiro
    if (p.inicio > pos) lista.push({ texto: texto.slice(pos, p.inicio) });
    lista.push({ texto: texto.slice(p.inicio, p.inicio + p.tamanho), problema: p });
    pos = p.inicio + p.tamanho;
  });
  lista.push({ texto: texto.slice(pos) });
  return lista;
}

// Campo de texto com corretor: os erros ficam sublinhados em ondinha dentro do próprio texto
// (vermelho = ortografia, amarelo = acento/gramática). Tocar na palavra abre as correções.
// className: fonte e espaçamento do texto (vale para o campo e para o sublinhado, que ficam alinhados).
// caixaClassName: borda/fundo da caixa em volta. balaoAcima: abre as correções acima da palavra
// (para campos no rodapé da tela). antes/depois: botões dentro da caixa, à esquerda e à direita
// do texto (como no chat). aoLado: algo fora da caixa, à direita (ex.: botão de enviar).
const CampoRevisado = forwardRef(function CampoRevisado(
  { value, onChange, className = '', caixaClassName = '', alturaMaxima, balaoAcima = false, onFocus, antes = null, depois = null, aoLado = null, ...props },
  refExterna
) {
  const { problemas, estado, erro, corrigir, ignorar, tentarDeNovo } = useRevisao(value);
  const caixa = useRef(null);
  const campo = useRef(null);
  const fundo = useRef(null);
  const [aberto, setAberto] = useState(null); // { problema, top, left }
  const cursorPendente = useRef(null);

  const definirRef = (el) => {
    campo.current = el;
    if (typeof refExterna === 'function') refExterna(el);
    else if (refExterna) refExterna.current = el;
  };

  // O campo cresce com o texto (até alturaMaxima); o sublinhado acompanha a rolagem.
  useLayoutEffect(() => {
    const el = campo.current;
    if (!el) return;
    // Para medir, a altura do campo volta a "auto" por um instante. Se a caixa em volta
    // encolhesse junto, a página ficaria mais curta e a tela pularia a cada letra digitada.
    // Então a caixa segura a altura atual enquanto mede.
    const envoltorio = el.parentElement;
    if (envoltorio) envoltorio.style.minHeight = `${envoltorio.offsetHeight}px`;
    el.style.height = 'auto';
    const altura = alturaMaxima ? Math.min(el.scrollHeight, alturaMaxima) : el.scrollHeight;
    el.style.height = `${altura}px`;
    if (envoltorio) envoltorio.style.minHeight = '';
    if (fundo.current) fundo.current.scrollTop = el.scrollTop;
    // Depois de uma correção, o cursor fica logo após a palavra corrigida.
    if (cursorPendente.current !== null) {
      el.focus();
      el.setSelectionRange(cursorPendente.current, cursorPendente.current);
      cursorPendente.current = null;
    }
  }, [value, alturaMaxima]);

  // Fecha o balão ao mudar o texto ou tocar fora.
  useEffect(() => setAberto(null), [value]);
  useEffect(() => {
    if (!aberto) return undefined;
    const fora = (e) => !caixa.current?.contains(e.target) && setAberto(null);
    document.addEventListener('pointerdown', fora);
    return () => document.removeEventListener('pointerdown', fora);
  }, [aberto]);

  // Tocou dentro de uma palavra sublinhada? Abre as correções logo abaixo dela.
  const verificarToque = () => {
    const el = campo.current;
    if (!el || el.selectionStart !== el.selectionEnd) return;
    const pos = el.selectionStart;
    const indice = problemas.findIndex((p) => pos >= p.inicio && pos <= p.inicio + p.tamanho);
    if (indice < 0) return setAberto(null);
    const marca = fundo.current?.querySelector(`[data-erro="${problemas[indice].inicio}"]`);
    if (!marca || !caixa.current) return;
    const rCaixa = caixa.current.getBoundingClientRect();
    const rMarca = marca.getBoundingClientRect();
    const largura = Math.min(280, rCaixa.width);
    setAberto({
      problema: problemas[indice],
      top: balaoAcima ? rMarca.top - rCaixa.top - 6 : rMarca.bottom - rCaixa.top + 6,
      left: Math.max(0, Math.min(rMarca.left - rCaixa.left, rCaixa.width - largura)),
      largura,
    });
  };

  const escolher = (sugestao) => {
    const problema = aberto.problema;
    const novo = corrigir(problema, sugestao);
    cursorPendente.current = problema.inicio + sugestao.length;
    onChange({ target: { value: novo } });
    setAberto(null);
  };

  return (
    <div ref={caixa} className="relative">
      <div className="flex items-end gap-2">
      <div className={`relative flex min-w-0 flex-1 items-end ${caixaClassName}`}>
        {antes}
        <div className="relative min-w-0 flex-1">
        {/* Cópia invisível do texto, só para desenhar os sublinhados no lugar certo. */}
        <div
          ref={fundo}
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 overflow-hidden whitespace-pre-wrap break-words text-transparent ${className}`}
        >
          {pedacos(value, problemas).map((p, i) =>
            p.problema ? (
              <span
                key={i}
                data-erro={p.problema.inicio}
                className={`underline decoration-wavy decoration-2 underline-offset-[3px] ${
                  p.problema.tipo === 'ortografia' ? 'decoration-red-500' : 'decoration-amber-500'
                } ${aberto?.problema === p.problema ? 'rounded bg-red-500/15' : ''}`}
              >
                {p.texto}
              </span>
            ) : (
              <span key={i}>{p.texto}</span>
            )
          )}
          {'​'}
        </div>

        <textarea
          ref={definirRef}
          value={value}
          onChange={onChange}
          onClick={verificarToque}
          onKeyUp={(e) => ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key) && verificarToque()}
          onScroll={(e) => fundo.current && (fundo.current.scrollTop = e.currentTarget.scrollTop)}
          onFocus={onFocus}
          lang="pt-BR"
          spellCheck={false}
          autoCorrect="on"
          autoCapitalize="sentences"
          className={`relative block w-full resize-none bg-transparent focus:outline-none ${className}`}
          {...props}
        />
        </div>
        {depois}
      </div>
      {aoLado}
      </div>

      {/* Balão com as correções da palavra tocada */}
      {aberto && (
        <div
          role="dialog"
          aria-label={`Correções para "${aberto.problema.trecho}"`}
          style={{ top: aberto.top, left: aberto.left, width: aberto.largura, transform: balaoAcima ? 'translateY(-100%)' : undefined }}
          className="absolute z-30 rounded-2xl border border-border bg-card p-2.5 shadow-2xl animate-scaleUp"
        >
          <div className="flex items-start gap-2">
            <p className="min-w-0 flex-1 text-xs text-foreground-muted">
              <span className={`font-bold ${aberto.problema.tipo === 'ortografia' ? 'text-red-500' : 'text-amber-600 dark:text-amber-400'}`}>
                {aberto.problema.tipo === 'ortografia' ? 'Ortografia' : 'Revisão'}
              </span>{' '}
              · {aberto.problema.mensagem}
            </p>
            <button type="button" onClick={() => setAberto(null)} aria-label="Fechar correções" className="cursor-pointer p-0.5 text-foreground-muted">
              <FaXmark aria-hidden="true" />
            </button>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {aberto.problema.sugestoes.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => escolher(s)}
                className="cursor-pointer rounded-full bg-accent-text px-3 py-1.5 text-sm font-bold text-white active:scale-95 dark:text-slate-950"
              >
                {s}
              </button>
            ))}
            {aberto.problema.sugestoes.length === 0 && <span className="text-xs text-foreground-muted">Sem sugestões.</span>}
          </div>
          <button
            type="button"
            onClick={() => {
              ignorar(aberto.problema);
              setAberto(null);
            }}
            className="mt-2 cursor-pointer text-xs font-semibold text-foreground-muted underline-offset-2 hover:underline"
          >
            Ignorar
          </button>
        </div>
      )}

      {/* Situação da revisão, discreta */}
      {estado === 'erro' ? (
        <p className="mt-1 flex items-center gap-2 text-[11px] text-foreground-muted">
          <FaSpellCheck aria-hidden="true" /> {erro}
          <button type="button" onClick={tentarDeNovo} className="flex cursor-pointer items-center gap-1 font-bold text-primary-text">
            <FaRotateRight aria-hidden="true" /> Tentar novamente
          </button>
        </p>
      ) : problemas.length > 0 ? (
        <p className="mt-1 flex items-center gap-1.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400" aria-live="polite">
          <FaSpellCheck aria-hidden="true" />
          {problemas.length === 1 ? '1 palavra para revisar' : `${problemas.length} palavras para revisar`} · toque no sublinhado
        </p>
      ) : estado === 'revisando' ? (
        <p className="mt-1 flex items-center gap-1.5 text-[11px] text-foreground-muted" aria-live="polite">
          <FaSpellCheck aria-hidden="true" className="animate-pulse" /> Revisando...
        </p>
      ) : estado === 'ok' ? (
        <p className="mt-1 flex items-center gap-1.5 text-[11px] font-semibold text-accent-text" aria-live="polite">
          <FaCircleCheck aria-hidden="true" /> Nenhum erro encontrado
        </p>
      ) : null}
    </div>
  );
});

export default CampoRevisado;
