import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { raizPortal } from '../lib/portal';
import { Link, useNavigate } from 'react-router-dom';
import { IonContent, IonPage, IonRefresher, IonRefresherContent } from '@ionic/react';
import {
  FaLocationDot,
  FaCalendarDays,
  FaTriangleExclamation,
  FaRotateRight,
  FaXmark,
  FaChevronRight,
  FaRegNewspaper,
  FaLeaf,
  FaMedal,
  FaCircleCheck,
  FaFlag,
  FaBan,
} from 'react-icons/fa6';
import AppHeader from '../components/AppHeader';
import Avatar from '../components/Avatar';
import ImagemSalva from '../components/ImagemSalva';
import Foguinho from '../components/Foguinho';
import BotaoAmizade from '../components/BotaoAmizade';
import PostCard from '../components/PostCard';
import GradeConquistas, { listarConquistas } from '../components/GradeConquistas';
import Aviso, { useAviso } from '../components/Aviso';
import Denunciar from '../components/Denunciar';
import { useAuth } from '../context/AuthContext';
import { useAmigos } from '../context/AmigosContext';
import { carregarPerfilVisitado, listarMissoes } from '../lib/servicos';
import { ouvirPostsDoAutor } from '../lib/feed';
import { getRing } from '../lib/rings';
import { nivelDe } from '../lib/gamificacao';
import { classeItem } from '../lib/loja';
import { ehVerificado } from '../lib/ligas';
import { SeloLiga, SeloVerificado } from '../components/Selos';
import { diasDesde } from '../lib/datas';
import { missaoConcluida } from '../lib/missoes';
import { linkPerfil } from '../lib/perfis';
import { useParametro, useTelaAtiva, useVoltarAndroid } from '../lib/rotas';

const ABAS = [
  { id: 'posts', rotulo: 'Publicações', Icon: FaRegNewspaper },
  { id: 'missoes', rotulo: 'Missões', Icon: FaLeaf },
  { id: 'conquistas', rotulo: 'Conquistas', Icon: FaMedal },
];

