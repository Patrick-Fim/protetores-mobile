import { useEffect, useMemo, useRef, useState } from 'react';
import { gifValido } from '../lib/gifs';
import { Link, useNavigate } from 'react-router-dom';
import { IonContent, IonFooter, IonPage } from '@ionic/react';
import { FaPaperPlane, FaTrash, FaFlag, FaHeart, FaRegHeart, FaReply, FaXmark, FaRegFaceSmile, FaImage } from 'react-icons/fa6';
import PainelExpressoes from '../components/PainelExpressoes';
import { usePresenca } from '../lib/animacoes';
import ImagemSalva from '../components/ImagemSalva';
import { GradeMidias } from '../components/MidiaSalva';
import { useAnexoMidia, PreviaAnexoMidia } from '../components/AnexoMidia';
import { PROPORCOES, useEscolherERecortar } from '../components/RecortarImagem';
import { comprimirImagem } from '../lib/imagens';
import { apagarMidia, midiasDe } from '../lib/midias';
import { escolherArquivo } from '../lib/midia';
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
  // Anexos do comentário: foto OU vídeos/GIFs; figurinha e GIF do GIPHY vão na hora pelo painel.
  const [imagem, setImagem] = useState(null);
  const [preparandoImagem, setPreparandoImagem] = useState(false);
  const [painelAberto, setPainelAberto] = useState(false);
  const [painelMontado, painelSaindo] = usePresenca(painelAberto, 180);
  const [abaPainel, setAbaPainel] = useState('emoji');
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

  const avisarErro = (m) => mostrarAviso('erro', m);
  const anexo = useAnexoMidia(avisarErro);

  const escolherFoto = async (arquivo) => {
    anexo.limpar();
    try {
      setPreparandoImagem(true);
      setImagem(await comprimirImagem(arquivo, 'chat'));
    } catch (erro) {
      avisarErro(erro.message);
    } finally {
      setPreparandoImagem(false);
    }
  };

  const [abrirFoto, janelaRecorte] = useEscolherERecortar(escolherFoto, avisarErro, {
    proporcoes: [PROPORCOES.original, PROPORCOES.quadrado, PROPORCOES.retrato, PROPORCOES.paisagem],
    onMidia: (arquivo) => {
      setImagem(null);
      anexo.anexar(arquivo);
    },
  });

  const dadosResposta = () =>
    respondendo ? { id: respondendo.respostaA?.id || respondendo.id, autorUid: respondendo.autorUid, autorNome: respondendo.autorNome } : null;

  // Figurinha ou GIF do GIPHY: vai na hora (junto com o @ da resposta, se houver).
  const enviarRapido = async (extra) => {
    try {
      await comentar(id, texto, perfil, post?.autorUid, { respostaA: dadosResposta(), mencoes: mencoes.mencoes(), ...extra });
      setTexto('');
      setRespondendo(null);
      setPainelAberto(false);
    } catch (erro) {
      avisarErro(erro.message);
    }
  };

  const abrirPainel = (aba) => {
    if (painelAberto && abaPainel === aba) return setPainelAberto(false);
    setAbaPainel(aba);
    setPainelAberto(true);
  };

  const podeEnviar = (texto.trim() || imagem || anexo.temMidia) && !enviando && !preparandoImagem && !anexo.ocupado;

  const enviar = async (e) => {
    e.preventDefault();
    if (!podeEnviar) return;
    let midias = [];
    try {
      setEnviando(true);
      midias = anexo.temMidia ? await anexo.enviar() : [];
      await comentar(id, texto, perfil, post?.autorUid, { respostaA: dadosResposta(), mencoes: mencoes.mencoes(), imagem, midias });
      setTexto('');
      setImagem(null);
      anexo.limpar();
      setPainelAberto(false);
      setRespondendo(null);
    } catch (erro) {
      midias.forEach((m) => apagarMidia(m.id));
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
            <>
              {c.texto && (
                <p className="mt-0.5 whitespace-pre-wrap break-words text-[15px] text-foreground">
                  <TextoComTags texto={c.texto} mencoes={c.mencoes} />
                </p>
              )}
              {c.imagemId && <ImagemSalva id={c.imagemId} alt="Imagem do comentário" className="mt-1.5 max-h-72 max-w-full rounded-xl border border-border object-contain" />}
              {c.figurinha?.imagemId && <ImagemSalva id={c.figurinha.imagemId} alt="Figurinha" className="mt-1 h-28 w-28 object-contain" />}
              {gifValido(c.gif) && (
                <img
                  src={c.gif.url}
                  alt="GIF"
                  loading="lazy"
                  style={c.gif.largura && c.gif.altura ? { aspectRatio: `${c.gif.largura} / ${c.gif.altura}` } : undefined}
                  className="mt-1.5 max-h-60 w-56 max-w-full rounded-xl object-cover"
                />
              )}
              <GradeMidias midias={midiasDe(c)} maxAltura="18rem" className="mt-1.5 max-w-xs rounded-xl" />
            </>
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
            {janelaRecorte}
            {painelMontado && (
              <div className="px-3 pt-2">
                <PainelExpressoes
                  key={abaPainel}
                  usuarioUid={usuario?.uid}
                  abaInicial={abaPainel}
                  onEmoji={(emoji) => setTexto((t) => (t + emoji).slice(0, FEED.limiteComentario))}
                  onFechar={() => setPainelAberto(false)}
                  saindo={painelSaindo}
                  onGif={(gif) => enviarRapido({ gif })}
                  onGifDoCelular={() =>
                    escolherArquivo('image/gif').then((arquivo) => {
                      if (!arquivo) return;
                      setImagem(null);
                      anexo.anexar(arquivo);
                    })
                  }
                  onFigurinha={(imagemId) => enviarRapido({ figurinha: { imagemId } })}
                  onErro={avisarErro}
                  onAviso={(m) => mostrarAviso('sucesso', m)}
                />
              </div>
            )}
            {(imagem || preparandoImagem) && (
              <div className="flex items-center gap-3 px-4 pt-2">
                {imagem ? (
                  <div className="relative">
                    <img src={imagem} alt="Imagem do comentário" className="h-16 w-16 rounded-xl border border-border object-cover" />
                    <button
                      type="button"
                      onClick={() => setImagem(null)}
                      aria-label="Remover imagem"
                      className="absolute -right-2 -top-2 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-foreground text-xs text-background"
                    >
                      <FaXmark aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <div className="h-16 w-16 animate-pulse rounded-xl bg-foreground/10" />
                )}
                <p className="text-xs text-foreground-muted">{imagem ? 'Foto pronta.' : 'Preparando a foto...'}</p>
              </div>
            )}
            {anexo.itens.length > 0 && (
              <div className="px-4 pt-2">
                <PreviaAnexoMidia anexo={anexo} compacto />
              </div>
            )}
            {/* Igual ao chat: um botão só para emoji, GIF e figurinhas (à esquerda, dentro do campo) e o de anexar à direita. */}
            <form onSubmit={enviar} className="px-3 py-2 pb-[max(0.5rem,var(--ion-safe-area-bottom))]">
              <label htmlFor="comentario" className="sr-only">Escreva um comentário</label>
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
                placeholder="Comentário"
                caixaClassName="rounded-2xl border border-border bg-background focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/30"
                className="min-h-11 py-2.5 pr-1 text-[16px] leading-snug text-foreground placeholder:text-foreground-muted/70"
                antes={
                  <button
                    type="button"
                    onClick={() => abrirPainel(abaPainel)}
                    data-abre-painel
                    aria-label="Emojis, GIFs e figurinhas"
                    aria-expanded={painelAberto}
                    className={`flex h-11 w-10 shrink-0 cursor-pointer items-center justify-center text-lg transition ${painelAberto ? 'text-primary-text' : 'text-foreground-muted'}`}
                  >
                    <FaRegFaceSmile aria-hidden="true" />
                  </button>
                }
                depois={
                  <button
                    type="button"
                    onClick={abrirFoto}
                    disabled={preparandoImagem || enviando || anexo.cheio}
                    aria-label="Anexar foto, vídeo ou GIF"
                    className="flex h-11 w-10 shrink-0 cursor-pointer items-center justify-center text-foreground-muted transition disabled:opacity-50"
                  >
                    <FaImage aria-hidden="true" />
                  </button>
                }
                aoLado={
                  <button
                    type="submit"
                    disabled={!podeEnviar}
                    aria-label="Enviar comentário"
                    className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-primary-dark text-white shadow-sm transition active:scale-90 disabled:opacity-40 dark:text-slate-950"
                  >
                    <FaPaperPlane aria-hidden="true" />
                  </button>
                }
              />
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
