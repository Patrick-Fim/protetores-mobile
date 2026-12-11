import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { raizPortal } from '../lib/portal';
import { useVoltarAndroid } from '../lib/rotas';
import { FaPlus, FaXmark, FaTrash, FaEye, FaImage, FaChevronLeft, FaChevronRight, FaPaperPlane, FaRegFaceSmile } from 'react-icons/fa6';
import PainelExpressoes from './PainelExpressoes';
import { usePresenca } from '../lib/animacoes';
import Avatar from './Avatar';
import ImagemSalva from './ImagemSalva';
import LinkPerfil from './LinkPerfil';
import Modal from './Modal';
import { useAuth } from '../context/AuthContext';
import { useAmigos } from '../context/AmigosContext';
import { useAutores } from '../lib/autores';
import { PROPORCOES, useEscolherERecortar } from './RecortarImagem';
import { comprimirImagem } from '../lib/imagens';
import { tempoRelativo } from '../lib/datas';
import { carregarPerfisPublicos } from '../lib/servicos';
import {
  FUNDOS_STORY,
  LIMITE_LEGENDA,
  agruparStories,
  REACOES_STORY,
  reagirStory,
  responderStory,
  apagarStory,
  limparStoriesVencidos,
  marcarStoryVisto,
  ouvirStories,
  publicarStory,
} from '../lib/stories';

const DURACAO_TELA = 5000;

// Fila de stories no topo do feed: "Seu story" + quem publicou nas últimas 24 horas.
// Anel colorido = tem story que você ainda não viu.
export default function Stories({ onErro, onPublicado }) {
  const { usuario, perfil } = useAuth();
  const [stories, setStories] = useState([]);
  const [aberto, setAberto] = useState(null); // índice do grupo aberto
  const [criando, setCriando] = useState(false);

  useEffect(() => ouvirStories(setStories, () => setStories([])), []);
  useEffect(() => {
    if (usuario) limparStoriesVencidos(usuario.uid);
  }, [usuario]);

  const { bloqueados } = useAmigos();
  const autorAtual = useAutores(stories.map((s) => s.autorUid));
  const grupos = agruparStories(stories.filter((s) => !bloqueados.includes(s.autorUid)), usuario?.uid).map((g) => {
    // Foto, nome e anel de agora de quem postou.
    const atual = autorAtual(g.uid, { nome: g.nome, anel: g.anel, avatarId: g.avatarId });
    return { ...g, nome: atual.nome, anel: atual.anel, avatarId: atual.avatarId };
  });
  const meuGrupo = grupos.find((g) => g.uid === usuario?.uid);

  if (!usuario && grupos.length === 0) return null;

  return (
    <>
      <div className="flex gap-3 overflow-x-auto border-b border-border px-4 py-3" aria-label="Stories">
        {usuario && (
          <div className="flex w-16 shrink-0 flex-col items-center gap-1">
            <button
              type="button"
              onClick={() => (meuGrupo ? setAberto(grupos.indexOf(meuGrupo)) : setCriando(true))}
              aria-label={meuGrupo ? 'Ver seu story' : 'Criar story'}
              className={`relative cursor-pointer rounded-full p-[3px] ${meuGrupo ? 'bg-linear-to-tr from-primary to-ring-water' : 'bg-transparent'}`}
            >
              <span className="block rounded-full bg-card p-[2px]">
                <Avatar nome={perfil?.nome} anel={perfil?.anel} fotoId={perfil?.avatarId} tamanho="md" className="!h-13 !w-13" />
              </span>
            </button>
            <button
              type="button"
              onClick={() => setCriando(true)}
              aria-label="Adicionar story"
              className="-mt-6 ml-10 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-primary-dark text-[10px] text-white ring-2 ring-card dark:text-slate-950"
            >
              <FaPlus aria-hidden="true" />
            </button>
            <span className="w-full truncate text-center text-[11px] font-semibold text-foreground">Seu story</span>
          </div>
        )}

        {grupos
          .filter((g) => g.uid !== usuario?.uid)
          .map((g) => (
            <button
              key={g.uid}
              type="button"
              onClick={() => setAberto(grupos.indexOf(g))}
              aria-label={`Story de ${g.nome}${g.novo ? ' (novo)' : ''}`}
              className="flex w-16 shrink-0 cursor-pointer flex-col items-center gap-1"
            >
              <span className={`rounded-full p-[3px] ${g.novo ? 'bg-linear-to-tr from-primary via-ring-water to-ring-heart' : 'bg-border'}`}>
                <span className="block rounded-full bg-card p-[2px]">
                  <Avatar nome={g.nome} anel={g.anel} fotoId={g.avatarId} tamanho="md" className="!h-13 !w-13" />
                </span>
              </span>
              <span className={`w-full truncate text-center text-[11px] ${g.novo ? 'font-bold text-foreground' : 'text-foreground-muted'}`}>
                {g.nome?.split(' ')[0]}
              </span>
            </button>
          ))}
      </div>

      {aberto !== null && grupos[aberto] && (
        <VisualizadorStories grupos={grupos} inicio={aberto} onFechar={() => setAberto(null)} onErro={onErro} />
      )}

      {criando && (
        <CriarStory
          onFechar={() => setCriando(false)}
          onErro={onErro}
          onPublicado={() => {
            setCriando(false);
            onPublicado?.();
          }}
        />
      )}
    </>
  );
}

