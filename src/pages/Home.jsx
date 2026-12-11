import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { IonContent, IonPage, IonRefresher, IonRefresherContent } from '@ionic/react';
import {
  FaArrowRight,
  FaBullhorn,
  FaComments,
  FaFire,
  FaLeaf,
  FaLightbulb,
  FaLocationDot,
  FaRightToBracket,
  FaTrophy,
  FaUsers,
  FaUserPlus,
} from 'react-icons/fa6';
import AppHeader from '../components/AppHeader';
import Avatar from '../components/Avatar';
import Foguinho from '../components/Foguinho';
import ImagemSalva from '../components/ImagemSalva';
import SeloPrazo from '../components/SeloPrazo';
import { PainelImpacto } from '../components/EstatisticasAoVivo';
import PainelNovidades from '../components/PainelNovidades';
import { useAuth } from '../context/AuthContext';
import { useAutores } from '../lib/autores';
import { listarMissoes, ranking } from '../lib/servicos';
import { ouvirFeed } from '../lib/feed';
import { getRing } from '../lib/rings';
import { nivelDe } from '../lib/gamificacao';
import { aceitaProtetores, totalProtetores } from '../lib/missoes';
import { hoje, tempoRelativo } from '../lib/datas';

// Dicas ecológicas: uma por dia, sempre a mesma para todo mundo naquele dia.
const DICAS = [
  'Feche a torneira ao escovar os dentes: são até 12 litros de água economizados por minuto.',
  'Separe o óleo de cozinha usado em uma garrafa PET e leve a um ponto de coleta. Um litro contamina milhares de litros de água.',
  'Pilhas e baterias não vão no lixo comum. Procure um ponto de coleta em supermercados e farmácias.',
  'Plantar uma árvore nativa ajuda a fauna local e melhora o microclima do seu bairro.',
  'Viu fumaça de queimada? Registre uma denúncia com o local exato. Quanto antes, melhor.',
  'Leve sua própria sacola às compras e diga não aos plásticos descartáveis.',
  'Restos de frutas e verduras viram adubo em uma composteira caseira simples.',
  'Desligue aparelhos da tomada quando não estiver usando: o modo de espera também consome energia.',
  'Água da chuva pode ser reaproveitada para regar plantas e lavar o quintal.',
  'Prefira produtos locais e da estação: menos transporte, menos emissões.',
];

// "Em alta": mais protetores engajados e mais conclusões, com bônus para missões recentes.
function pontuacaoMissao(m, agora) {
  const dias = (agora - new Date(m.createdAt || 0).getTime()) / 86400000;
  const recente = dias <= 7 ? 6 : dias <= 30 ? 2 : 0;
  return totalProtetores(m) * 3 + (m.concluidoPor || []).length * 2 + recente;
}

function TituloSecao({ Icon, cor = 'text-primary-text', titulo, link, rotuloLink = 'Ver tudo' }) {
  return (
    <div className="mb-3 flex items-center justify-between px-4">
      <h2 className="flex items-center gap-2 text-lg font-black tracking-tight text-foreground">
        <Icon aria-hidden="true" className={cor} /> {titulo}
      </h2>
      {link && (
        <Link to={link} className="flex items-center gap-1 text-sm font-bold text-primary-text">
          {rotuloLink} <FaArrowRight aria-hidden="true" className="text-xs" />
        </Link>
      )}
    </div>
  );
}

// Cartão do mural de missões em alta (rolagem lateral).
function CartaoMissaoAlta({ missao, posicao }) {
  const ring = getRing(missao.ring);
  const Icon = ring.Icon;
  return (
    <Link
      to={`/missao?id=${missao.id}`}
      className="relative flex w-64 shrink-0 snap-start flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-sm active:scale-[.98]"
    >
      {missao.capaId ? (
        <ImagemSalva id={missao.capaId} aria-hidden="true" className="h-28 w-full object-cover" />
      ) : (
        <div className={`flex h-28 w-full items-center justify-center ${ring.bg}`} aria-hidden="true">
          <Icon className="text-5xl text-white/80 dark:text-slate-950/70" />
        </div>
      )}
      <span className="absolute left-2 top-2 flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-xs font-black text-white">
        <FaFire aria-hidden="true" className="text-orange-400" /> #{posicao}
      </span>

      <div className="flex flex-1 flex-col p-3">
        <span className={`inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold text-white dark:text-slate-950 ${ring.bg}`}>
          <Icon aria-hidden="true" /> {ring.label}
        </span>
        <h3 className="mt-2 line-clamp-2 font-bold leading-snug text-foreground">{missao.title}</h3>
        <p className="mt-1 flex items-center gap-1 truncate text-xs text-foreground-muted">
          <FaLocationDot aria-hidden="true" className="shrink-0" /> {missao.location}
        </p>
        <div className="mt-auto flex items-center justify-between gap-2 pt-3 text-xs font-bold">
          <span className="flex items-center gap-1 text-primary-text">
            <FaUsers aria-hidden="true" /> {totalProtetores(missao)}
          </span>
          {missao.prazo && <SeloPrazo prazo={missao.prazo} />}
        </div>
      </div>
    </Link>
  );
}

