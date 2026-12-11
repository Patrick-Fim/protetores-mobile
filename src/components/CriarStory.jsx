import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FaXmark, FaImage, FaMusic, FaWandMagicSparkles, FaPalette, FaTrash, FaChevronRight, FaFont, FaCheck } from 'react-icons/fa6';
import Avatar from './Avatar';
import SeletorMusica from './SeletorMusica';
import { FigurinhaMusica, PalcoStory, TextoStory, estiloDoTexto, tamanhoTexto } from './PecasStory';
import { PROPORCOES, useEscolherERecortar } from './RecortarImagem';
import { useAuth } from '../context/AuthContext';
import { raizPortal } from '../lib/portal';
import { useVoltarAndroid } from '../lib/rotas';
import { comprimirImagem } from '../lib/imagens';
import { assumirTocador } from '../lib/deezer';
import { FILTROS, aplicarFiltro, filtroPorId, idSvgFiltro, valoresSvg } from '../lib/filtrosStory';
import { CORES_TEXTO, ESTILOS_TEXTO, FUNDOS_STORY, LIMITE_LEGENDA, publicarStory } from '../lib/stories';

const limitar = (v, min, max) => Math.min(max, Math.max(min, v));
// Altura do palco na criação: a tela menos a barra de baixo.
const ALTURA_PALCO = 'calc(100dvh - var(--ion-safe-area-top) - var(--ion-safe-area-bottom) - 5.25rem)';

// Filtros SVG usados na prévia (as mesmas matrizes gravadas na foto ao publicar).
function DefinicoesFiltros() {
  return (
    <svg aria-hidden="true" width="0" height="0" className="absolute">
      {FILTROS.map((f) => (
        <filter key={f.id} id={idSvgFiltro(f.id)} colorInterpolationFilters="sRGB">
          <feColorMatrix type="matrix" values={valoresSvg(f.matriz)} />
        </filter>
      ))}
    </svg>
  );
}
const cssFiltro = (id) => (id === 'normal' ? undefined : `url(#${idSvgFiltro(id)})`);

function BotaoFerramenta({ Icon, rotulo, ativo, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={rotulo}
      aria-pressed={ativo}
      className="group flex cursor-pointer items-center justify-end gap-2"
    >
      <span className="rounded-full bg-black/40 px-2 py-0.5 text-xs font-bold opacity-0 transition group-hover:opacity-100">{rotulo}</span>
      <span className={`flex h-11 w-11 items-center justify-center rounded-full text-lg shadow-lg backdrop-blur-md transition active:scale-90 ${ativo ? 'bg-white text-slate-900' : 'bg-black/35 text-white'}`}>
        <Icon aria-hidden="true" />
      </span>
    </button>
  );
}