function CriarStory({ onFechar, onErro, onPublicado }) {
  const { perfil } = useAuth();
  const [imagem, setImagem] = useState(null);
  const [texto, setTexto] = useState('');
  const [fundo, setFundo] = useState(0);
  const [enviando, setEnviando] = useState(false);

  const escolher = useCallback(
    async (arquivo) => {
      try {
        setImagem(await comprimirImagem(arquivo, 'chat'));
      } catch (erro) {
        onErro?.(erro.message);
      }
    },
    [onErro]
  );
  const [abrirFoto, janelaRecorte] = useEscolherERecortar(escolher, onErro, {
    proporcoes: [PROPORCOES.story, PROPORCOES.original],
  });

  const publicar = async () => {
    try {
      setEnviando(true);
      await publicarStory({ imagem, texto, fundo }, perfil);
      onPublicado();
    } catch (erro) {
      onErro?.(erro.message);
      setEnviando(false);
    }
  };

  return (
    <Modal isOpen onClose={onFechar} title="Novo story (some em 24 h)">
      {janelaRecorte}
      <div className="space-y-4 p-5">
        <textarea
          value={texto}
          onChange={(e) => setTexto(e.target.value.slice(0, LIMITE_LEGENDA))}
          rows={2}
          placeholder={imagem ? 'Legenda (opcional)' : 'Escreva seu story...'}
          aria-label="Texto do story"
          className="w-full resize-none rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
        />

        <div className={`relative mx-auto flex aspect-[9/16] max-h-[38dvh] items-center justify-center overflow-hidden rounded-2xl bg-linear-to-br ${FUNDOS_STORY[fundo]}`}>
          {imagem && <img src={imagem} alt="Pré-visualização do story" className="absolute inset-0 h-full w-full object-cover" />}
          {texto && (
            <p className={`relative px-4 text-center font-display font-black text-white drop-shadow-lg ${imagem ? 'mt-auto mb-6 rounded-xl bg-black/45 py-2 text-base' : 'text-2xl'}`}>
              {texto}
            </p>
          )}
          {!imagem && !texto && <p className="px-6 text-center text-sm font-semibold text-white/80">Escolha uma foto ou escreva algo</p>}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={abrirFoto}
            className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-border px-3 py-1.5 text-sm font-bold text-foreground"
          >
            <FaImage aria-hidden="true" /> {imagem ? 'Trocar foto' : 'Foto'}
          </button>
          {imagem ? (
            <button type="button" onClick={() => setImagem(null)} className="cursor-pointer text-sm font-semibold text-foreground-muted">
              Remover foto
            </button>
          ) : (
            <div className="flex gap-1.5" role="radiogroup" aria-label="Cor do fundo">
              {FUNDOS_STORY.map((cor, i) => (
                <button
                  key={cor}
                  type="button"
                  role="radio"
                  aria-checked={fundo === i}
                  aria-label={`Fundo ${i + 1}`}
                  onClick={() => setFundo(i)}
                  className={`h-7 w-7 cursor-pointer rounded-full bg-linear-to-br ${cor} ${fundo === i ? 'ring-2 ring-foreground ring-offset-2 ring-offset-card' : ''}`}
                />
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={publicar}
            disabled={enviando || (!imagem && !texto.trim())}
            className="ml-auto rounded-full bg-primary-dark px-4 py-2 text-sm font-bold text-white disabled:opacity-40 dark:text-slate-950"
          >
            {enviando ? 'Publicando...' : 'Publicar story'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

function VisualizadorStories({ grupos, inicio, onFechar, onErro }) {
  const { usuario, perfil } = useAuth();
  const { estadoCom } = useAmigos();
  const [resposta, setResposta] = useState('');
  const [painelAberto, setPainelAberto] = useState(false);
  const [painelMontado, painelSaindo] = usePresenca(painelAberto, 180);
  const [enviandoResposta, setEnviandoResposta] = useState(false);
  const [reagido, setReagido] = useState(null);
  const [g, setG] = useState(inicio);
  const [i, setI] = useState(() => {
    // Começa no primeiro story ainda não visto daquela pessoa.
    const primeiroNovo = grupos[inicio].itens.findIndex((s) => !s.vistoPor.includes(usuario?.uid));
    return Math.max(0, primeiroNovo);
  });
  const [pausado, setPausado] = useState(false);
  const [vistos, setVistos] = useState(null);
  useVoltarAndroid(true, () => (vistos ? (setVistos(null), setPausado(false)) : onFechar()), 180);

  const grupo = grupos[g];
  const story = grupo?.itens[i];
  const meu = story?.autorUid === usuario?.uid;

  useEffect(() => {
    if (story && !meu) marcarStoryVisto(story);
  }, [story, meu]);

  useEffect(() => {
    if (!grupo || !story) onFechar();
  }, [grupo, story, onFechar]);

  const avancar = useCallback(() => {
    setVistos(null);
    if (i + 1 < grupo.itens.length) setI(i + 1);
    else if (g + 1 < grupos.length) {
      setG(g + 1);
      setI(0);
    } else onFechar();
  }, [i, g, grupo, grupos.length, onFechar]);

  const voltar = () => {
    setVistos(null);
    if (i > 0) setI(i - 1);
    else if (g > 0) {
      setG(g - 1);
      setI(grupos[g - 1].itens.length - 1);
    }
  };

  useEffect(() => {
    const tecla = (e) => {
      if (e.key === 'Escape') onFechar();
      if (e.key === 'ArrowRight') avancar();
      if (e.key === 'ArrowLeft') voltar();
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  });

  const mostrarVistos = async () => {
    setPausado(true);
    const perfis = await carregarPerfisPublicos(story.vistoPor).catch(() => ({}));
    setVistos(story.vistoPor.map((uid) => ({ uid, ...perfis[uid] })));
  };

  const reagir = async (emoji) => {
    try {
      setReagido(emoji);
      navigator.vibrate?.(15);
      await reagirStory(story, emoji);
      setTimeout(() => setReagido(null), 900);
    } catch (erro) {
      setReagido(null);
      onErro?.(erro.message);
    }
  };

  // extra: { figurinha } ou { gif } vindos do painel (mesmo do chat).
  const enviarResposta = async (e, extra = {}) => {
    e?.preventDefault();
    if ((!resposta.trim() && !extra.figurinha && !extra.gif) || enviandoResposta) return;
    try {
      setEnviandoResposta(true);
      await responderStory(story, resposta, perfil, extra);
      setResposta('');
      setPainelAberto(false);
      setPausado(false);
      setReagido('✉️');
      setTimeout(() => setReagido(null), 900);
    } catch (erro) {
      onErro?.(erro.message);
    } finally {
      setEnviandoResposta(false);
    }
  };

  const apagar = async () => {
    if (!window.confirm('Apagar este story?')) return;
    try {
      await apagarStory(story);
      avancar();
    } catch (erro) {
      onErro?.(erro.message);
    }
  };

  if (!story) return null;

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={`Story de ${grupo.nome}`} className="fixed inset-0 z-[120] flex items-center justify-center bg-black animate-fadeIn">
      <div className={`relative h-full w-full max-w-md overflow-hidden bg-linear-to-br ${FUNDOS_STORY[story.fundo] || FUNDOS_STORY[0]}`}>
        {story.imagemId && <ImagemSalva id={story.imagemId} alt={story.texto || `Story de ${grupo.nome}`} className="absolute inset-0 h-full w-full object-contain bg-black" />}
        {story.texto && (
          <p
            className={`absolute inset-x-4 text-center font-display font-black text-white drop-shadow-lg ${
              story.imagemId ? `${!meu && usuario ? 'bottom-40' : 'bottom-24'} rounded-xl bg-black/45 px-3 py-2 text-lg` : 'top-1/2 -translate-y-1/2 text-3xl'
            }`}
          >
            {story.texto}
          </p>
        )}

        {/* Toque à esquerda volta, à direita avança; segurar pausa. */}
        <div
          className="absolute inset-0"
          onPointerDown={() => setPausado(true)}
          onPointerUp={(e) => {
            setPausado(false);
            const { left, width } = e.currentTarget.getBoundingClientRect();
            if (e.clientX - left < width / 3) voltar();
            else avancar();
          }}
          onPointerLeave={() => setPausado(false)}
        />

        <div className="absolute inset-x-0 top-0 bg-linear-to-b from-black/60 to-transparent px-3 pb-6 pt-[calc(var(--ion-safe-area-top)+0.5rem)]">
          <div className="flex gap-1">
            {grupo.itens.map((s, j) => (
              <span key={s.id} className="h-0.5 flex-1 overflow-hidden rounded-full bg-white/35">
                <span
                  key={`${s.id}-${j === i}`}
                  className={`block h-full bg-white ${j < i ? 'w-full' : j > i ? 'w-0' : 'progresso-story'}`}
                  style={j === i ? { animationDuration: `${DURACAO_TELA}ms`, animationPlayState: pausado || vistos ? 'paused' : 'running' } : undefined}
                  onAnimationEnd={j === i ? avancar : undefined}
                />
              </span>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-2">
            <LinkPerfil uid={grupo.uid} onClick={onFechar} className="flex min-w-0 flex-1 items-center gap-2 text-white no-underline">
              <Avatar nome={grupo.nome} anel={grupo.anel} fotoId={grupo.avatarId} tamanho="sm" />
              <span className="truncate text-sm font-bold">{grupo.nome}</span>
              <span className="shrink-0 text-xs text-white/75">{tempoRelativo(story.criadoEm)}</span>
            </LinkPerfil>
            {meu && (
              <button type="button" onClick={apagar} aria-label="Apagar story" className="relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-white hover:bg-white/15">
                <FaTrash aria-hidden="true" />
              </button>
            )}
            <button type="button" onClick={onFechar} aria-label="Fechar story" className="relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-xl text-white hover:bg-white/15">
              <FaXmark aria-hidden="true" />
            </button>
          </div>
        </div>

        <button type="button" onClick={voltar} aria-label="Story anterior" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-1/2 text-white">
          <FaChevronLeft />
        </button>
        <button type="button" onClick={avancar} aria-label="Próximo story" className="sr-only focus:not-sr-only focus:absolute focus:right-2 focus:top-1/2 text-white">
          <FaChevronRight />
        </button>

        {reagido && (
          <span aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-7xl animate-scaleUp">
            {reagido}
          </span>
        )}

        {!meu && usuario && (
          <div className="absolute inset-x-0 bottom-0 space-y-2 bg-linear-to-t from-black/60 to-transparent px-3 pb-[calc(var(--ion-safe-area-bottom)+0.75rem)] pt-8">
            <div className="flex justify-center gap-2" role="group" aria-label="Reagir ao story">
              {REACOES_STORY.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => reagir(emoji)}
                  aria-label={`Reagir com ${emoji}`}
                  aria-pressed={story.reacoes?.[usuario.uid] === emoji}
                  className={`flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-xl transition active:scale-90 ${
                    story.reacoes?.[usuario.uid] === emoji ? 'bg-white/35' : 'bg-black/35'
                  }`}
                >
                  {emoji}
                </button>
              ))}
            </div>
            {estadoCom(story.autorUid) === 'amigos' && (
              <>
              {painelMontado && (
                <div className="mb-2" onClick={(e) => e.stopPropagation()}>
                  <PainelExpressoes
                    usuarioUid={usuario.uid}
                    onEmoji={(emoji) => setResposta((r) => (r + emoji).slice(0, 300))}
                    onFechar={() => setPainelAberto(false)}
                    saindo={painelSaindo}
                    onGif={(gif) => enviarResposta(null, { gif })}
                    onGifDoCelular={() => onErro?.('Para mandar um GIF do celular, responda pela conversa com a pessoa.')}
                    onFigurinha={(imagemId) => enviarResposta(null, { figurinha: { imagemId } })}
                    onErro={onErro}
                  />
                </div>
              )}
              <form onSubmit={enviarResposta} className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPainelAberto((v) => !v);
                    setPausado(true);
                  }}
                  data-abre-painel
                  aria-label="Emojis, GIFs e figurinhas"
                  aria-expanded={painelAberto}
                  className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-black/35 text-xl text-white"
                >
                  <FaRegFaceSmile aria-hidden="true" />
                </button>
                <input
                  value={resposta}
                  onChange={(e) => setResposta(e.target.value)}
                  onFocus={() => setPausado(true)}
                  onBlur={() => !resposta && setPausado(false)}
                  maxLength={300}
                  placeholder={`Responder a ${grupo.nome.split(' ')[0]}...`}
                  aria-label={`Responder ao story de ${grupo.nome}`}
                  className="min-w-0 flex-1 rounded-full border border-white/50 bg-black/30 px-4 py-2.5 text-[16px] text-white placeholder:text-white/70 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!resposta.trim() || enviandoResposta}
                  aria-label="Enviar resposta"
                  className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white text-slate-900 disabled:opacity-40"
                >
                  <FaPaperPlane aria-hidden="true" />
                </button>
              </form>
              </>
            )}
          </div>
        )}

        {meu && (
          <div className="absolute inset-x-0 bottom-0 pb-[calc(var(--ion-safe-area-bottom)+1rem)]">
            {vistos ? (
              <div className="mx-3 max-h-[45vh] overflow-y-auto rounded-2xl bg-card p-3 animate-scaleUp">
                <div className="mb-2 flex items-center justify-between">
                  <p className="font-bold text-foreground">Visto por {vistos.length}</p>
                  <button type="button" onClick={() => { setVistos(null); setPausado(false); }} aria-label="Fechar lista" className="cursor-pointer p-1 text-foreground-muted">
                    <FaXmark aria-hidden="true" />
                  </button>
                </div>
                {vistos.length === 0 ? (
                  <p className="text-sm text-foreground-muted">Ninguém viu ainda.</p>
                ) : (
                  <ul className="space-y-2">
                    {vistos.map((p) => (
                      <li key={p.uid} className="flex items-center gap-2">
                        <Avatar nome={p.nome} anel={p.anel} fotoId={p.avatarId} tamanho="sm" />
                        <span className="flex-1 text-sm font-semibold text-foreground">{p.nome || 'Protetor'}</span>
                        {story.reacoes?.[p.uid] && <span className="text-lg" aria-label="Reação">{story.reacoes[p.uid]}</span>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={mostrarVistos}
                className="relative mx-auto flex cursor-pointer items-center gap-2 rounded-full bg-black/45 px-4 py-2 text-sm font-bold text-white"
              >
                <FaEye aria-hidden="true" /> {story.vistoPor.length}
              </button>
            )}
          </div>
        )}
      </div>
    </div>,
    raizPortal()
  );
}
