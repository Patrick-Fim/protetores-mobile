import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  IonContent,
  IonPage,
  IonRefresher,
  IonRefresherContent,
} from '@ionic/react';
import { FaComments, FaRightToBracket, FaMagnifyingGlass, FaHashtag, FaXmark, FaArrowTrendUp } from 'react-icons/fa6';
import AppHeader from '../components/AppHeader';
import NovoPost from '../components/NovoPost';
import Stories from '../components/Stories';
import PostCard from '../components/PostCard';
import Aviso, { useAviso } from '../components/Aviso';
import { assuntosEmAlta, filtrarPosts, ouvirFeed, ouvirPostsPorTag, pontuacaoPost } from '../lib/feed';
import { buscarProtetores } from '../lib/servicos';
import { useParametro } from '../lib/rotas';
import CampoBusca from '../components/CampoBusca';
import Avatar from '../components/Avatar';
import LinkPerfil from '../components/LinkPerfil';
import { useAuth } from '../context/AuthContext';
import { useAmigos } from '../context/AmigosContext';

const POR_PAGINA = 20;

// Fim da lista: quando a pessoa chega perto (uns 800 px antes), pede a próxima parte das publicações.
// (O IonInfiniteScroll não disparava, e o feed ficava preso nas 20 primeiras.)
function CarregarMais({ temMais, carregando, onCarregar }) {
  const marcador = useRef(null);
  const chamar = useRef(onCarregar);
  chamar.current = onCarregar;

  useEffect(() => {
    if (!temMais || carregando || !marcador.current) return undefined;
    const observador = new IntersectionObserver((entradas) => entradas[0].isIntersecting && chamar.current(), { rootMargin: '800px 0px' });
    observador.observe(marcador.current);
    return () => observador.disconnect();
  }, [temMais, carregando]);

  if (!temMais) return null;
  return (
    <div ref={marcador} className="flex justify-center px-4 py-6">
      {carregando ? (
        <p className="flex items-center gap-2 text-sm text-foreground-muted" aria-live="polite">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" aria-hidden="true" />
          Carregando mais publicações...
        </p>
      ) : (
        <button type="button" onClick={onCarregar} className="cursor-pointer rounded-full border border-border px-4 py-2 text-sm font-bold text-primary-text active:scale-95">
          Carregar mais
        </button>
      )}
    </div>
  );
}

const ABAS = [
  { id: 'recentes', rotulo: 'Recentes' },
  { id: 'alta', rotulo: 'Em alta' },
  { id: 'amigos', rotulo: 'Amigos' },
];

function Esqueleto() {
  return (
    <div className="flex gap-3 border-b border-border px-4 py-4" aria-hidden="true">
      <div className="h-11 w-11 shrink-0 animate-pulse rounded-full bg-foreground/10" />
      <div className="flex-1 space-y-2">
        <div className="h-3 w-1/3 animate-pulse rounded bg-foreground/10" />
        <div className="h-3 w-full animate-pulse rounded bg-foreground/10" />
        <div className="h-3 w-2/3 animate-pulse rounded bg-foreground/10" />
      </div>
    </div>
  );
}