// Criar story em tela cheia: foto (com filtros trocados deslizando o dedo), texto que se arrasta
// e muda de estilo e cor, figurinha de música do Deezer e lixeira para tirar o que não quiser.
export default function CriarStory({ onFechar, onErro, onPublicado }) {
  const { perfil } = useAuth();
  const [imagem, setImagem] = useState(null);
  const [filtro, setFiltro] = useState('normal');
  const [nomeFiltro, setNomeFiltro] = useState(null); // aparece grande ao trocar de filtro
  const [fundo, setFundo] = useState(0);
  const [texto, setTexto] = useState('');
  const [rascunho, setRascunho] = useState('');
  const [estilo, setEstilo] = useState(2);
  const [cor, setCor] = useState(0);
  const [textoPos, setTextoPos] = useState({ x: 50, y: 50 });
  const [editando, setEditando] = useState(false);
  const [musica, setMusica] = useState(null);
  const [musicaPos, setMusicaPos] = useState({ x: 50, y: 30 });
  const [tocando, setTocando] = useState(false);
  const [escolhendoMusica, setEscolhendoMusica] = useState(false);
  const [mostrarFiltros, setMostrarFiltros] = useState(false);
  const [arrastando, setArrastando] = useState(null);
  const [sobreLixo, setSobreLixo] = useState(false);
  const [enviando, setEnviando] = useState(false);

  const palco = useRef(null);
  const audio = useRef(null);
  const arrasto = useRef(null);
  const deslize = useRef(null);
  const campo = useRef(null);
  const timerNome = useRef(null);

  const vazio = !imagem && !texto && !musica;

  // ---- Foto ----
  const escolher = useCallback(
    async (arquivo) => {
      try {
        setImagem(await comprimirImagem(arquivo, 'chat'));
        setFiltro('normal');
        setEstilo((e) => (e === 2 && !texto ? 0 : e));
        setTextoPos((p) => (p.x === 50 && p.y === 50 ? { x: 50, y: 78 } : p));
      } catch (erro) {
        onErro?.(erro.message);
      }
    },
    [onErro, texto]
  );
  const [abrirFoto, janelaRecorte] = useEscolherERecortar(escolher, onErro, {
    proporcoes: [PROPORCOES.story, PROPORCOES.original],
  });

  const trocarFiltro = (id) => {
    setFiltro(id);
    setNomeFiltro(filtroPorId(id).nome);
    clearTimeout(timerNome.current);
    timerNome.current = setTimeout(() => setNomeFiltro(null), 900);
  };
  const filtroVizinho = (passo) => {
    const i = FILTROS.findIndex((f) => f.id === filtro);
    trocarFiltro(FILTROS[(i + passo + FILTROS.length) % FILTROS.length].id);
  };

  // ---- Texto ----
  const abrirEditor = () => {
    setRascunho(texto);
    setEditando(true);
  };
  const concluirTexto = useCallback(() => {
    setTexto(rascunho.trim() ? rascunho.slice(0, LIMITE_LEGENDA) : '');
    setEditando(false);
  }, [rascunho]);

  useEffect(() => {
    if (!editando) return;
    const el = campo.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, [editando]);
  useEffect(() => {
    const el = campo.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [rascunho, estilo, editando]);

  // ---- Música ----
  const escolherMusica = (m) => {
    setMusica(m);
    setEscolhendoMusica(false);
    const el = audio.current;
    if (el && m.previa) {
      // Chamado direto do toque em "Usar": o celular deixa tocar.
      el.src = m.previa;
      el.currentTime = 0;
      assumirTocador(el);
      el.play().catch(() => {});
    }
  };
  const alternarSom = () => {
    const el = audio.current;
    if (!el?.src) return;
    if (el.paused) {
      assumirTocador(el);
      el.play().catch(() => {});
    } else el.pause();
  };
  useEffect(() => {
    const el = audio.current;
    return () => el?.pause();
  }, []);

  // ---- Arrastar texto e música (e soltar na lixeira para tirar) ----
  const iniciarArrasto = (alvo) => (e) => {
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Sem captura: o arrasto segue funcionando enquanto o dedo estiver em cima.
    }
    arrasto.current = { alvo, x: e.clientX, y: e.clientY, pos: alvo === 'texto' ? textoPos : musicaPos, moveu: false, lixo: false };
  };
  const moverArrasto = (e) => {
    const a = arrasto.current;
    if (!a) return;
    const dx = e.clientX - a.x;
    const dy = e.clientY - a.y;
    if (!a.moveu && Math.hypot(dx, dy) < 6) return;
    a.moveu = true;
    setArrastando(a.alvo);
    const r = palco.current.getBoundingClientRect();
    const nova = { x: limitar(a.pos.x + (dx / r.width) * 100, 4, 96), y: limitar(a.pos.y + (dy / r.height) * 100, 4, 96) };
    (a.alvo === 'texto' ? setTextoPos : setMusicaPos)(nova);
    a.lixo = e.clientY > r.bottom - r.height * 0.15 && Math.abs(e.clientX - (r.left + r.width / 2)) < r.width * 0.18;
    setSobreLixo(a.lixo);
  };
  const soltarArrasto = (e) => {
    const a = arrasto.current;
    arrasto.current = null;
    if (!a) return;
    e.stopPropagation();
    if (!a.moveu) {
      if (a.alvo === 'texto') abrirEditor();
      else alternarSom();
    } else if (a.lixo) {
      navigator.vibrate?.(20);
      if (a.alvo === 'texto') {
        setTexto('');
        setRascunho('');
      } else {
        audio.current?.pause();
        setMusica(null);
      }
    }
    setArrastando(null);
    setSobreLixo(false);
  };

  // ---- Deslizar na foto troca o filtro; tocar no vazio abre o texto ----
  const tocarPalco = (e) => {
    deslize.current = { x: e.clientX, y: e.clientY };
  };
  const soltarPalco = (e) => {
    const d = deslize.current;
    deslize.current = null;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (imagem && Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) {
      setMostrarFiltros(false);
      filtroVizinho(dx < 0 ? 1 : -1);
    } else if (Math.hypot(dx, dy) < 8 && !texto && (imagem || musica)) abrirEditor();
  };

  // ---- Fechar e publicar ----
  const fechar = useCallback(() => {
    if (enviando) return;
    if ((imagem || texto || musica) && !window.confirm('Descartar este story?')) return;
    onFechar();
  }, [enviando, imagem, texto, musica, onFechar]);

  useVoltarAndroid(!editando && !escolhendoMusica, fechar, 175);
  useVoltarAndroid(editando, concluirTexto, 176);
  useEffect(() => {
    const tecla = (e) => {
      if (e.key !== 'Escape' || escolhendoMusica) return;
      if (editando) concluirTexto();
      else fechar();
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [editando, escolhendoMusica, concluirTexto, fechar]);

  const publicar = async () => {
    if (vazio || enviando) return;
    try {
      setEnviando(true);
      const foto = imagem ? await aplicarFiltro(imagem, filtro) : null;
      await publicarStory({ imagem: foto, texto, fundo, estilo, cor, textoPos, musica, musicaPos }, perfil);
      audio.current?.pause();
      onPublicado();
    } catch (erro) {
      onErro?.(erro.message);
      setEnviando(false);
    }
  };

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Criar story" className="fixed inset-0 z-[95] flex flex-col bg-black text-white animate-fadeIn select-none">
      <DefinicoesFiltros />
      {janelaRecorte}
      <audio ref={audio} loop preload="none" onPlay={() => setTocando(true)} onPause={() => setTocando(false)} />

      {/* Palco */}
      <div className="flex flex-1 items-start justify-center pt-[var(--ion-safe-area-top)]">
        <PalcoStory
          ref={palco}
          altura={ALTURA_PALCO}
          className={`touch-none rounded-[1.4rem] bg-linear-to-br ${FUNDOS_STORY[fundo]}`}
          onPointerDown={tocarPalco}
          onPointerUp={soltarPalco}
          onPointerCancel={() => (deslize.current = null)}
        >
          {imagem && (
            <img
              src={imagem}
              alt="Foto do story"
              draggable={false}
              className="absolute inset-0 h-full w-full bg-black object-contain transition-[filter] duration-300"
              style={{ filter: cssFiltro(filtro) }}
            />
          )}

          {vazio && !editando && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-8 animate-fadeIn">
              <p className="mb-2 text-center font-display text-[6cqw] font-black drop-shadow">Crie seu story</p>
              {[
                { Icon: FaImage, rotulo: 'Escolher foto', acao: abrirFoto },
                { Icon: FaFont, rotulo: 'Escrever um texto', acao: abrirEditor },
                { Icon: FaMusic, rotulo: 'Colocar uma música', acao: () => setEscolhendoMusica(true) },
              ].map(({ Icon, rotulo, acao }) => (
                <button
                  key={rotulo}
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onPointerUp={(e) => e.stopPropagation()}
                  onClick={acao}
                  className="flex w-full max-w-64 cursor-pointer items-center gap-3 rounded-2xl bg-black/30 px-4 py-3 text-left text-sm font-bold backdrop-blur-md transition active:scale-[.97]"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/20"><Icon aria-hidden="true" /></span>
                  {rotulo}
                </button>
              ))}
            </div>
          )}

          {musica && (
            <FigurinhaMusica
              musica={musica}
              pos={musicaPos}
              tocando={tocando}
              role="button"
              tabIndex={0}
              aria-label={`Música ${musica.titulo}, de ${musica.artista}. Toque para ${tocando ? 'pausar' : 'ouvir'}, arraste para mover ou solte na lixeira para tirar`}
              onKeyDown={(e) => e.key === 'Enter' && alternarSom()}
              onPointerDown={iniciarArrasto('musica')}
              onPointerMove={moverArrasto}
              onPointerUp={soltarArrasto}
              className={`cursor-grab touch-none transition-[scale,opacity] ${arrastando === 'musica' ? (sobreLixo ? 'scale-75 opacity-60' : 'scale-105') : ''}`}
            />
          )}

          {texto && !editando && (
            <TextoStory
              texto={texto}
              estilo={estilo}
              cor={cor}
              pos={textoPos}
              role="button"
              tabIndex={0}
              aria-label="Texto do story. Toque para editar, arraste para mover ou solte na lixeira para tirar"
              onKeyDown={(e) => e.key === 'Enter' && abrirEditor()}
              onPointerDown={iniciarArrasto('texto')}
              onPointerMove={moverArrasto}
              onPointerUp={soltarArrasto}
              className={`cursor-grab touch-none transition-[scale,opacity] ${arrastando === 'texto' ? (sobreLixo ? 'scale-75 opacity-60' : 'scale-105') : ''}`}
            />
          )}

          {nomeFiltro && (
            <p key={nomeFiltro} aria-live="polite" className="pointer-events-none absolute inset-x-0 top-[42%] text-center font-display text-[9cqw] font-black drop-shadow-lg animate-scaleUp">
              {nomeFiltro}
            </p>
          )}

          {/* Lixeira: aparece enquanto arrasta */}
          {arrastando && (
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute bottom-[4%] left-1/2 flex h-14 w-14 -translate-x-1/2 items-center justify-center rounded-full border-2 text-xl transition animate-scaleUp ${
                sobreLixo ? 'scale-125 border-red-500 bg-red-500 text-white' : 'border-white/80 bg-black/40 text-white'
              }`}
            >
              <FaTrash />
            </span>
          )}

          {/* Topo: fechar e ferramentas */}
          {!arrastando && (
            <>
              <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-linear-to-b from-black/40 to-transparent" />
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onPointerUp={(e) => e.stopPropagation()}
                onClick={fechar}
                aria-label="Fechar"
                className="absolute left-3 top-3 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-black/35 text-xl backdrop-blur-md active:scale-90"
              >
                <FaXmark aria-hidden="true" />
              </button>
              <div
                className="absolute right-3 top-3 flex flex-col gap-2.5"
                onPointerDown={(e) => e.stopPropagation()}
                onPointerUp={(e) => e.stopPropagation()}
              >
                <BotaoFerramenta Icon={FaFont} rotulo="Texto" onClick={abrirEditor} />
                <BotaoFerramenta Icon={FaMusic} rotulo={musica ? 'Trocar música' : 'Música'} ativo={Boolean(musica)} onClick={() => setEscolhendoMusica(true)} />
                {imagem ? (
                  <BotaoFerramenta Icon={FaWandMagicSparkles} rotulo="Filtros" ativo={mostrarFiltros} onClick={() => setMostrarFiltros((v) => !v)} />
                ) : (
                  <BotaoFerramenta Icon={FaPalette} rotulo="Cor do fundo" onClick={() => setFundo((f) => (f + 1) % FUNDOS_STORY.length)} />
                )}
              </div>
            </>
          )}

          {/* Faixa de filtros */}
          {imagem && mostrarFiltros && !arrastando && (
            <div
              className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/70 to-transparent pb-3 pt-8 animate-subirMenu"
              onPointerDown={(e) => e.stopPropagation()}
              onPointerUp={(e) => e.stopPropagation()}
            >
              <div className="flex gap-2.5 overflow-x-auto px-3 [scrollbar-width:none]" role="radiogroup" aria-label="Filtros">
                {FILTROS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    role="radio"
                    aria-checked={filtro === f.id}
                    onClick={() => trocarFiltro(f.id)}
                    className="flex shrink-0 cursor-pointer flex-col items-center gap-1"
                  >
                    <span className={`block h-20 w-14 overflow-hidden rounded-xl border-2 transition ${filtro === f.id ? 'scale-105 border-white' : 'border-transparent'}`}>
                      <img src={imagem} alt="" draggable={false} className="h-full w-full object-cover" style={{ filter: cssFiltro(f.id) }} />
                    </span>
                    <span className={`text-[11px] font-bold ${filtro === f.id ? 'text-white' : 'text-white/70'}`}>{f.nome}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </PalcoStory>
      </div>

      {/* Barra de baixo: galeria e publicar */}
      <div className="flex h-[5.25rem] shrink-0 items-center gap-3 px-4 pb-[var(--ion-safe-area-bottom)]">
        <button type="button" onClick={abrirFoto} aria-label={imagem ? 'Trocar foto' : 'Escolher foto da galeria'} className="flex cursor-pointer flex-col items-center gap-1">
          <span className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-xl border-2 border-white/80 bg-white/10">
            {imagem ? <img src={imagem} alt="" className="h-full w-full object-cover" style={{ filter: cssFiltro(filtro) }} /> : <FaImage aria-hidden="true" />}
          </span>
          <span className="text-[10px] font-bold text-white/80">Galeria</span>
        </button>
        {imagem && (
          <button type="button" onClick={() => { setImagem(null); setMostrarFiltros(false); }} className="cursor-pointer text-xs font-bold text-white/70">
            Tirar foto
          </button>
        )}
        <button
          type="button"
          onClick={publicar}
          disabled={vazio || enviando}
          className="ml-auto flex cursor-pointer items-center gap-2 rounded-full bg-white py-1.5 pl-1.5 pr-4 text-sm font-black text-slate-900 shadow-lg transition active:scale-95 disabled:opacity-40"
        >
          <Avatar nome={perfil?.nome} anel={perfil?.anel} fotoId={perfil?.avatarId} tamanho="sm" className="!h-8 !w-8" />
          {enviando ? 'Publicando...' : 'Seu story'}
          {!enviando && <FaChevronRight aria-hidden="true" className="text-xs" />}
        </button>
      </div>

      {/* Editor de texto */}
      {editando && (
        <div className="absolute inset-0 z-10 flex flex-col bg-black/60 backdrop-blur-sm animate-fadeIn">
          <div className="flex items-center gap-2 px-3 pt-[calc(var(--ion-safe-area-top)+0.75rem)]">
            <button
              type="button"
              onClick={() => setEstilo((s) => (s + 1) % ESTILOS_TEXTO.length)}
              aria-label={`Estilo do texto: ${ESTILOS_TEXTO[estilo]}. Toque para trocar`}
              className="flex h-10 min-w-10 cursor-pointer items-center justify-center rounded-full border-2 border-white px-2 font-display text-sm font-black"
              style={estilo === 2 ? undefined : { background: estilo === 1 ? '#fff' : 'rgb(0 0 0 / 0.5)', color: estilo === 1 ? '#111827' : '#fff' }}
            >
              Aa
            </button>
            <span className="text-xs font-bold text-white/80">{ESTILOS_TEXTO[estilo]}</span>
            <button type="button" onClick={concluirTexto} className="ml-auto flex cursor-pointer items-center gap-1.5 rounded-full bg-white px-4 py-2 text-sm font-black text-slate-900">
              <FaCheck aria-hidden="true" /> Concluir
            </button>
          </div>
          <div className="mt-3 flex justify-center gap-2 px-3" role="radiogroup" aria-label="Cor do texto">
            {CORES_TEXTO.map((c, i) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={cor === i}
                aria-label={`Cor ${i + 1}`}
                onClick={() => setCor(i)}
                className={`h-7 w-7 cursor-pointer rounded-full border-2 transition ${cor === i ? 'scale-125 border-white' : 'border-white/60'}`}
                style={{ background: c }}
              />
            ))}
          </div>
          <div className="flex flex-1 items-start justify-center pt-[12vh]" onClick={concluirTexto}>
            <PalcoStory altura={ALTURA_PALCO} className="flex items-start justify-center">
              <textarea
                ref={campo}
                value={rascunho}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => setRascunho(e.target.value.slice(0, LIMITE_LEGENDA))}
                rows={1}
                placeholder="Escreva aqui..."
                aria-label="Texto do story"
                enterKeyHint="done"
                className="max-w-[88%] resize-none overflow-hidden border-0 bg-transparent text-center font-display font-black leading-tight outline-none placeholder:text-white/60"
                style={{ fontSize: `max(16px, ${tamanhoTexto(rascunho)})`, ...estiloDoTexto(estilo, cor), fieldSizing: 'content', minWidth: '40%' }}
              />
            </PalcoStory>
          </div>
          <p className="pb-[calc(var(--ion-safe-area-bottom)+0.75rem)] text-center text-xs font-semibold text-white/70">
            {rascunho.length}/{LIMITE_LEGENDA} · depois arraste o texto para onde quiser
          </p>
        </div>
      )}

      <SeletorMusica aberto={escolhendoMusica} onFechar={() => setEscolhendoMusica(false)} onEscolher={escolherMusica} />
    </div>,
    raizPortal()
  );
}