function LinhaMissao({ missao, detalhe }) {
  const ring = getRing(missao.ring);
  const Icon = ring.Icon;
  return (
    <li>
      <Link to={`/missao?id=${missao.id}`} className="flex items-center gap-3 px-4 py-3 active:bg-foreground/5">
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white dark:text-slate-950 ${ring.bg}`}>
          <Icon aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-bold text-foreground">{missao.title}</span>
          <span className="block truncate text-xs text-foreground-muted">
            {missao.location}
            {detalhe && ` · ${detalhe}`}
          </span>
        </span>
        <FaChevronRight aria-hidden="true" className="text-xs text-foreground-muted" />
      </Link>
    </li>
  );
}

function GrupoMissoes({ titulo, missoes, detalhe }) {
  if (!missoes.length) return null;
  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-card">
      <h3 className="border-b border-border px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-foreground-muted">
        {titulo} ({missoes.length})
      </h3>
      <ul className="divide-y divide-border">
        {missoes.map((m) => (
          <LinhaMissao key={m.id} missao={m} detalhe={detalhe?.(m)} />
        ))}
      </ul>
    </section>
  );
}

// Perfil público de outro protetor, como numa rede social:
// foto, banner, bio, nível, publicações, missões e conquistas.
export default function Protetor() {
  const navigate = useNavigate();
  const uid = useParametro('/protetor', 'uid');
  const ativa = useTelaAtiva('/protetor');
  const { usuario } = useAuth();
  const { estadoCom, statusDe, bloqueou, bloquear, desbloquear } = useAmigos();
  const [bloqueando, setBloqueando] = useState(false);

  // Bloquear desfaz a amizade e esconde tudo dessa pessoa; desbloquear volta ao normal.
  const alternarBloqueio = async () => {
    const jaBloqueado = bloqueou(uid);
    if (!jaBloqueado && !window.confirm('Bloquear este protetor? Vocês deixam de ser amigos, ele não poderá te mandar mensagens nem pedidos e as publicações dele somem para você.')) return;
    try {
      setBloqueando(true);
      await (jaBloqueado ? desbloquear(uid) : bloquear(uid));
    } catch (e) {
      window.alert(e.message);
    } finally {
      setBloqueando(false);
    }
  };

  const [perfil, setPerfil] = useState(undefined); // undefined = carregando, null = não existe
  const [erro, setErro] = useState('');
  const [missoes, setMissoes] = useState([]);
  const [posts, setPosts] = useState(null);
  const [aba, setAba] = useState('posts');
  const [fotoAberta, setFotoAberta] = useState(false);
  useVoltarAndroid(fotoAberta, () => setFotoAberta(false), 190);
  const [denunciando, setDenunciando] = useState(false);
  const [aviso, mostrarAviso, fecharAviso] = useAviso();

  // O próprio perfil fica na aba Perfil.
  useEffect(() => {
    if (ativa && usuario && uid === usuario.uid) navigate('/perfil', { replace: true });
  }, [ativa, usuario, uid, navigate]);

  const carregar = useCallback(async () => {
    if (!uid) return setPerfil(null);
    try {
      setErro('');
      const [dados, lista] = await Promise.all([carregarPerfilVisitado(uid), listarMissoes().catch(() => [])]);
      setPerfil(dados);
      setMissoes(lista);
    } catch (falha) {
      setErro(falha.message || 'Não foi possível carregar o perfil.');
    }
  }, [uid]);

  useEffect(() => {
    setPerfil(undefined);
    setPosts(null);
    setAba('posts');
    carregar();
    if (!uid) return undefined;
    return ouvirPostsDoAutor(uid, setPosts, () => setPosts([]));
  }, [uid, carregar]);

  useEffect(() => {
    if (!fotoAberta) return undefined;
    const aoTeclar = (e) => e.key === 'Escape' && setFotoAberta(false);
    window.addEventListener('keydown', aoTeclar);
    return () => window.removeEventListener('keydown', aoTeclar);
  }, [fotoAberta]);

  const atualizar = async (e) => {
    await carregar();
    e.detail.complete();
  };

  const renderConteudo = () => {
    if (erro) {
      return (
        <div role="alert" className="mx-4 mt-6 rounded-2xl border border-danger-text/30 bg-danger-text/5 p-5 text-center">
          <FaTriangleExclamation aria-hidden="true" className="mx-auto text-2xl text-danger-text" />
          <p className="mt-2 text-sm font-semibold text-foreground">{erro}</p>
          <button
            type="button"
            onClick={carregar}
            className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-full bg-primary-dark px-4 py-2 text-sm font-bold text-white dark:text-slate-950"
          >
            <FaRotateRight aria-hidden="true" /> Tentar novamente
          </button>
        </div>
      );
    }

    if (perfil === undefined) {
      return (
        <div aria-busy="true" className="animate-pulse">
          <div className="h-32 bg-foreground/10" />
          <div className="-mt-12 ml-4 h-24 w-24 rounded-full border-4 border-background bg-foreground/15" />
          <div className="mx-4 mt-4 h-6 w-48 rounded bg-foreground/10" />
          <div className="mx-4 mt-2 h-4 w-64 rounded bg-foreground/10" />
          <span className="sr-only">Carregando perfil...</span>
        </div>
      );
    }

    if (perfil === null) {
      return (
        <div className="px-6 py-16 text-center">
          <p className="font-bold text-foreground">Protetor não encontrado</p>
          <p className="mt-1 text-sm text-foreground-muted">Esta conta pode ter sido removida.</p>
          <Link to="/feed" className="mt-4 inline-block font-bold text-primary-text">Voltar para o feed</Link>
        </div>
      );
    }

    const ring = getRing(perfil.anel);
    const RingIcon = ring.Icon;
    const nivel = nivelDe(perfil.xp);
    const dias = diasDesde(perfil.criadoEm);
    const amigos = estadoCom(uid) === 'amigos';

    const criadas = missoes.filter((m) => m.creatorUid === uid);
    const concluidas = missoes.filter((m) => perfil.concluidas.includes(m.id));
    const participando = missoes.filter(
      (m) =>
        (perfil.engajadas.includes(m.id) || m.participantIds.includes(uid)) &&
        !perfil.concluidas.includes(m.id) &&
        !missaoConcluida(m)
    );
    const totalConquistas = listarConquistas(perfil).filter((c) => c.desbloqueada).length;

    const numeros = [
      { rotulo: 'Publicações', valor: posts?.length ?? '–', aba: 'posts' },
      { rotulo: 'Missões', valor: participando.length + concluidas.length, aba: 'missoes' },
      { rotulo: 'Concluídas', valor: perfil.concluidas.length, aba: 'missoes' },
      { rotulo: 'Conquistas', valor: totalConquistas, aba: 'conquistas' },
    ];

    return (
      <main id="conteudo" className="pb-8">
        {/* Banner */}
        <div className="relative h-32 overflow-hidden">
          {perfil.bannerId ? (
            <ImagemSalva id={perfil.bannerId} alt="" aria-hidden="true" className="h-full w-full object-cover" />
          ) : (
            <div aria-hidden="true" className={`h-full w-full ${classeItem(perfil.bannerLoja) || `bg-linear-to-br from-black/0 to-black/25 ${ring.bg}`}`} />
          )}
        </div>

        {/* Identidade */}
        <section className="px-4">
          <div className="flex items-end justify-between gap-3">
            <button
              type="button"
              onClick={() => perfil.avatarId && setFotoAberta(true)}
              aria-label={perfil.avatarId ? `Ver foto de ${perfil.nome}` : undefined}
              className={`relative z-10 -mt-12 shrink-0 rounded-full ${perfil.avatarId ? 'cursor-zoom-in active:scale-95' : 'cursor-default'} transition`}
            >
              <Avatar nome={perfil.nome} anel={perfil.anel} fotoId={perfil.avatarId} tamanho="lg" className="ring-4 ring-background" moldura={perfil.moldura} status={amigos ? statusDe(uid) : undefined} />
            </button>
            <div className="pb-1">
              {usuario ? (
                <div className="flex items-center gap-1">
                  {!bloqueou(uid) && <BotaoAmizade uid={uid} nome={perfil.nome} />}
                  {usuario.uid !== uid && (
                    <button
                      type="button"
                      onClick={alternarBloqueio}
                      disabled={bloqueando}
                      aria-label={bloqueou(uid) ? `Desbloquear ${perfil.nome}` : `Bloquear ${perfil.nome}`}
                      title={bloqueou(uid) ? 'Desbloquear' : 'Bloquear'}
                      className={bloqueou(uid)
                        ? 'flex cursor-pointer items-center gap-1.5 rounded-full bg-red-500/10 px-3 py-2 text-sm font-bold text-red-600 disabled:opacity-50'
                        : 'flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-foreground-muted hover:bg-foreground/5 hover:text-red-600 disabled:opacity-50'}
                    >
                      <FaBan aria-hidden="true" />
                      {bloqueou(uid) && 'Desbloquear'}
                    </button>
                  )}
                  {usuario.uid !== uid && (
                    <button
                      type="button"
                      onClick={() => setDenunciando(true)}
                      aria-label={`Denunciar perfil de ${perfil.nome}`}
                      className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-foreground-muted hover:bg-foreground/5 hover:text-red-600"
                    >
                      <FaFlag aria-hidden="true" />
                    </button>
                  )}
                </div>
              ) : (
                <Link to={`/login?voltar=${encodeURIComponent(linkPerfil(uid))}`} className="rounded-full bg-primary-dark px-4 py-2 text-sm font-bold text-white dark:text-slate-950">
                  Entrar para seguir
                </Link>
              )}
            </div>
          </div>

          <div className="mt-3">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className={`text-2xl font-black tracking-tight ${classeItem(perfil.corNome) || 'text-foreground'}`}>{perfil.nome}</h1>
              {ehVerificado(perfil) && <SeloVerificado className="text-xl" />}
              {perfil.sequenciaAtual > 0 && <Foguinho dias={perfil.sequenciaAtual} anel={perfil.anel} />}
              <SeloLiga xpMes={perfil.xpMes} />
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm">
              <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold text-white dark:text-slate-950 ${ring.bg}`}>
                <RingIcon aria-hidden="true" /> Time {ring.label}
              </span>
              {amigos && (
                <span className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-2 py-0.5 text-xs font-bold text-accent-text">
                  <FaCircleCheck aria-hidden="true" /> Amigos
                </span>
              )}
            </div>
            {perfil.bio && <p className="mt-3 whitespace-pre-wrap text-[15px] text-foreground">{perfil.bio}</p>}
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-foreground-muted">
              {perfil.cidade && (
                <span className="flex items-center gap-1.5">
                  <FaLocationDot aria-hidden="true" /> {perfil.cidade}
                </span>
              )}
              <span className="flex items-center gap-1.5">
                <FaCalendarDays aria-hidden="true" /> Protetor há {dias} {dias === 1 ? 'dia' : 'dias'}
              </span>
            </div>
          </div>

          {/* Nível */}
          <div className="mt-4 rounded-2xl border border-border bg-card p-4">
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-linear-to-br from-[#0096C7] to-[#2E7D32] font-display font-black text-white">
                  {nivel.numero}
                </span>
                <span className="font-bold text-foreground">{nivel.nome}</span>
              </span>
              <span className="font-bold text-foreground">{perfil.xp} XP</span>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-foreground/10">
              <div
                className="h-full rounded-full bg-linear-to-r from-[#0096C7] via-[#00AB39] to-[#2E7D32] animate-encher"
                style={{ width: `${Math.max(4, nivel.progresso * 100)}%` }}
              />
            </div>
          </div>

          {/* Números */}
          <div className="mt-4 grid grid-cols-4 divide-x divide-border rounded-2xl border border-border bg-card py-3">
            {numeros.map((n) => (
              <button key={n.rotulo} type="button" onClick={() => setAba(n.aba)} className="flex cursor-pointer flex-col items-center px-1">
                <span className="font-display text-lg font-black text-foreground">{n.valor}</span>
                <span className="text-[11px] font-semibold text-foreground-muted">{n.rotulo}</span>
              </button>
            ))}
          </div>
        </section>

        {/* Abas do perfil */}
        <div role="tablist" aria-label="Conteúdo do perfil" className="mt-5 flex border-b border-border">
          {ABAS.map(({ id, rotulo }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={aba === id}
              onClick={() => setAba(id)}
              className={`relative flex-1 cursor-pointer py-3 text-sm font-bold transition ${aba === id ? 'text-foreground' : 'text-foreground-muted'}`}
            >
              {rotulo}
              {aba === id && <span className="absolute inset-x-6 bottom-0 h-1 rounded-full bg-primary animate-scaleUp" />}
            </button>
          ))}
        </div>

        <div key={aba} role="tabpanel" className="animate-fadeIn">
          {aba === 'posts' &&
            (posts === null ? (
              <p className="p-6 text-center text-sm text-foreground-muted">Carregando publicações...</p>
            ) : posts.length === 0 ? (
              <p className="p-8 text-center text-sm text-foreground-muted">{perfil.nome} ainda não publicou nada.</p>
            ) : (
              posts.map((post) => (
                <PostCard key={post.id} post={post} onErro={(t) => mostrarAviso('erro', t)} onAviso={(t) => mostrarAviso('sucesso', t)} />
              ))
            ))}

          {aba === 'missoes' && (
            <div className="space-y-4 p-4">
              <GrupoMissoes titulo="Participando agora" missoes={participando} />
              <GrupoMissoes titulo="Concluídas" missoes={concluidas} />
              <GrupoMissoes
                titulo="Denúncias registradas"
                missoes={criadas}
                detalhe={(m) => (missaoConcluida(m) ? 'encerrada' : 'ativa')}
              />
              {!participando.length && !concluidas.length && !criadas.length && (
                <p className="py-6 text-center text-sm text-foreground-muted">{perfil.nome} ainda não entrou em nenhuma missão.</p>
              )}
            </div>
          )}

          {aba === 'conquistas' && (
            <div className="p-4">
              <GradeConquistas perfil={perfil} className="grid grid-cols-2 gap-3 sm:grid-cols-3" />
            </div>
          )}
        </div>

        {/* Foto de perfil ampliada */}
        {fotoAberta &&
          createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`Foto de ${perfil.nome}`}
              onClick={() => setFotoAberta(false)}
              className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-slate-950/90 p-6 animate-fadeIn"
            >
              <button type="button" aria-label="Fechar foto" className="absolute right-4 top-[calc(var(--ion-safe-area-top)+1rem)] cursor-pointer rounded-full bg-white/10 p-3 text-white">
                <FaXmark aria-hidden="true" />
              </button>
              <ImagemSalva id={perfil.avatarId} alt={`Foto de ${perfil.nome}`} className="aspect-square w-full max-w-sm rounded-full object-cover shadow-2xl animate-scaleUp" />
              <p className="mt-4 font-bold text-white">{perfil.nome}</p>
            </div>,
            raizPortal()
          )}
      </main>
    );
  };

  return (
    <IonPage>
      <AppHeader titulo={perfil?.nome || 'Protetor'} voltar="/feed" />
      <IonContent fullscreen>
        <IonRefresher slot="fixed" onIonRefresh={atualizar}>
          <IonRefresherContent />
        </IonRefresher>
        {renderConteudo()}
        {denunciando && perfil && (
          <Denunciar
            alvo={{ tipo: 'usuario', id: uid, autorUid: uid, resumo: `${perfil.nome}${perfil.bio ? ` — ${perfil.bio}` : ''}` }}
            onFechar={() => setDenunciando(false)}
            onEnviada={() => mostrarAviso('sucesso', 'Denúncia enviada. A moderação vai analisar o perfil.')}
            onErro={(m) => mostrarAviso('erro', m)}
          />
        )}
        <Aviso aviso={aviso} onFechar={fecharAviso} />
      </IonContent>
    </IonPage>
  );
}