// Feed: publicações dos protetores em tempo real, no estilo de rede social.
export default function Feed() {
  const { usuario, carregando } = useAuth();
  const { amigos, bloqueados } = useAmigos();
  const [quantidade, setQuantidade] = useState(POR_PAGINA);
  const [posts, setPosts] = useState(null);
  const [carregandoMais, setCarregandoMais] = useState(false);
  const [erro, setErro] = useState('');
  const [aba, setAba] = useState('recentes');
  const [versao, setVersao] = useState(0);
  const [aviso, mostrarAviso, fecharAviso] = useAviso();
  const navigate = useNavigate();
  const tag = useParametro('/feed', 'tag');
  const [postsTag, setPostsTag] = useState(null);
  const [buscaAberta, setBuscaAberta] = useState(false);
  const [busca, setBusca] = useState('');
  const [pessoas, setPessoas] = useState([]);

  // Feed de uma #tag (aberta pelo link na publicação ou pelos assuntos em alta).
  useEffect(() => {
    if (!tag) {
      setPostsTag(null);
      return undefined;
    }
    setPostsTag(null);
    return ouvirPostsPorTag(tag, setPostsTag, () => setPostsTag([]));
  }, [tag, versao]);

  // Busca de pessoas (com uma pausa para não buscar a cada letra).
  useEffect(() => {
    const termo = busca.trim();
    if (termo.length < 2 || termo.startsWith('#')) {
      setPessoas([]);
      return undefined;
    }
    const t = setTimeout(() => buscarProtetores(termo).then((r) => setPessoas(r.slice(0, 8))).catch(() => setPessoas([])), 350);
    return () => clearTimeout(t);
  }, [busca]);

  const emAlta = useMemo(() => assuntosEmAlta(posts), [posts]);
  const abrirTag = (t) => {
    setBusca('');
    setBuscaAberta(false);
    navigate(`/feed?tag=${encodeURIComponent(t)}`);
  };

  useEffect(() => {
    setErro('');
    return ouvirFeed(
      quantidade,
      (lista) => {
        setPosts(lista);
        setCarregandoMais(false);
      },
      (falha) => {
        setErro(
          falha?.code === 'permission-denied'
            ? 'O feed ainda não foi liberado no servidor (regras do Firestore).'
            : 'Não foi possível carregar o feed. Verifique sua conexão.'
        );
        setPosts((atual) => atual || []);
        setCarregandoMais(false);
      }
    );
  }, [quantidade, versao]);

  const lista = useMemo(() => {
    const base = tag ? postsTag : posts;
    if (!base) return null;
    // Some quem você bloqueou; na aba Amigos, só seus amigos e você.
    const doAmigos = new Set([usuario?.uid, ...amigos.map((a) => a.uid)]);
    const filtrados = filtrarPosts(base, busca.replace(/^#/, '')).filter(
      (p) => !bloqueados.includes(p.autorUid) && (aba !== 'amigos' || doAmigos.has(p.autorUid))
    );
    if (aba !== 'alta') return filtrados;
    const agora = Date.now();
    return [...filtrados].sort((a, b) => pontuacaoPost(b, agora) - pontuacaoPost(a, agora));
  }, [posts, postsTag, tag, busca, aba, amigos, bloqueados, usuario]);

  const temMais = Boolean(!tag && !busca && posts && posts.length >= quantidade);
  const carregarMais = () => {
    if (carregandoMais) return;
    setCarregandoMais(true);
    setQuantidade((q) => q + POR_PAGINA);
  };

  return (
    <IonPage>
      <AppHeader
        titulo="Feed"
        acoes={
          <button
            type="button"
            onClick={() => setBuscaAberta((v) => !v)}
            aria-label="Buscar no feed"
            aria-expanded={buscaAberta}
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-foreground transition active:scale-95 active:bg-foreground/10"
          >
            <FaMagnifyingGlass aria-hidden="true" />
          </button>
        }
      />

      <IonContent fullscreen>
        <IonRefresher
          slot="fixed"
          onIonRefresh={(e) => {
            setVersao((v) => v + 1);
            setTimeout(() => e.detail.complete(), 600);
          }}
        >
          <IonRefresherContent />
        </IonRefresher>

        <main id="conteudo" className="mx-auto max-w-2xl pb-24">
          <div className="sticky top-0 z-10 flex border-b border-border bg-card/90 backdrop-blur-md" role="tablist" aria-label="Ordenar publicações">
            {ABAS.filter((item) => usuario || item.id !== 'amigos').map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={aba === item.id}
                onClick={() => setAba(item.id)}
                className={`relative flex-1 cursor-pointer py-3 text-sm font-bold transition ${
                  aba === item.id ? 'text-foreground' : 'text-foreground-muted'
                }`}
              >
                {item.rotulo}
                {aba === item.id && <span className="absolute inset-x-1/3 bottom-0 h-1 rounded-full bg-primary" aria-hidden="true" />}
              </button>
            ))}
          </div>

          {buscaAberta && (
            <div className="border-b border-border px-4 py-3 animate-fadeIn">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (busca.trim().startsWith('#') && busca.trim().length > 2) abrirTag(busca.trim().slice(1));
                }}
              >
                <CampoBusca
                  id="busca-feed"
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  placeholder="Buscar publicações, pessoas ou #tags"
                  rotulo="Buscar no feed"
                />
              </form>
              {pessoas.length > 0 && (
                <div className="mt-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-foreground-muted">Pessoas</p>
                  <div className="-mx-1 mt-2 flex gap-3 overflow-x-auto px-1 pb-1">
                    {pessoas.map((p) => (
                      <LinkPerfil key={p.uid} uid={p.uid} className="flex w-16 shrink-0 flex-col items-center gap-1 text-center text-inherit no-underline">
                        <Avatar nome={p.nome} anel={p.anel} fotoId={p.avatarId} />
                        <span className="w-full truncate text-xs font-semibold text-foreground">{p.nome}</span>
                      </LinkPerfil>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {!tag && !buscaAberta && (
            <Stories key={versao} onErro={(m) => mostrarAviso('erro', m)} onPublicado={() => mostrarAviso('sucesso', 'Story publicado! Ele some em 24 horas.')} />
          )}

          {tag ? (
            <div className="flex items-center gap-3 border-b border-border bg-primary/5 px-4 py-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-dark text-white dark:text-slate-950">
                <FaHashtag aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-black text-foreground">#{tag}</p>
                <p className="text-xs text-foreground-muted">
                  {postsTag ? `${postsTag.length} ${postsTag.length === 1 ? 'publicação' : 'publicações'}` : 'Carregando...'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/feed')}
                aria-label="Voltar para o feed completo"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-foreground-muted hover:bg-foreground/5"
              >
                <FaXmark aria-hidden="true" />
              </button>
            </div>
          ) : (
            emAlta.length > 0 && (
              <div className="flex items-center gap-2 overflow-x-auto border-b border-border px-4 py-2.5" aria-label="Assuntos em alta">
                <span className="flex shrink-0 items-center gap-1 text-xs font-bold text-foreground-muted">
                  <FaArrowTrendUp aria-hidden="true" /> Em alta
                </span>
                {emAlta.map(({ tag: t, total }) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => abrirTag(t)}
                    className="shrink-0 cursor-pointer rounded-full border border-border bg-card px-3 py-1 text-xs font-bold text-primary-text active:scale-95"
                  >
                    #{t} <span className="font-normal text-foreground-muted">{total}</span>
                  </button>
                ))}
              </div>
            )
          )}

          {!carregando && usuario && !tag && (
            <NovoPost onPublicado={() => mostrarAviso('sucesso', 'Publicado! +5 XP para você e seu time')} onErro={(m) => mostrarAviso('erro', m)} />
          )}

          {!carregando && !usuario && (
            <div className="flex items-center gap-3 border-b border-border bg-primary/5 px-4 py-4">
              <FaComments aria-hidden="true" className="shrink-0 text-2xl text-primary-text" />
              <p className="flex-1 text-sm text-foreground">Entre para publicar, curtir e comentar com outros protetores.</p>
              <Link to="/login?voltar=/feed" className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-primary-dark px-3.5 py-2 text-sm font-bold text-white dark:text-slate-950">
                <FaRightToBracket aria-hidden="true" /> Entrar
              </Link>
            </div>
          )}

          {erro && <p role="alert" className="px-4 py-3 text-sm font-semibold text-danger-text">{erro}</p>}

          {lista === null ? (
            <div aria-busy="true">
              <Esqueleto />
              <Esqueleto />
              <Esqueleto />
              <span className="sr-only">Carregando publicações...</span>
            </div>
          ) : lista.length === 0 ? (
            !erro && (
              <div className="px-6 py-16 text-center">
                <FaComments aria-hidden="true" className="mx-auto text-4xl text-primary-text/60" />
                <p className="mt-3 font-bold text-foreground">
                  {busca || tag ? 'Nada encontrado.' : aba === 'amigos' ? 'Seus amigos ainda não publicaram.' : 'Ainda não há publicações.'}
                </p>
                <p className="mt-1 text-sm text-foreground-muted">
                  {busca || tag
                    ? 'Tente outra palavra ou #tag.'
                    : aba === 'amigos'
                      ? 'Adicione protetores como amigos para ver as publicações deles aqui.'
                      : 'Seja o primeiro a contar o que está acontecendo na sua região!'}
                </p>
              </div>
            )
          ) : (
            lista.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                onErro={(m) => mostrarAviso('erro', m)}
                onApagado={() => mostrarAviso('sucesso', 'Publicação apagada.')}
                onAviso={(m) => mostrarAviso('sucesso', m)}
              />
            ))
          )}

          <CarregarMais temMais={temMais} carregando={carregandoMais} onCarregar={carregarMais} />
          {!tag && !busca && posts && posts.length > 0 && !temMais && (
            <p className="px-4 py-8 text-center text-sm text-foreground-muted">Você chegou ao fim do feed 🌱</p>
          )}
        </main>
      </IonContent>

      <Aviso aviso={aviso} onFechar={fecharAviso} />
    </IonPage>
  );
}
