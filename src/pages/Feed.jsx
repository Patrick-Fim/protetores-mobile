import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  IonContent,
  IonInfiniteScroll,
  IonInfiniteScrollContent,
  IonPage,
  IonRefresher,
  IonRefresherContent,
} from '@ionic/react';
import { FaComments, FaRightToBracket } from 'react-icons/fa6';
import AppHeader from '../components/AppHeader';
import NovoPost from '../components/NovoPost';
import PostCard from '../components/PostCard';
import Aviso, { useAviso } from '../components/Aviso';
import { ouvirFeed, pontuacaoPost } from '../lib/feed';
import { useAuth } from '../context/AuthContext';

const POR_PAGINA = 20;

const ABAS = [
  { id: 'recentes', rotulo: 'Recentes' },
  { id: 'alta', rotulo: 'Em alta' },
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
  const [quantidade, setQuantidade] = useState(POR_PAGINA);
  const [posts, setPosts] = useState(null);
  const [erro, setErro] = useState('');
  const [aba, setAba] = useState('recentes');
  const [versao, setVersao] = useState(0);
  const [aviso, mostrarAviso, fecharAviso] = useAviso();

  useEffect(() => {
    setErro('');
    return ouvirFeed(
      quantidade,
      setPosts,
      (falha) => {
        setErro(
          falha?.code === 'permission-denied'
            ? 'O feed ainda não foi liberado no servidor (regras do Firestore).'
            : 'Não foi possível carregar o feed. Verifique sua conexão.'
        );
        setPosts((atual) => atual || []);
      }
    );
  }, [quantidade, versao]);

  const lista = useMemo(() => {
    if (!posts) return null;
    if (aba === 'recentes') return posts;
    const agora = Date.now();
    return [...posts].sort((a, b) => pontuacaoPost(b, agora) - pontuacaoPost(a, agora));
  }, [posts, aba]);

  const temMais = posts && posts.length >= quantidade;

  return (
    <IonPage>
      <AppHeader titulo="Feed" />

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
            {ABAS.map((item) => (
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

          {!carregando && usuario && (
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
                <p className="mt-3 font-bold text-foreground">Ainda não há publicações.</p>
                <p className="mt-1 text-sm text-foreground-muted">Seja o primeiro a contar o que está acontecendo na sua região!</p>
              </div>
            )
          ) : (
            lista.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                onErro={(m) => mostrarAviso('erro', m)}
                onApagado={() => mostrarAviso('sucesso', 'Publicação apagada.')}
              />
            ))
          )}

          <IonInfiniteScroll
            disabled={!temMais}
            onIonInfinite={(e) => {
              setQuantidade((q) => q + POR_PAGINA);
              setTimeout(() => e.target.complete(), 500);
            }}
          >
            <IonInfiniteScrollContent loadingText="Carregando mais..." />
          </IonInfiniteScroll>
        </main>
      </IonContent>

      <Aviso aviso={aviso} onFechar={fecharAviso} />
    </IonPage>
  );
}