// Início do app: resumo do protetor, atalhos, mural de missões em alta, comunidade e ranking.
export default function Home() {
  const { usuario, perfil, carregando } = useAuth();
  const [missoes, setMissoes] = useState(null);
  const [posts, setPosts] = useState(null);
  const autorAtual = useAutores((posts || []).map((p) => p.autorUid));
  const [top, setTop] = useState(null);
  const [versao, setVersao] = useState(0);

  useEffect(() => {
    listarMissoes().then(setMissoes).catch(() => setMissoes([]));
    ranking('semanal').then((lista) => setTop(lista.slice(0, 3))).catch(() => setTop([]));
  }, [versao]);

  useEffect(() => ouvirFeed(3, setPosts, () => setPosts([])), []);

  const emAlta = useMemo(() => {
    if (!missoes) return null;
    const agora = Date.now();
    return missoes
      .filter(aceitaProtetores)
      .sort((a, b) => pontuacaoMissao(b, agora) - pontuacaoMissao(a, agora))
      .slice(0, 8);
  }, [missoes]);

  const pertoDeVoce = useMemo(() => {
    const cidade = perfil?.cidade?.trim().toLowerCase();
    if (!missoes || !cidade) return [];
    return missoes.filter((m) => aceitaProtetores(m) && (m.location || '').toLowerCase().includes(cidade)).slice(0, 3);
  }, [missoes, perfil?.cidade]);

  const dica = DICAS[Number(hoje().replaceAll('-', '')) % DICAS.length];
  const nivel = perfil ? nivelDe(perfil.xp) : null;
  const primeiroNome = perfil?.nome?.split(' ')[0];

  const atalhos = [
    { to: '/denuncia', Icon: FaBullhorn, rotulo: 'Denunciar', cor: 'bg-ring-fire text-white' },
    { to: '/missoes', Icon: FaLeaf, rotulo: 'Missões', cor: 'bg-ring-earth text-white' },
    { to: '/feed', Icon: FaComments, rotulo: 'Feed', cor: 'bg-ring-water text-white' },
    { to: usuario ? '/time' : '/ranking', Icon: usuario ? FaUsers : FaTrophy, rotulo: usuario ? 'Meu time' : 'Ranking', cor: 'bg-ring-heart text-white' },
  ];

  return (
    <IonPage>
      <AppHeader titulo="Início" />

      <IonContent fullscreen>
        <IonRefresher
          slot="fixed"
          onIonRefresh={(e) => {
            setVersao((v) => v + 1);
            setTimeout(() => e.detail.complete(), 700);
          }}
        >
          <IonRefresherContent />
        </IonRefresher>

        <main id="conteudo" className="mx-auto max-w-2xl space-y-7 pb-28 pt-4">
          {/* Cartão de boas-vindas */}
          <section className="px-4">
            <div className="relative isolate overflow-hidden rounded-3xl bg-linear-to-br from-[#0077B6] via-[#023E8A] to-[#2E7D32] p-5 text-white shadow-xl shadow-primary/20">
              <div aria-hidden="true" className="absolute -right-10 -top-10 -z-10 h-40 w-40 rounded-full bg-white/10 blur-2xl" />

              {!carregando && usuario && perfil ? (
                <>
                  <div className="flex items-center gap-3">
                    <Avatar nome={perfil.nome} anel={perfil.anel} fotoId={perfil.avatarId} tamanho="md" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-white/80">Olá,</p>
                      <p className="truncate font-display text-xl font-black">{primeiroNome}!</p>
                    </div>
                    <span className="rounded-full bg-white/15 px-2 py-1">
                      <Foguinho dias={perfil.sequenciaAtual} anel={perfil.anel} />
                    </span>
                  </div>
                  <div className="mt-4 flex items-baseline justify-between text-sm">
                    <span className="font-bold">Nível {nivel.numero} · {nivel.nome}</span>
                    <span className="text-white/80">{perfil.xp} XP</span>
                  </div>
                  <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-white/20" role="progressbar" aria-label="Progresso de nível" aria-valuenow={Math.round(nivel.progresso * 100)} aria-valuemin={0} aria-valuemax={100}>
                    <div className="h-full rounded-full bg-white animate-encher" style={{ width: `${Math.max(4, nivel.progresso * 100)}%` }} />
                  </div>
                  {nivel.proximo && (
                    <p className="mt-2 text-xs text-white/80">Faltam {nivel.faltam} XP para {nivel.proximo.nome}</p>
                  )}
                </>
              ) : (
                <>
                  <p className="text-xs font-bold uppercase tracking-widest text-white/80">Protetores da Terra</p>
                  <h2 className="mt-1 text-2xl font-black leading-tight">O poder é de vocês. Proteja a Terra.</h2>
                  <p className="mt-2 text-sm text-white/85">Denuncie crimes ambientais, participe de missões e ganhe XP com a comunidade.</p>
                  <div className="mt-4 flex gap-2">
                    <Link to="/login" className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-white py-2.5 text-sm font-bold text-[#005F73]">
                      <FaRightToBracket aria-hidden="true" /> Entrar
                    </Link>
                    <Link to="/login?modo=cadastrar" className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border-2 border-white/50 py-2.5 text-sm font-bold text-white">
                      <FaUserPlus aria-hidden="true" /> Criar conta
                    </Link>
                  </div>
                </>
              )}
            </div>
          </section>

          {/* Atalhos */}
          <nav aria-label="Atalhos" className="grid grid-cols-4 gap-2 px-4">
            {atalhos.map(({ to, Icon, rotulo, cor }) => (
              <Link key={rotulo} to={to} className="flex flex-col items-center gap-1.5 rounded-2xl py-1 active:scale-95">
                <span className={`flex h-14 w-14 items-center justify-center rounded-2xl text-xl shadow-md dark:text-slate-950 ${cor}`}>
                  <Icon aria-hidden="true" />
                </span>
                <span className="text-xs font-bold text-foreground">{rotulo}</span>
              </Link>
            ))}
          </nav>

          {/* Novidades das últimas atualizações e versão do app */}
          <PainelNovidades recarregar={versao} />

          {/* Mural: missões em alta */}
          <section aria-labelledby="titulo-alta">
            <div id="titulo-alta">
              <TituloSecao Icon={FaFire} cor="text-orange-500" titulo="Missões em alta" link="/missoes" />
            </div>
            {emAlta === null ? (
              <div className="flex gap-3 overflow-hidden px-4" aria-busy="true">
                {[0, 1].map((i) => <div key={i} className="h-60 w-64 shrink-0 animate-pulse rounded-2xl bg-foreground/10" />)}
              </div>
            ) : emAlta.length === 0 ? (
              <div className="mx-4 rounded-2xl border border-dashed border-border p-5 text-center text-sm text-foreground-muted">
                Nenhuma missão ativa agora.{' '}
                <Link to="/denuncia" className="font-bold text-primary-text">Registre a primeira denúncia</Link>.
              </div>
            ) : (
              <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-4 px-4 pb-2 [scrollbar-width:none]">
                {emAlta.map((m, i) => <CartaoMissaoAlta key={m.id} missao={m} posicao={i + 1} />)}
              </div>
            )}
          </section>

          {/* Missões na cidade do protetor */}
          {pertoDeVoce.length > 0 && (
            <section>
              <TituloSecao Icon={FaLocationDot} titulo={`Em ${perfil.cidade}`} />
              <ul className="mx-4 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
                {pertoDeVoce.map((m) => {
                  const ring = getRing(m.ring);
                  const Icon = ring.Icon;
                  return (
                    <li key={m.id}>
                      <Link to={`/missao?id=${m.id}`} className="flex items-center gap-3 px-4 py-3 active:bg-foreground/5">
                        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white dark:text-slate-950 ${ring.bg}`}>
                          <Icon aria-hidden="true" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-bold text-foreground">{m.title}</span>
                          <span className="block truncate text-xs text-foreground-muted">{m.location}</span>
                        </span>
                        <span className="shrink-0 text-xs font-bold text-primary-text">{totalProtetores(m)} <FaUsers aria-hidden="true" className="inline" /></span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {/* Prévia do feed */}
          <section>
            <TituloSecao Icon={FaComments} titulo="No feed" link="/feed" />
            <div className="mx-4 overflow-hidden rounded-2xl border border-border bg-card">
              {posts === null ? (
                <div className="h-24 animate-pulse bg-foreground/5" aria-busy="true" />
              ) : posts.length === 0 ? (
                <Link to="/feed" className="block p-5 text-center text-sm text-foreground-muted">
                  Ninguém publicou ainda. <span className="font-bold text-primary-text">Seja o primeiro!</span>
                </Link>
              ) : (
                posts.map((original) => {
                  const atual = autorAtual(original.autorUid, { nome: original.autorNome, anel: original.autorAnel, avatarId: original.autorAvatarId });
                  const p = { ...original, autorNome: atual.nome, autorAnel: atual.anel, autorAvatarId: atual.avatarId };
                  return (
                  <Link key={p.id} to={`/post?id=${p.id}`} className="flex gap-3 border-b border-border px-4 py-3 last:border-b-0 active:bg-foreground/5">
                    <Avatar nome={p.autorNome} anel={p.autorAnel} fotoId={p.autorAvatarId} tamanho="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="flex gap-1.5 text-sm">
                        <span className="truncate font-bold text-foreground">{p.autorNome}</span>
                        <span className="shrink-0 text-foreground-muted">· {tempoRelativo(p.criadoEm)}</span>
                      </span>
                      <span className="line-clamp-2 text-sm text-foreground">{p.texto || '📷 Publicou uma foto'}</span>
                    </span>
                    {p.imagemId && <ImagemSalva id={p.imagemId} aria-hidden="true" className="h-12 w-12 shrink-0 rounded-lg object-cover" />}
                  </Link>
                  );
                })
              )}
            </div>
          </section>

          {/* Pódio da semana */}
          <section>
            <TituloSecao Icon={FaTrophy} cor="text-amber-500" titulo="Destaques da semana" link="/ranking" rotuloLink="Ranking" />
            {top === null ? (
              <div className="mx-4 h-20 animate-pulse rounded-2xl bg-foreground/10" />
            ) : top.length === 0 ? (
              <p className="mx-4 rounded-2xl border border-dashed border-border p-4 text-center text-sm text-foreground-muted">
                Ninguém pontuou esta semana ainda. Que tal ser o primeiro?
              </p>
            ) : (
              <ol className="mx-4 grid grid-cols-3 gap-2">
                {top.map((p, i) => (
                  <li key={p.uid || p.id || i} className="flex flex-col items-center rounded-2xl border border-border bg-card px-2 py-3 text-center">
                    <span className="text-lg" aria-label={`${i + 1}º lugar`}>{['🥇', '🥈', '🥉'][i]}</span>
                    <Avatar nome={p.nome} anel={p.anel} fotoId={p.avatarId} tamanho="md" className="mt-1" />
                    <span className="mt-1.5 w-full truncate text-xs font-bold text-foreground">{p.nome}</span>
                    <span className="text-[11px] font-semibold text-accent-text">{p.xpPeriodo} XP</span>
                  </li>
                ))}
              </ol>
            )}
          </section>

          {/* Dica do dia */}
          <section className="mx-4 flex gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4">
            <FaLightbulb aria-hidden="true" className="mt-0.5 shrink-0 text-xl text-amber-500" />
            <div>
              <h2 className="text-sm font-black uppercase tracking-wider text-amber-800 dark:text-amber-300">Dica do dia</h2>
              <p className="mt-1 text-sm leading-relaxed text-foreground">{dica}</p>
            </div>
          </section>

          {/* Impacto da plataforma */}
          <PainelImpacto />
        </main>
      </IonContent>
    </IonPage>
  );
}
