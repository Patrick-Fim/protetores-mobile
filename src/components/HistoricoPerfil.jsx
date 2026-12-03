import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FaCircleHalfStroke, FaHeart, FaFlagCheckered, FaTrash, FaImage, FaBookmark } from 'react-icons/fa6';
import { useSalvos } from '../lib/salvos';
import { listarMeusStories, apagarStory, FUNDOS_STORY } from '../lib/stories';
import { listarCurtidas, listarPostsPorIds } from '../lib/feed';
import { getRing } from '../lib/rings';
import { tempoRelativo } from '../lib/datas';
import { aceitaProtetores, missaoConcluida } from '../lib/missoes';
import ImagemSalva from './ImagemSalva';
import VisualizadorImagem from './VisualizadorImagem';

const ABAS = [
  { id: 'stories', rotulo: 'Stories', Icon: FaCircleHalfStroke },
  { id: 'curtidas', rotulo: 'Curtidas', Icon: FaHeart },
  { id: 'salvos', rotulo: 'Salvos', Icon: FaBookmark },
  { id: 'missoes', rotulo: 'Missões', Icon: FaFlagCheckered },
];

const Vazio = ({ children }) => <p className="mt-4 text-sm text-foreground-muted">{children}</p>;
const Carregando = () => (
  <div className="mt-4 grid grid-cols-3 gap-2" aria-busy="true">
    {[0, 1, 2].map((i) => (
      <div key={i} className="aspect-[9/16] animate-pulse rounded-xl bg-foreground/10" />
    ))}
  </div>
);

