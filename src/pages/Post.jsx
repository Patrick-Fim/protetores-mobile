import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { IonContent, IonFooter, IonPage } from '@ionic/react';
import { FaPaperPlane, FaTrash, FaFlag, FaHeart, FaRegHeart, FaReply, FaXmark } from 'react-icons/fa6';
import TextoComTags from '../components/TextoComTags';
import { useMencoes } from '../components/SugestoesMencao';
import { handleDe } from '../lib/mencoes';
import { useAutores } from '../lib/autores';
import Denunciar from '../components/Denunciar';
import { ocultoPorDenuncias, removerConteudo, useEhAdmin } from '../lib/moderacao';
import AppHeader from '../components/AppHeader';
import Avatar from '../components/Avatar';
import CampoRevisado from '../components/RevisaoTexto';
import LinkPerfil from '../components/LinkPerfil';
import PostCard from '../components/PostCard';
import Aviso, { useAviso } from '../components/Aviso';
import { FEED, alternarCurtidaComentario, apagarComentario, comentar, ouvirComentarios, ouvirPost } from '../lib/feed';
import { getRing } from '../lib/rings';
import { tempoRelativo } from '../lib/datas';
import { useAuth } from '../context/AuthContext';
import { useAmigos } from '../context/AmigosContext';
import { useParametro } from '../lib/rotas';

