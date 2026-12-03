import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { IonContent, IonPage } from '@ionic/react';
import { FaShieldHalved, FaTrash, FaCheck, FaArrowUpRightFromSquare, FaCopy } from 'react-icons/fa6';
import AppHeader from '../components/AppHeader';
import Aviso, { useAviso } from '../components/Aviso';
import { useAuth } from '../context/AuthContext';
import { useTelaAtiva } from '../lib/rotas';
import { tempoRelativo } from '../lib/datas';
import { linkPerfil } from '../lib/perfis';
import {
  MOTIVOS_DENUNCIA,
  agruparDenuncias,
  dispensarDenuncias,
  manterConteudo,
  ouvirDenuncias,
  removerConteudo,
  useEhAdmin,
} from '../lib/moderacao';

const NOMES = { post: 'Publicação', comentario: 'Comentário', usuario: 'Perfil' };
const rotuloMotivo = (id) => MOTIVOS_DENUNCIA.find((m) => m.id === id)?.rotulo || id;

function destino(g) {
  if (g.tipo === 'usuario') return linkPerfil(g.alvoId);
  return `/post?id=${encodeURIComponent(g.tipo === 'post' ? g.alvoId : g.postId)}`;
}

// Painel dos moderadores: denúncias agrupadas por item, com remover / manter.
export default function Moderacao() {
  const navigate = useNavigate();
  const ativa = useTelaAtiva('/moderacao');
  const { usuario, carregando } = useAuth();
  const ehAdmin = useEhAdmin(usuario?.uid);
  const [denuncias, setDenuncias] = useState(null);
  const [ocupado, setOcupado] = useState('');
  const [aviso, mostrarAviso, fecharAviso] = useAviso();

  useEffect(() => {
    if (ativa && !carregando && !usuario) navigate('/login?voltar=/moderacao', { replace: true });
  }, [ativa, carregando, usuario, navigate]);

  useEffect(() => {
    if (!ehAdmin) return undefined;
    return ouvirDenuncias(setDenuncias, () => setDenuncias([]));
  }, [ehAdmin]);

  const grupos = useMemo(() => agruparDenuncias(denuncias || []), [denuncias]);

  const agir = async (g, acao) => {
    const textos = {
      remover: `Remover est${g.tipo === 'comentario' ? 'e comentário' : 'a publicação'} para sempre?`,
    };
    if (textos[acao] && !window.confirm(textos[acao])) return;
    try {
      setOcupado(g.chave);
      if (acao === 'remover') await removerConteudo(g);
      if (acao === 'manter') await manterConteudo(g);
      if (acao === 'dispensar') await dispensarDenuncias(g);
      mostrarAviso('sucesso', acao === 'remover' ? 'Conteúdo removido.' : 'Denúncia resolvida.');
    } catch (erro) {
      mostrarAviso('erro', erro.message);
    } finally {
      setOcupado('');
    }
  };

  return (
    <IonPage>
      <AppHeader titulo="Moderação" voltar="/perfil" />
      <IonContent fullscreen>
        <main id="conteudo" className="mx-auto max-w-2xl space-y-4 px-4 py-4">
          {!ehAdmin ? (
            <div className="rounded-2xl border border-border bg-card p-5 text-sm text-foreground">
              <FaShieldHalved aria-hidden="true" className="text-3xl text-primary-text" />
              <p className="mt-3 font-bold">Esta área é só para moderadores.</p>
              <p className="mt-1 text-foreground-muted">
                Para virar moderador, alguém com acesso ao Firebase cria, no Firestore, a coleção <code>admins</code> com um
                documento cujo ID é o seu código de usuário:
              </p>
              {usuario && (
                <button
                  type="button"
                  onClick={() => navigator.clipboard?.writeText(usuario.uid).then(() => mostrarAviso('sucesso', 'Código copiado.'))}
                  className="mt-3 inline-flex max-w-full cursor-pointer items-center gap-2 rounded-xl bg-foreground/5 px-3 py-2 font-mono text-xs"
                >
                  <span className="truncate">{usuario.uid}</span> <FaCopy aria-hidden="true" className="shrink-0" />
                </button>
              )}
            </div>
          ) : denuncias === null ? (
            <div className="h-40 animate-pulse rounded-2xl bg-foreground/10" />
          ) : grupos.length === 0 ? (
            <div className="rounded-2xl border border-border bg-card px-4 py-10 text-center">
              <FaCheck aria-hidden="true" className="mx-auto text-4xl text-green-600" />
              <p className="mt-3 font-bold text-foreground">Nenhuma denúncia pendente</p>
              <p className="mt-1 text-sm text-foreground-muted">A comunidade está tranquila por aqui.</p>
            </div>
          ) : (
            grupos.map((g) => {
              const motivos = [...new Set(g.itens.map((d) => d.motivo))];
              return (
                <article key={g.chave} className={`rounded-2xl border border-border bg-card p-4 shadow-sm ${ocupado === g.chave ? 'opacity-50' : ''}`}>
                  <header className="flex items-center gap-2 text-xs font-bold">
                    <span className="rounded-full bg-foreground/10 px-2 py-0.5 text-foreground">{NOMES[g.tipo]}</span>
                    <span className="rounded-full bg-red-500/15 px-2 py-0.5 text-red-700 dark:text-red-300">
                      {g.itens.length} {g.itens.length === 1 ? 'denúncia' : 'denúncias'}
                    </span>
                    <span className="ml-auto font-normal text-foreground-muted">{tempoRelativo(g.itens[0].criadoEm)}</span>
                  </header>
                  <p className="mt-2 line-clamp-4 whitespace-pre-wrap text-sm text-foreground">“{g.resumo}”</p>
                  <p className="mt-2 text-xs text-foreground-muted">Motivos: {motivos.map(rotuloMotivo).join(', ')}</p>
                  {g.itens.some((d) => d.detalhe) && (
                    <ul className="mt-1 space-y-0.5 text-xs text-foreground-muted">
                      {g.itens.filter((d) => d.detalhe).map((d) => (
                        <li key={d.id}>• {d.detalhe}</li>
                      ))}
                    </ul>
                  )}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Link
                      to={destino(g)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-bold text-foreground no-underline"
                    >
                      <FaArrowUpRightFromSquare aria-hidden="true" /> Ver
                    </Link>
                    {g.tipo !== 'usuario' && (
                      <button
                        type="button"
                        disabled={Boolean(ocupado)}
                        onClick={() => agir(g, 'remover')}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-red-600 px-3 py-1.5 text-xs font-bold text-white"
                      >
                        <FaTrash aria-hidden="true" /> Remover
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={Boolean(ocupado)}
                      onClick={() => agir(g, g.tipo === 'usuario' ? 'dispensar' : 'manter')}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-bold text-foreground"
                    >
                      <FaCheck aria-hidden="true" /> {g.tipo === 'usuario' ? 'Resolvida' : 'Manter no ar'}
                    </button>
                  </div>
                </article>
              );
            })
          )}
        </main>
      </IonContent>
      <Aviso aviso={aviso} onFechar={fecharAviso} />
    </IonPage>
  );
}