// Stories antigos (ficam guardados 90 dias depois de sumir para os outros).
function ArquivoStories({ uid }) {
  const [lista, setLista] = useState(null);
  const [aberto, setAberto] = useState(null);
  const [erro, setErro] = useState('');

  useEffect(() => {
    listarMeusStories(uid).then(setLista).catch((e) => setErro(e.message));
  }, [uid]);

  const apagar = async (story) => {
    try {
      await apagarStory(story);
      setLista((l) => l.filter((s) => s.id !== story.id));
      setAberto(null);
    } catch (e) {
      setErro(e.message);
    }
  };

  if (erro) return <Vazio>{erro}</Vazio>;
  if (!lista) return <Carregando />;
  if (!lista.length) return <Vazio>Você ainda não postou stories. Eles ficam guardados aqui por 90 dias.</Vazio>;

  return (
    <>
      <ul className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4">
        {lista.map((s) => {
          const noAr = s.expiraEm > Date.now();
          return (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => setAberto(s)}
                aria-label={`Story ${tempoRelativo(s.criadoEm)}${s.texto ? `: ${s.texto}` : ''}`}
                className={`relative flex aspect-[9/16] w-full cursor-pointer items-center justify-center overflow-hidden rounded-xl bg-linear-to-br p-2 text-center ${
                  FUNDOS_STORY[s.fundo] || FUNDOS_STORY[0]
                }`}
              >
                {s.imagemId ? (
                  <ImagemSalva id={s.imagemId} className="absolute inset-0 h-full w-full object-cover" />
                ) : (
                  <span className="line-clamp-5 text-xs font-bold text-white">{s.texto}</span>
                )}
                <span className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/70 to-transparent px-1.5 pb-1 pt-4 text-left text-[10px] font-semibold text-white">
                  {noAr ? 'No ar agora' : tempoRelativo(s.criadoEm)} · {s.vistoPor.length} {s.vistoPor.length === 1 ? 'visto' : 'vistos'}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {aberto && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-foreground/5 p-3 text-sm">
          <span className="min-w-0 text-foreground">
            {aberto.texto ? `“${aberto.texto}”` : 'Story com foto'} · {tempoRelativo(aberto.criadoEm)}
          </span>
          <span className="flex gap-2">
            {aberto.imagemId && (
              <button type="button" onClick={() => setAberto({ ...aberto, ver: true })} className="flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1 font-bold text-primary-text">
                <FaImage aria-hidden="true" /> Ver foto
              </button>
            )}
            <button type="button" onClick={() => apagar(aberto)} className="flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1 font-bold text-danger-text">
              <FaTrash aria-hidden="true" /> Apagar
            </button>
          </span>
        </div>
      )}
      {aberto?.ver && <VisualizadorImagem id={aberto.imagemId} alt="Story" onFechar={() => setAberto({ ...aberto, ver: false })} />}
    </>
  );
}

// Lista de publicações (curtidas ou salvas). chave: muda quando precisa recarregar.
function ListaPosts({ carregar, chave, vazio, Icon = FaHeart }) {
  const [lista, setLista] = useState(null);
  const [erro, setErro] = useState('');

  useEffect(() => {
    carregar().then(setLista).catch((e) => setErro(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);

  if (erro) return <Vazio>{erro}</Vazio>;
  if (!lista) return <Carregando />;
  if (!lista.length) return <Vazio>{vazio}</Vazio>;

  return (
    <ul className="mt-4 divide-y divide-border">
      {lista.map((p) => (
        <li key={p.id}>
          <Link to={`/post?id=${encodeURIComponent(p.id)}`} className="flex items-center gap-3 py-3">
            {p.imagemId ? (
              <ImagemSalva id={p.imagemId} className="h-14 w-14 shrink-0 rounded-xl object-cover" />
            ) : (
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary-text">
                <Icon aria-hidden="true" />
              </span>
            )}
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold text-foreground">{p.autorNome}</span>
              <span className="line-clamp-2 text-sm text-foreground-muted">{p.texto || 'Foto'}</span>
              <span className="block text-xs text-foreground-muted">{tempoRelativo(p.criadoEm)}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

// Missões em que você entrou (as em andamento primeiro, depois as do passado).
function MissoesParticipadas({ uid, perfil, missoes }) {
  const concluidas = perfil.concluidas || [];
  const lista = missoes
    .filter((m) => (m.participantIds || []).includes(uid) || (perfil.engajadas || []).includes(m.id))
    .map((m) => {
      const passada = concluidas.includes(m.id) || !aceitaProtetores(m);
      const situacao = concluidas.includes(m.id)
        ? 'Você concluiu'
        : missaoConcluida(m)
          ? 'Encerrada pelo líder'
          : passada
            ? 'Prazo encerrado'
            : 'Em andamento';
      return { ...m, passada, situacao };
    })
    .sort((a, b) => Number(a.passada) - Number(b.passada) || String(b.createdAt).localeCompare(String(a.createdAt)));

  if (!lista.length) return <Vazio>Você ainda não entrou em nenhuma missão.</Vazio>;

  return (
    <ul className="mt-4 divide-y divide-border">
      {lista.map((m) => {
        const ring = getRing(m.ring);
        const Icon = ring.Icon;
        return (
          <li key={m.id}>
            <Link to={`/missao?id=${encodeURIComponent(m.id)}`} className="flex items-center gap-3 py-3">
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white dark:text-slate-950 ${ring.bg}`}>
                <Icon aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold text-foreground">{m.title}</span>
                <span className="block text-xs text-foreground-muted">{m.location}</span>
              </span>
              <span
                className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${
                  m.situacao === 'Você concluiu'
                    ? 'bg-accent/10 text-accent-text'
                    : m.passada
                      ? 'bg-foreground/10 text-foreground-muted'
                      : 'bg-primary/10 text-primary-text'
                }`}
              >
                {m.situacao}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

// Histórico do perfil: seus stories antigos, posts curtidos e missões de que participou.
export default function HistoricoPerfil({ uid, perfil, missoes }) {
  const [aba, setAba] = useState('stories');
  const salvos = useSalvos(uid);

  return (
    <section className="rounded-2xl border border-border bg-card p-6 shadow-sm">
      <h2 className="text-lg font-bold text-foreground">Histórico</h2>
      <div role="tablist" aria-label="Histórico" className="mt-3 grid grid-cols-4 gap-1 rounded-xl bg-foreground/5 p-1">
        {ABAS.map(({ id, rotulo, Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={aba === id}
            onClick={() => setAba(id)}
            className={`flex cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 text-xs font-bold transition sm:flex-row sm:gap-1.5 sm:text-sm ${
              aba === id ? 'bg-card text-foreground shadow-sm' : 'text-foreground-muted'
            }`}
          >
            <Icon aria-hidden="true" /> {rotulo}
          </button>
        ))}
      </div>
      <div role="tabpanel">
        {aba === 'stories' && <ArquivoStories uid={uid} />}
        {aba === 'curtidas' && (
          <ListaPosts carregar={() => listarCurtidas(uid)} chave={uid} vazio="Você ainda não curtiu nenhuma publicação." />
        )}
        {aba === 'salvos' && (
          <ListaPosts
            carregar={() => listarPostsPorIds(salvos)}
            chave={salvos.join(',')}
            Icon={FaBookmark}
            vazio="Nada salvo ainda. Toque no marcador de uma publicação para guardar aqui."
          />
        )}
        {aba === 'missoes' && <MissoesParticipadas uid={uid} perfil={perfil} missoes={missoes} />}
      </div>
    </section>
  );
}