// Uma publicação com todos os comentários e a caixa para comentar.
export default function Post() {
  const navigate = useNavigate();
  const id = useParametro('/post', 'id');
  const { usuario, perfil } = useAuth();
  const { bloqueados } = useAmigos();
  const [post, setPost] = useState(undefined);
  const [comentarios, setComentarios] = useState([]);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [denunciando, setDenunciando] = useState(null);
  const [revelados, setRevelados] = useState([]);
  const ehAdmin = useEhAdmin(usuario?.uid);
  const [aviso, mostrarAviso, fecharAviso] = useAviso();
  const [respondendo, setRespondendo] = useState(null);
  const campoComentario = useRef(null);
  const mencoes = useMencoes(texto, setTexto);
  const autorAtual = useAutores(comentarios.map((c) => c.autorUid));

  // Comentários de primeiro nível e as respostas de cada um (em ordem de chegada).
  const { raizes, respostasDe } = useMemo(() => {
    const visiveis = comentarios.filter((c) => !bloqueados.includes(c.autorUid));
    const ids = new Set(visiveis.map((c) => c.id));
    const grupos = {};
    const topo = [];
    visiveis.forEach((c) => {
      const pai = c.respostaA?.id;
      if (pai && ids.has(pai)) (grupos[pai] = grupos[pai] || []).push(c);
      else topo.push(c);
    });
    return { raizes: topo, respostasDe: grupos };
  }, [comentarios, bloqueados]);

  // Responder: o @ da pessoa já vem no campo.
  const responder = (c) => {
    if (!usuario) return navigate(`/login?voltar=/post?id=${id}`);
    const handle = handleDe(c.autorNome);
    mencoes.registrar([{ uid: c.autorUid, handle }]);
    setRespondendo(c);
    setTexto(`@${handle} `);
    setTimeout(() => campoComentario.current?.focus(), 50);
  };

  const curtirComentario = async (c) => {
    if (!usuario) return navigate(`/login?voltar=/post?id=${id}`);
    navigator.vibrate?.(10);
    try {
      await alternarCurtidaComentario(id, c);
    } catch (erro) {
      mostrarAviso('erro', erro.message);
    }
  };

  useEffect(() => {
    if (!id) return undefined;
    setPost(undefined);
    const pararPost = ouvirPost(id, setPost, () => setPost(null));
    const pararComentarios = ouvirComentarios(id, setComentarios);
    return () => {
      pararPost();
      pararComentarios();
    };
  }, [id]);

  const enviar = async (e) => {
    e.preventDefault();
    if (!texto.trim() || enviando) return;
    try {
      setEnviando(true);
      const respostaA = respondendo
        ? { id: respondendo.respostaA?.id || respondendo.id, autorUid: respondendo.autorUid, autorNome: respondendo.autorNome }
        : null;
      await comentar(id, texto, perfil, post?.autorUid, { respostaA, mencoes: mencoes.mencoes() });
      setTexto('');
      setRespondendo(null);
    } catch (erro) {
      mostrarAviso('erro', erro.message);
    } finally {
      setEnviando(false);
    }
  };

  const apagar = async (comentario) => {
    if (!window.confirm('Apagar este comentário?')) return;
    try {
      if (comentario.autorUid === usuario?.uid) await apagarComentario(id, comentario);
      else await removerConteudo({ tipo: 'comentario', alvoId: comentario.id, postId: id, itens: [] });
    } catch (erro) {
      mostrarAviso('erro', erro.message);
    }
  };

  const renderComentario = (original, ehResposta = false) => {
    // Foto, nome e anel de agora do autor do comentário.
    const atual = autorAtual(original.autorUid, {
      nome: original.autorNome,
      anel: original.autorAnel,
      avatarId: original.autorAvatarId,
      moldura: original.autorMoldura,
    });
    const c = { ...original, autorNome: atual.nome, autorAnel: atual.anel, autorAvatarId: atual.avatarId, autorMoldura: atual.moldura };
    const ring = getRing(c.autorAnel);
    const curtidas = c.curtidas || [];
    const curtiu = usuario && curtidas.includes(usuario.uid);
    return (
      <div className={`flex gap-3 px-4 py-3 ${ehResposta ? 'pl-3' : ''}`}>
        <LinkPerfil uid={c.autorUid} aria-label={`Perfil de ${c.autorNome}`} className="shrink-0 self-start">
          <Avatar nome={c.autorNome} anel={c.autorAnel} fotoId={c.autorAvatarId} tamanho="sm" moldura={c.autorMoldura} />
        </LinkPerfil>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-sm">
            <LinkPerfil uid={c.autorUid} className="truncate font-bold text-foreground hover:underline">{c.autorNome}</LinkPerfil>
            <span className={`h-2 w-2 shrink-0 rounded-full ${ring.bg}`} aria-hidden="true" />
            <span className="shrink-0 text-foreground-muted">· {tempoRelativo(c.criadoEm)}</span>
          </p>
          {ocultoPorDenuncias(c) && usuario?.uid !== c.autorUid && !ehAdmin && !revelados.includes(c.id) ? (
            <button type="button" onClick={() => setRevelados([...revelados, c.id])} className="mt-0.5 cursor-pointer text-left text-sm italic text-foreground-muted">
              Comentário oculto por denúncias. Toque para ver.
            </button>
          ) : (
            <p className="mt-0.5 whitespace-pre-wrap break-words text-[15px] text-foreground">
              <TextoComTags texto={c.texto} mencoes={c.mencoes} />
            </p>
          )}
          <div className="-ml-2 mt-1 flex items-center gap-1 text-xs font-bold text-foreground-muted">
            <button
              type="button"
              onClick={() => curtirComentario(c)}
              aria-pressed={!!curtiu}
              aria-label={`${curtiu ? 'Descurtir' : 'Curtir'} comentário (${curtidas.length})`}
              className={`flex cursor-pointer items-center gap-1 rounded-full px-2 py-1 active:scale-95 ${curtiu ? 'text-ring-heart' : ''}`}
            >
              {curtiu ? <FaHeart aria-hidden="true" /> : <FaRegHeart aria-hidden="true" />}
              {curtidas.length > 0 && curtidas.length}
            </button>
            <button type="button" onClick={() => responder(c)} className="flex cursor-pointer items-center gap-1 rounded-full px-2 py-1 active:scale-95">
              <FaReply aria-hidden="true" /> Responder
            </button>
          </div>
        </div>
        {usuario && usuario.uid !== c.autorUid && (
          <button
            type="button"
            onClick={() => setDenunciando(c)}
            aria-label="Denunciar comentário"
            className="h-8 w-8 shrink-0 cursor-pointer rounded-full text-foreground-muted active:bg-foreground/10"
          >
            <FaFlag aria-hidden="true" className="mx-auto text-xs" />
          </button>
        )}
        {(usuario?.uid === c.autorUid || ehAdmin) && (
          <button
            type="button"
            onClick={() => apagar(c)}
            aria-label="Apagar comentário"
            className="h-8 w-8 shrink-0 cursor-pointer rounded-full text-foreground-muted active:bg-foreground/10"
          >
            <FaTrash aria-hidden="true" className="mx-auto" />
          </button>
        )}
      </div>
    );
  };

  return (
    <IonPage>
      <AppHeader titulo="Publicação" voltar="/feed" />

      <IonContent fullscreen>
        <main id="conteudo" className="mx-auto max-w-2xl pb-6">
          {post === undefined && (
            <div className="h-40 animate-pulse bg-foreground/5" aria-busy="true">
              <span className="sr-only">Carregando publicação...</span>
            </div>
          )}

          {(post === null || !id) && (
            <div className="px-6 py-16 text-center">
              <p className="font-bold text-foreground">Esta publicação não existe mais.</p>
              <Link to="/feed" className="mt-3 inline-block font-bold text-primary-text">Voltar para o feed</Link>
            </div>
          )}

          {post && (
            <>
              <PostCard
                post={post}
                completo
                onErro={(m) => mostrarAviso('erro', m)}
                onApagado={() => navigate('/feed', { replace: true })}
                onAviso={(m) => mostrarAviso('sucesso', m)}
              />

              <h2 className="px-4 pb-1 pt-4 text-sm font-bold uppercase tracking-wider text-foreground-muted">
                Comentários
              </h2>

              {raizes.length === 0 ? (
                <p className="px-4 py-6 text-sm text-foreground-muted">Nenhum comentário ainda. Comece a conversa!</p>
              ) : (
                <ul>
                  {raizes.map((c) => (
                    <li key={c.id} className="border-b border-border">
                      {renderComentario(c)}
                      {(respostasDe[c.id] || []).length > 0 && (
                        <ul className="ml-12 border-l-2 border-border">
                          {respostasDe[c.id].map((r) => (
                            <li key={r.id}>{renderComentario(r, true)}</li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </main>
      </IonContent>

      {post && (
        <IonFooter className="ion-no-border">
          {usuario ? (
            <div className="border-t border-border bg-card">
            {respondendo && (
              <p className="flex items-center gap-2 px-4 pt-2 text-xs text-foreground-muted">
                <FaReply aria-hidden="true" /> Respondendo a <strong className="text-foreground">{respondendo.autorNome}</strong>
                <button type="button" onClick={() => { setRespondendo(null); setTexto(''); }} aria-label="Cancelar resposta" className="ml-auto cursor-pointer p-1">
                  <FaXmark aria-hidden="true" />
                </button>
              </p>
            )}
            {mencoes.painel && <div className="px-3">{mencoes.painel}</div>}
            <form onSubmit={enviar} className="flex items-end gap-2 px-3 py-2 pb-[max(0.5rem,var(--ion-safe-area-bottom))]">
              <label htmlFor="comentario" className="sr-only">Escreva um comentário</label>
              <div className="min-w-0 flex-1">
                <CampoRevisado
                  id="comentario"
                  ref={campoComentario}
                  value={texto}
                  onChange={mencoes.aoMudar}
                  onSelect={mencoes.aoSelecionar}
                  maxLength={FEED.limiteComentario}
                  rows={1}
                  alturaMaxima={112}
                  balaoAcima
                  placeholder="Escreva um comentário..."
                  caixaClassName="rounded-2xl border border-border bg-background focus-within:border-primary"
                  className="min-h-10 px-4 py-2 text-[16px] leading-snug text-foreground placeholder:text-foreground-muted/70"
                />
              </div>
              <button
                type="submit"
                disabled={!texto.trim() || enviando}
                aria-label="Enviar comentário"
                className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-primary-dark text-white disabled:opacity-40 dark:text-slate-950"
              >
                <FaPaperPlane aria-hidden="true" />
              </button>
            </form>
            </div>
          ) : (
            <div className="border-t border-border bg-card px-4 py-3 text-center text-sm">
              <Link to={`/login?voltar=/post?id=${id}`} className="font-bold text-primary-text">Entre para comentar</Link>
            </div>
          )}
        </IonFooter>
      )}

      {denunciando && (
        <Denunciar
          alvo={{ tipo: 'comentario', id: denunciando.id, postId: id, autorUid: denunciando.autorUid, resumo: denunciando.texto }}
          onFechar={() => setDenunciando(null)}
          onEnviada={() => mostrarAviso('sucesso', 'Denúncia enviada. Obrigado!')}
          onErro={(m) => mostrarAviso('erro', m)}
        />
      )}

      <Aviso aviso={aviso} onFechar={fecharAviso} />
    </IonPage>
  );
}
