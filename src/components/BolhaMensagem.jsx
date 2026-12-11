import { useRef } from 'react';
import { gifValido } from '../lib/gifs';
import { Link } from 'react-router-dom';
import { FaChevronDown, FaShare, FaStar, FaThumbtack, FaCircleCheck, FaRegCircle } from 'react-icons/fa6';
import Avatar from './Avatar';
import LinkPerfil from './LinkPerfil';
import ImagemSalva from './ImagemSalva';
import { GradeMidias } from './MidiaSalva';
import AudioSalvo from './AudioSalvo';
import { midiasDe } from '../lib/midias';
import { useAmigos } from '../context/AmigosContext';
import { getRing } from '../lib/rings';
import { resumoReacoes } from '../lib/chat';

const formatoHora = new Intl.DateTimeFormat('pt-BR', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'America/Sao_Paulo',
});

const SEGURAR_MS = 450; // segurar o dedo na mensagem abre o menu (como no WhatsApp)

// Uma mensagem do chat: avatar e nome (dos outros), bolha com texto/imagem, horário,
// resposta citada, selos (encaminhada, editada, favorita, fixada) e reações.
// Cores vêm dos tokens --bolha-propria e --bolha-outra (src/styles/theme.css).
export default function BolhaMensagem({
  mensagem,
  fotoId,
  minha = false,
  emGrupo = false,
  agrupada = false,
  uidAtual,
  favorita = false,
  nova = false,
  destacada = false,
  modoSelecao = false,
  selecionada = false,
  onAlternarSelecao,
  onAbrirMenu,
  onReagir,
  onIrParaResposta,
  onAbrirImagem,
  onImagemCarregada,
}) {
  const { autorNome, autorAnel, texto, apagada, criadoEm, resposta, encaminhada, editadaEm, fixada } = mensagem;
  // Só imagem embutida e GIF do GIPHY: link de fora (que poderia rastrear quem abre) é ignorado.
  const imagem = typeof mensagem.imagem === 'string' && mensagem.imagem.startsWith('data:image/') && !mensagem.imagem.startsWith('data:image/svg') ? mensagem.imagem : null;
  const ring = getRing(autorAnel);
  const todasMidias = apagada ? [] : midiasDe(mensagem);
  const audio = todasMidias.find((m) => m.tipo === 'audio') || null;
  const listaMidias = todasMidias.filter((m) => m.tipo !== 'audio');
  const midia = listaMidias.length > 0;
  const figurinha = !apagada && mensagem.figurinha?.imagemId ? mensagem.figurinha : null;
  const gif = !apagada && gifValido(mensagem.gif) ? mensagem.gif : null;
  // Figurinha (e GIF sem legenda) aparecem soltos, sem a bolha, como no WhatsApp.
  const semBolha = Boolean(figurinha || (gif && !texto)) && !resposta;
  // Vídeo/GIF usam o mesmo visual de bolha da foto.
  const temImagem = (Boolean(imagem) || Boolean(midia) || Boolean(gif)) && !apagada;
  const hora = criadoEm ? formatoHora.format(new Date(criadoEm)) : '';
  const reacoes = apagada ? [] : resumoReacoes(mensagem.reacoes, uidAtual);
  const timer = useRef(null);
  const { setChatAberto } = useAmigos();
  // Abrir o perfil de quem mandou fecha o balão de conversas.
  const fecharChat = () => setChatAberto(false);

  // Segurar o dedo (ou clique direito) abre o menu.
  const iniciarToque = () => {
    if (modoSelecao) return;
    timer.current = setTimeout(() => {
      navigator.vibrate?.(15);
      onAbrirMenu?.();
    }, SEGURAR_MS);
  };
  const cancelarToque = () => clearTimeout(timer.current);

  const corBolha = minha
    ? 'bg-bolha-propria text-bolha-propria-texto rounded-br-md'
    : 'bg-bolha-outra text-bolha-outra-texto border border-border rounded-bl-md';
  const corHora = semBolha ? 'text-white' : minha ? 'text-bolha-propria-texto/90' : 'text-foreground-muted';

  const rodape = (classe = '') => (
    <span className={`flex items-center justify-end gap-1 text-[10px] ${corHora} ${classe}`}>
      {fixada && <FaThumbtack aria-label="Fixada" className="text-[9px]" />}
      {favorita && <FaStar aria-label="Favorita" className="text-[9px]" />}
      {editadaEm && !apagada && <span className="italic">editada</span>}
      <time dateTime={criadoEm}>{hora}</time>
    </span>
  );

  // Animação de chegada: as minhas entram pela direita, as dos outros pela esquerda.
  const animacao = nova ? (minha ? 'animate-entrarDireita' : 'animate-entrarEsquerda') : '';

  return (
    <div
      id={`msg-${mensagem.id}`}
      onClick={modoSelecao ? onAlternarSelecao : undefined}
      className={`group relative flex items-end gap-2 rounded-xl transition-colors ${minha ? 'flex-row-reverse' : ''} ${
        agrupada ? 'mt-1' : 'mt-3'
      } ${modoSelecao ? 'cursor-pointer' : ''} ${selecionada ? 'bg-primary/15' : ''} ${destacada ? 'animate-destacarMensagem' : ''} ${animacao}`}
    >
      {modoSelecao && (
        <span className={`self-center text-lg ${minha ? 'mr-auto pl-1' : ''} ${selecionada ? 'text-primary-text' : 'text-foreground-muted'}`} aria-hidden="true">
          {selecionada ? <FaCircleCheck /> : <FaRegCircle />}
        </span>
      )}

      {/* Em grupo (time, missão) todas as mensagens mostram foto e nome, inclusive as suas. */}
      {(!minha || emGrupo) &&
        (agrupada ? (
          <span className="w-8 shrink-0" />
        ) : (
          <LinkPerfil uid={mensagem.autorUid} onClick={fecharChat} aria-label={`Perfil de ${autorNome}`} className="shrink-0">
            <Avatar nome={autorNome} anel={autorAnel} fotoId={fotoId} tamanho="sm" />
          </LinkPerfil>
        ))}

      <div className={`flex min-w-0 max-w-[80%] flex-col ${minha ? 'items-end' : 'items-start'}`}>
        {!agrupada && (!minha || emGrupo) && (
          <LinkPerfil uid={mensagem.autorUid} onClick={fecharChat} className={`mb-1 text-xs font-bold ${minha ? 'mr-1' : 'ml-1'} ${ring.text}`}>
            {minha ? `${autorNome} (você)` : autorNome}
          </LinkPerfil>
        )}

        <div
          onPointerDown={iniciarToque}
          onPointerUp={cancelarToque}
          onPointerLeave={cancelarToque}
          onPointerMove={cancelarToque}
          onContextMenu={(e) => {
            if (modoSelecao) return;
            e.preventDefault();
            onAbrirMenu?.();
          }}
          className={`relative select-none rounded-2xl text-sm [-webkit-touch-callout:none] ${
            semBolha
              ? figurinha
                ? 'w-36 sm:w-40'
                : 'w-56 max-w-full'
              : `shadow-sm ${corBolha} ${temImagem ? 'w-64 max-w-full p-1 sm:w-72' : 'px-3.5 py-2 pr-7'}`
          }`}
        >
          {/* Setinha do menu (como no WhatsApp) */}
          {!modoSelecao && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onAbrirMenu?.();
              }}
              aria-label="Opções da mensagem"
              className={`absolute right-1 top-1 z-10 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-[10px] opacity-70 transition group-hover:opacity-100 ${
                temImagem || semBolha ? 'bg-slate-950/50 text-white' : ''
              }`}
            >
              <FaChevronDown aria-hidden="true" />
            </button>
          )}

          {encaminhada && !apagada && (
            <p className={`mb-0.5 flex items-center gap-1 text-[11px] italic opacity-80 ${temImagem ? 'px-2 pt-1' : ''}`}>
              <FaShare aria-hidden="true" /> Encaminhada
            </p>
          )}

          {/* Mensagem respondida */}
          {resposta && !apagada && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onIrParaResposta?.(resposta.id);
              }}
              className={`mb-1.5 block w-full cursor-pointer rounded-lg border-l-4 px-2 py-1 text-left text-xs ${
                minha ? 'border-white/70 bg-black/15' : 'border-primary bg-primary/10'
              }`}
            >
              <span className="block font-bold">{resposta.autorNome}</span>
              <span className="line-clamp-2 opacity-90">{resposta.texto || (resposta.temImagem ? '📷 Foto' : '')}</span>
            </button>
          )}

          {/* Publicação do Feed compartilhada */}
          {mensagem.post && !apagada && (
            <Link
              to={`/post?id=${encodeURIComponent(mensagem.post.id)}`}
              onClick={(e) => {
                e.stopPropagation();
                if (modoSelecao) return e.preventDefault();
                fecharChat();
              }}
              className={`mb-1 block w-60 max-w-full overflow-hidden rounded-xl border text-left text-inherit no-underline ${
                minha ? 'border-white/30 bg-black/15' : 'border-border bg-background'
              }`}
            >
              {mensagem.post.imagemId && (
                <ImagemSalva id={mensagem.post.imagemId} alt="" className="h-32 w-full object-cover" />
              )}
              <span className="block px-2.5 py-2">
                <span className="flex items-center gap-1.5 text-xs font-bold">
                  <Avatar nome={mensagem.post.autorNome} anel={mensagem.post.autorAnel} fotoId={mensagem.post.autorAvatarId} tamanho="sm" className="!h-5 !w-5 !text-[8px]" />
                  <span className="truncate">{mensagem.post.autorNome}</span>
                </span>
                {mensagem.post.texto && <span className="mt-1 line-clamp-3 text-[13px] opacity-90">{mensagem.post.texto}</span>}
                {(mensagem.post.midia || mensagem.post.figurinha || mensagem.post.gif) && (
                  <span className="mt-1 block text-[12px] opacity-90">{mensagem.post.figurinha ? '🏷️ Figurinha' : mensagem.post.gif || mensagem.post.midia?.tipo === 'gif' ? '🎞️ GIF' : '🎬 Vídeo'}</span>
                )}
                <span className="mt-1.5 block text-[11px] font-bold opacity-75">📰 Ver publicação no Feed</span>
              </span>
            </Link>
          )}

          {apagada ? (
            <>
              <p className="italic opacity-80">Mensagem apagada</p>
              {rodape('mt-1')}
            </>
          ) : figurinha ? (
            <>
              <ImagemSalva id={figurinha.imagemId} alt={`Figurinha enviada por ${autorNome}`} draggable={false} className="block aspect-square w-full object-contain" />
              <div className="mt-0.5 flex justify-end">
                <span className="rounded-full bg-slate-950/50 px-1.5 py-0.5 text-white">{rodape('')}</span>
              </div>
            </>
          ) : gif ? (
            <>
              <img
                src={gif.url}
                alt={`GIF enviado por ${autorNome}`}
                draggable={false}
                onLoad={onImagemCarregada}
                style={gif.largura && gif.altura ? { aspectRatio: `${gif.largura} / ${gif.altura}` } : undefined}
                className="block max-h-72 w-full rounded-xl object-cover"
              />
              {texto ? (
                <div className="px-2 pb-1 pt-1.5">
                  <p className="whitespace-pre-wrap break-words">{texto}</p>
                  {rodape('mt-0.5')}
                </div>
              ) : (
                <div className="mt-0.5 flex justify-end">
                  <span className="rounded-full bg-slate-950/50 px-1.5 py-0.5 text-white">{rodape('')}</span>
                </div>
              )}
            </>
          ) : audio && !midia ? (
            <>
              <AudioSalvo midia={audio} minha={minha} />
              {texto && <p className="mt-1 whitespace-pre-wrap break-words">{texto}</p>}
              {rodape('mt-0.5')}
            </>
          ) : midia ? (
            <>
              <GradeMidias midias={listaMidias} maxAltura="20rem" className="rounded-xl" />
              {texto ? (
                <div className="px-2 pb-1 pt-1.5">
                  <p className="whitespace-pre-wrap break-words">{texto}</p>
                  {rodape('mt-0.5')}
                </div>
              ) : (
                <div className="px-2 pb-0.5 pt-1">{rodape('')}</div>
              )}
            </>
          ) : temImagem ? (
            <>
              <button
                type="button"
                onClick={() => !modoSelecao && onAbrirImagem?.(imagem)}
                aria-label={`Ampliar imagem enviada por ${autorNome}`}
                className="relative block w-full cursor-zoom-in overflow-hidden rounded-xl"
              >
                <img
                  src={imagem}
                  alt={`Imagem enviada por ${autorNome}`}
                  onLoad={onImagemCarregada}
                  draggable={false}
                  className="block h-auto max-h-80 w-full object-cover"
                />
                {!texto && (
                  <span className="absolute bottom-1.5 right-2 rounded-full bg-slate-950/60 px-1.5 py-0.5 text-[10px] text-white">{hora}</span>
                )}
              </button>
              {texto && (
                <div className="px-2 pb-1 pt-1.5">
                  <p className="whitespace-pre-wrap break-words">{texto}</p>
                  {rodape('mt-0.5')}
                </div>
              )}
            </>
          ) : (
            <>
              <p className="whitespace-pre-wrap break-words">{texto}</p>
              {rodape('mt-1')}
            </>
          )}
        </div>

        {/* Reações (tocar alterna a sua) */}
        {reacoes.length > 0 && (
          <div className={`-mt-1.5 flex flex-wrap gap-1 ${minha ? 'mr-2 justify-end' : 'ml-2'}`}>
            {reacoes.map((r) => (
              <button
                key={r.emoji}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onReagir?.(r.emoji);
                }}
                aria-label={`${r.emoji} ${r.total}${r.minha ? ', sua reação' : ''}`}
                className={`relative z-10 flex cursor-pointer items-center gap-0.5 rounded-full border px-1.5 py-0.5 text-xs shadow-sm animate-scaleUp ${
                  r.minha ? 'border-primary bg-primary/15' : 'border-border bg-card'
                }`}
              >
                <span className="text-sm leading-none">{r.emoji}</span>
                {r.total > 1 && <span className="font-semibold text-foreground">{r.total}</span>}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
