import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { IonContent, IonFooter, IonPage } from '@ionic/react';
import { FaPaperPlane, FaTrash, FaFlag } from 'react-icons/fa6';
import Denunciar from '../components/Denunciar';
import { ocultoPorDenuncias, removerConteudo, useEhAdmin } from '../lib/moderacao';
import AppHeader from '../components/AppHeader';
import Avatar from '../components/Avatar';
import CampoRevisado from '../components/RevisaoTexto';
import LinkPerfil from '../components/LinkPerfil';
import PostCard from '../components/PostCard';
import Aviso, { useAviso } from '../components/Aviso';
import { FEED, apagarComentario, comentar, ouvirComentarios, ouvirPost } from '../lib/feed';
import { getRing } from '../lib/rings';
import { tempoRelativo } from '../lib/datas';
import { useAuth } from '../context/AuthContext';
import { useParametro } from '../lib/rotas';

// Uma publicação com todos os comentários e a caixa para comentar.
export default function Post() {
  const navigate = useNavigate();
  const id = useParametro('/post', 'id');
  const { usuario, perfil } = useAuth();
  const [post, setPost] = useState(undefined);
  const [comentarios, setComentarios] = useState([]);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [denunciando, setDenunciando] = useState(null);
  const [revelados, setRevelados] = useState([]);
  const ehAdmin = useEhAdmin(usuario?.uid);
  const [aviso, mostrarAviso, fecharAviso] = useAviso();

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
      await comentar(id, texto, perfil, post?.autorUid);
      setTexto('');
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

              {comentarios.length === 0 ? (
                <p className="px-4 py-6 text-sm text-foreground-muted">Nenhum comentário ainda. Comece a conversa!</p>
              ) : (
                <ul>
                  {comentarios.map((c) => {
                    const ring = getRing(c.autorAnel);
                    return (
                      <li key={c.id} className="flex gap-3 border-b border-border px-4 py-3">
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
                            <p className="mt-0.5 whitespace-pre-wrap break-words text-[15px] text-foreground">{c.texto}</p>
                          )}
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
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}
        </main>
      </IonContent>

      {post && (
        <IonFooter className="ion-no-border">
          {usuario ? (
            <form onSubmit={enviar} className="flex items-end gap-2 border-t border-border bg-card px-3 py-2 pb-[max(0.5rem,var(--ion-safe-area-bottom))]">
              <label htmlFor="comentario" className="sr-only">Escreva um comentário</label>
              <div className="min-w-0 flex-1">
                <CampoRevisado
                  id="comentario"
                  value={texto}
                  onChange={(e) => setTexto(e.target.value)}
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
