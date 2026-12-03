import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { IonContent, IonPage } from '@ionic/react';
import { FaBell, FaHeart, FaComment, FaUserPlus, FaUserCheck, FaSquarePollVertical, FaEye, FaTrash, FaCheckDouble, FaDoorOpen, FaHandshake, FaAt, FaReply, FaFaceSmile } from 'react-icons/fa6';
import AppHeader from '../components/AppHeader';
import Avatar from '../components/Avatar';
import { useAuth } from '../context/AuthContext';
import { useNotificacoes } from '../context/NotificacoesContext';
import { carregarPerfisPublicos } from '../lib/servicos';
import { tempoRelativo } from '../lib/datas';
import { useTelaAtiva } from '../lib/rotas';
import {
  TIPOS_NOTIFICACAO,
  apagarNotificacao,
  destinoNotificacao,
  limparNotificacoes,
  marcarComoLidas,
} from '../lib/notificacoes';

const ICONES = {
  curtida: { Icon: FaHeart, cor: 'bg-red-500' },
  comentario: { Icon: FaComment, cor: 'bg-sky-500' },
  pedido: { Icon: FaUserPlus, cor: 'bg-primary-dark' },
  aceito: { Icon: FaUserCheck, cor: 'bg-green-600' },
  voto: { Icon: FaSquarePollVertical, cor: 'bg-amber-500' },
  story: { Icon: FaEye, cor: 'bg-purple-500' },
  pedidoMissao: { Icon: FaDoorOpen, cor: 'bg-primary-dark' },
  missaoAprovada: { Icon: FaHandshake, cor: 'bg-green-600' },
  mencao: { Icon: FaAt, cor: 'bg-sky-600' },
  resposta: { Icon: FaReply, cor: 'bg-sky-500' },
  curtidaComentario: { Icon: FaHeart, cor: 'bg-red-500' },
  reacaoStory: { Icon: FaFaceSmile, cor: 'bg-amber-500' },
};

export default function Notificacoes() {
  const navigate = useNavigate();
  const ativa = useTelaAtiva('/notificacoes');
  const { usuario, carregando } = useAuth();
  const { itens } = useNotificacoes();
  const [perfis, setPerfis] = useState({});

  useEffect(() => {
    if (ativa && !carregando && !usuario) navigate('/login?voltar=/notificacoes', { replace: true });
  }, [ativa, carregando, usuario, navigate]);

  useEffect(() => {
    if (itens.length) carregarPerfisPublicos(itens.map((n) => n.deUid)).then(setPerfis).catch(() => {});
  }, [itens]);

  // Abriu a tela: tudo passa a contar como lido (depois de um instante, para dar tempo de ver o destaque).
  useEffect(() => {
    if (!ativa || !usuario || !itens.some((n) => !n.lida)) return undefined;
    const t = setTimeout(() => marcarComoLidas(usuario.uid, itens).catch(() => {}), 1500);
    return () => clearTimeout(t);
  }, [ativa, usuario, itens]);

  const limpar = () => {
    if (window.confirm('Apagar todas as notificações?')) limparNotificacoes(usuario.uid, itens).catch(() => {});
  };

  return (
    <IonPage>
      <AppHeader titulo="Notificações" voltar="/" />
      <IonContent fullscreen>
        <main id="conteudo" className="mx-auto max-w-2xl px-4 py-4">
          {itens.length > 0 && (
            <div className="mb-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => marcarComoLidas(usuario.uid, itens).catch(() => {})}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-bold text-foreground"
              >
                <FaCheckDouble aria-hidden="true" /> Marcar como lidas
              </button>
              <button
                type="button"
                onClick={limpar}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-bold text-foreground-muted"
              >
                <FaTrash aria-hidden="true" /> Limpar
              </button>
            </div>
          )}

          {itens.length === 0 ? (
            <div className="rounded-2xl border border-border bg-card px-4 py-10 text-center">
              <FaBell aria-hidden="true" className="mx-auto text-4xl text-primary/40" />
              <p className="mt-3 font-bold text-foreground">Nenhuma notificação por aqui</p>
              <p className="mt-1 text-sm text-foreground-muted">
                Quando alguém curtir, comentar ou te chamar para ser amigo, aparece aqui.
              </p>
            </div>
          ) : (
            <ul className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
              {itens.map((n) => {
                const autor = perfis[n.deUid];
                const { Icon, cor } = ICONES[n.tipo] || ICONES.curtida;
                return (
                  <li key={n.id} className={`group relative border-b border-border last:border-0 ${n.lida ? '' : 'bg-primary/8'}`}>
                    <Link to={destinoNotificacao(n)} className="flex items-start gap-3 px-4 py-3 pr-12 text-inherit no-underline">
                      <span className="relative shrink-0">
                        <Avatar nome={autor?.nome} anel={autor?.anel} fotoId={autor?.avatarId} />
                        <span className={`absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full text-[10px] text-white ring-2 ring-card ${cor}`}>
                          <Icon aria-hidden="true" />
                        </span>
                      </span>
                      <span className="min-w-0 flex-1 text-sm">
                        <span className="text-foreground">
                          <strong>{autor?.nome || 'Alguém'}</strong> {TIPOS_NOTIFICACAO[n.tipo]}
                        </span>
                        {n.texto && <span className="mt-0.5 line-clamp-2 block text-foreground-muted">“{n.texto}”</span>}
                        <span className="mt-0.5 block text-xs text-foreground-muted">{tempoRelativo(n.criadoEm)}</span>
                      </span>
                      {!n.lida && <span aria-label="Nova" className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-primary" />}
                    </Link>
                    <button
                      type="button"
                      onClick={() => apagarNotificacao(usuario.uid, n.id).catch(() => {})}
                      aria-label="Apagar notificação"
                      className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-foreground-muted hover:bg-foreground/5"
                    >
                      <FaTrash aria-hidden="true" className="text-xs" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </main>
      </IonContent>
    </IonPage>
  );
}
