import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { raizPortal } from '../lib/portal';
import { Link, useNavigate } from 'react-router-dom';
import { IonContent, IonPage } from '@ionic/react';
import {
  FaArrowLeft,
  FaLocationDot,
  FaUsers,
  FaFlagCheckered,
  FaHandshake,
  FaRightToBracket,
  FaCircleCheck,
  FaTrash,
  FaTriangleExclamation,
  FaXmark,
  FaCrown,
  FaPenToSquare,
  FaCalendarXmark,
  FaFlagCheckered as FaBandeira,
  FaLock,
  FaDoorOpen,
  FaHourglassHalf,
  FaCheck,
} from 'react-icons/fa6';
import { useAuth } from '../context/AuthContext';
import { RINGS, getRing, STATUS_STYLES } from '../lib/rings';
import { XP, nivelDe } from '../lib/gamificacao';
import { ehMembro, totalProtetores, validarCamposMissao, aceitaProtetores, missaoConcluida, acessoDe, situacaoEntrada } from '../lib/missoes';
import { obterMissao, editarMissao, excluirMissao, acaoMissao, encerrarMissao, pedirEntrada, responderPedido } from '../lib/servicos';
import { SeletorAcesso, SeloAcesso } from '../components/AcessoMissao';
import BotaoConcluirComFoto from '../components/BotaoConcluirComFoto';
import VisualizadorImagem from '../components/VisualizadorImagem';
import AppHeader from '../components/AppHeader';
import BotaoAmizade from '../components/BotaoAmizade';
import ImagemSalva from '../components/ImagemSalva';
import { hoje } from '../lib/datas';
import Button from '../components/Button';
import Avatar from '../components/Avatar';
import LinkPerfil from '../components/LinkPerfil';
import Modal from '../components/Modal';
import Campo, { classeCampo, a11yCampo } from '../components/Campo';
import SeletorImagem from '../components/SeletorImagem';
import SeloPrazo from '../components/SeloPrazo';
import Conversa from '../components/Conversa';
import { useParametro } from '../lib/rotas';

function FormEditarMissao({ missao, onSalvar, onCancelar }) {
  const [dados, setDados] = useState({
    title: missao.title || '',
    ring: missao.ring || 'terra',
    acesso: acessoDe(missao),
    location: missao.location || '',
    prazo: missao.prazo || '',
    description: missao.description || '',
    capa: missao.capaId || null,
  });
  const [erros, setErros] = useState({});
  const [erroApi, setErroApi] = useState('');
  const [salvando, setSalvando] = useState(false);

  const alterar = (e) => {
    const { name, value } = e.target;
    setDados((anterior) => ({ ...anterior, [name]: value }));
  };

  const enviar = async (e) => {
    e.preventDefault();
    const novos = validarCamposMissao(dados, missao.prazo || null);
    setErros(novos);
    if (Object.keys(novos).length) return;
    try {
      setSalvando(true);
      setErroApi('');
      await onSalvar(dados);
    } catch (err) {
      setErroApi(err.message);
    } finally {
      setSalvando(false);
    }
  };

  return (
    <form onSubmit={enviar} noValidate className="space-y-5">
      {erroApi && (
        <p role="alert" className="flex items-center gap-2 rounded-xl bg-danger-text/10 p-3 text-sm font-semibold text-danger-text">
          <FaTriangleExclamation aria-hidden="true" /> {erroApi}
        </p>
      )}

      <SeletorImagem
        id="editar-capa"
        rotulo="Imagem de capa"
        formato="capa"
        valor={dados.capa}
        onChange={(valor) => setDados((anterior) => ({ ...anterior, capa: valor }))}
      />

      <Campo id="editar-titulo" label="Título da Ocorrência" error={erros.title}>
        <input id="editar-titulo" name="title" value={dados.title} onChange={alterar} className={classeCampo(erros.title)} {...a11yCampo('editar-titulo', erros.title)} />
      </Campo>

      <fieldset>
        <legend className="text-sm font-bold text-foreground">Anel Elemental</legend>
        <div className="mt-3 grid grid-cols-5 gap-2">
          {RINGS.map((ring) => {
            const marcado = dados.ring === ring.id;
            const Icon = ring.Icon;
            return (
              <label
                key={ring.id}
                title={ring.label}
                className={`flex cursor-pointer flex-col items-center gap-1 rounded-xl border-2 py-2 transition focus-within:ring-2 focus-within:ring-primary ${
                  marcado ? `${ring.border} ${ring.soft}` : 'border-border hover:border-primary/40'
                }`}
              >
                <input type="radio" name="ring" value={ring.id} checked={marcado} onChange={alterar} className="sr-only" />
                <Icon aria-hidden="true" className={`text-lg ${ring.text}`} />
                <span className="text-[11px] font-bold text-foreground">{ring.label}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <SeletorAcesso nome="editar-acesso" valor={dados.acesso} onChange={(acesso) => setDados((anterior) => ({ ...anterior, acesso }))} />

      <div className="grid gap-5 sm:grid-cols-2">
        <Campo id="editar-local" label="Cidade e Estado (UF)" error={erros.location}>
          <input id="editar-local" name="location" value={dados.location} onChange={alterar} className={classeCampo(erros.location)} {...a11yCampo('editar-local', erros.location)} />
        </Campo>
        <Campo id="editar-prazo" label="Data limite" obrigatorio={false} error={erros.prazo}>
          <input id="editar-prazo" name="prazo" type="date" min={hoje()} value={dados.prazo} onChange={alterar} className={classeCampo(erros.prazo)} {...a11yCampo('editar-prazo', erros.prazo)} />
        </Campo>
      </div>

      <Campo id="editar-descricao" label="Descrição Detalhada" error={erros.description}>
        <textarea id="editar-descricao" name="description" rows="5" value={dados.description} onChange={alterar} className={`${classeCampo(erros.description)} resize-y`} {...a11yCampo('editar-descricao', erros.description)} />
      </Campo>

      <div className="flex flex-col-reverse justify-end gap-2 border-t border-border pt-5 sm:flex-row">
        <Button variant="outline" size="sm" onClick={onCancelar}>Cancelar</Button>
        <Button type="submit" size="sm" disabled={salvando}>{salvando ? 'Salvando...' : 'Salvar alterações'}</Button>
      </div>
    </form>
  );
}

export default function Missao() {
  const contentRef = useRef(null);
  const navigate = useNavigate();
  const id = useParametro('/missao', 'id');
  const { usuario, perfil, setPerfil } = useAuth();

  const [dados, setDados] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [confirmandoExclusao, setConfirmandoExclusao] = useState(false);
  const [editando, setEditando] = useState(false);
  const [confirmandoEncerrar, setConfirmandoEncerrar] = useState(false);
  const [toast, setToast] = useState(null);
  const [fotoAberta, setFotoAberta] = useState(null);

  const mostrarToast = (type, text) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4500);
  };

  const carregar = useCallback(async () => {
    try {
      setCarregando(true);
      if (!id) throw new Error('Missão não encontrada.');
      setDados(await obterMissao(id));
      setErro('');
    } catch (err) {
      setErro(err.message);
    } finally {
      setCarregando(false);
    }
  }, [id]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const executarAcao = async (acao, extras) => {
    try {
      setSalvando(true);
      const nivelAntes = nivelDe(perfil?.xp).numero;
      const resposta = await acaoMissao(id, acao, extras);
      setPerfil(resposta.perfil);
      await carregar();

      const novoNivel = nivelDe(resposta.perfil.xp);
      const base = acao === 'engajar' ? 'Bem-vindo à missão! O chat foi liberado.' : 'Missão concluída!';
      mostrarToast(
        'success',
        novoNivel.numero > nivelAntes
          ? `${base} +${resposta.xpGanho} XP. Você subiu para o nível ${novoNivel.nome}!`
          : `${base} +${resposta.xpGanho} XP`
      );
    } catch (err) {
      mostrarToast('error', err.message);
    } finally {
      setSalvando(false);
    }
  };

  // Pedir para entrar / desistir do pedido (missões com aprovação).
  const alternarPedido = async (querEntrar) => {
    try {
      setSalvando(true);
      await pedirEntrada(id, dados.missao, querEntrar);
      await carregar();
      mostrarToast('success', querEntrar ? 'Pedido enviado! Avisamos o líder da missão.' : 'Pedido cancelado.');
    } catch (err) {
      mostrarToast('error', err.message);
    } finally {
      setSalvando(false);
    }
  };

  const responder = async (uidPedido, aceitar) => {
    try {
      setSalvando(true);
      await responderPedido(id, dados.missao, uidPedido, aceitar);
      await carregar();
      mostrarToast('success', aceitar ? 'Pedido aceito! O protetor já pode entrar.' : 'Pedido recusado.');
    } catch (err) {
      mostrarToast('error', err.message);
    } finally {
      setSalvando(false);
    }
  };

  const encerrar = async () => {
    try {
      setSalvando(true);
      const resposta = await encerrarMissao(id, dados.missao);
      if (resposta.perfil) setPerfil(resposta.perfil);
      await carregar();
      setConfirmandoEncerrar(false);
      mostrarToast('success', `Missão encerrada! Ela agora está em Concluídas.${resposta.xpGanho ? ` +${resposta.xpGanho} XP` : ''}`);
    } catch (err) {
      mostrarToast('error', err.message);
    } finally {
      setSalvando(false);
    }
  };

  const excluir = async () => {
    try {
      setSalvando(true);
      const resposta = await excluirMissao(id, dados.missao);
      if (resposta.perfil) setPerfil(resposta.perfil);
      navigate('/missoes');
    } catch (err) {
      mostrarToast('error', err.message);
      setSalvando(false);
    }
  };

  const renderConteudo = () => {
    if (carregando) {
      return (
        <main id="conteudo" className="mx-auto max-w-6xl space-y-6 px-4 py-5" aria-busy="true">
          <span className="sr-only">Carregando missão...</span>
          <div className="h-56 animate-pulse rounded-3xl bg-foreground/10" />
          <div className="h-96 animate-pulse rounded-2xl bg-foreground/10" />
        </main>
      );
    }

    if (erro || !dados) {
      return (
        <main id="conteudo" className="mx-auto max-w-xl px-4 py-5 text-center">
          <FaTriangleExclamation aria-hidden="true" className="mx-auto text-4xl text-danger-text" />
          <h1 className="mt-4 text-2xl font-black text-foreground">{erro || 'Missão não encontrada.'}</h1>
          <Link to="/missoes" className="mt-6 inline-flex items-center gap-2 font-bold text-primary-text hover:underline">
            <FaArrowLeft aria-hidden="true" /> Voltar ao Painel de Missões
          </Link>
        </main>
      );
    }

    const { missao, membros, pendentes = [] } = dados;
    const ring = getRing(missao.ring);
    const RingIcon = ring.Icon;
    const statusClass = STATUS_STYLES[missao.status] || STATUS_STYLES.Ativa;
    const ehCriador = usuario?.uid === missao.creatorUid;
    const membro = ehMembro(missao, usuario?.uid);
    const concluiu = (missao.concluidoPor || []).includes(usuario?.uid);
    const encerrada = !aceitaProtetores(missao);
    const concluidaPeloLider = missaoConcluida(missao);
    const situacao = situacaoEntrada(missao, usuario?.uid, perfil?.anel);
    const fotosMembros = Object.fromEntries(membros.map((m) => [m.uid, m.avatarId]));

    const salvarEdicao = async ({ capa, ...campos }) => {
      await editarMissao(id, { ...campos, capa }, missao);
      await carregar();
      setEditando(false);
      mostrarToast('success', 'Missão atualizada!');
    };

    let acaoPrincipal = null;
    if (!usuario) {
      acaoPrincipal = (
        <Link
          to={`/login?voltar=${encodeURIComponent(`/missao?id=${id}`)}`}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary-dark px-5 py-2.5 text-sm font-bold text-white hover:brightness-110 dark:text-slate-950"
        >
          <FaRightToBracket aria-hidden="true" /> Entre para participar
        </Link>
      );
    } else if (!membro && encerrada) {
      acaoPrincipal = (
        <span className="inline-flex items-center gap-2 rounded-xl bg-foreground/5 px-4 py-2.5 text-sm font-bold text-foreground-muted">
          <FaCalendarXmark aria-hidden="true" /> {concluidaPeloLider ? 'Missão encerrada pelo líder' : 'Prazo encerrado'}: não aceita novos protetores
        </span>
      );
    } else if (!membro && situacao === 'outroAnel') {
      acaoPrincipal = (
        <span className="inline-flex items-center gap-2 rounded-xl bg-foreground/5 px-4 py-2.5 text-sm font-bold text-foreground-muted">
          <FaLock aria-hidden="true" /> Só para protetores do anel {ring.label}
        </span>
      );
    } else if (!membro && situacao === 'pedir') {
      acaoPrincipal = (
        <Button variant="ecological" disabled={salvando} onClick={() => alternarPedido(true)}>
          <FaDoorOpen aria-hidden="true" />
          {salvando ? 'Enviando...' : 'Pedir para entrar'}
        </Button>
      );
    } else if (!membro && situacao === 'aguardando') {
      acaoPrincipal = (
        <span className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-2 rounded-xl bg-amber-400/15 px-4 py-2.5 text-sm font-bold text-amber-800 dark:text-amber-300">
            <FaHourglassHalf aria-hidden="true" /> Pedido enviado, esperando o líder
          </span>
          <Button variant="ghost" size="sm" disabled={salvando} onClick={() => alternarPedido(false)}>Cancelar pedido</Button>
        </span>
      );
    } else if (!membro) {
      acaoPrincipal = (
        <Button variant="ecological" disabled={salvando} onClick={() => executarAcao('engajar')}>
          <FaHandshake aria-hidden="true" />
          {salvando ? 'Entrando...' : `${situacao === 'aprovado' ? 'Aprovado! ' : ''}Entrar na missão (+${XP.engajar} XP)`}
        </Button>
      );
    } else if (!ehCriador && !concluiu) {
      acaoPrincipal = (
        <BotaoConcluirComFoto
          ocupado={salvando}
          rotulo={`Concluir com foto (+${XP.concluir} XP)`}
          onConcluir={(foto) => executarAcao('concluir', { foto })}
          onErro={(m) => mostrarToast('error', m)}
        />
      );
    } else if (concluiu) {
      acaoPrincipal = (
        <span className="inline-flex items-center gap-2 rounded-xl bg-accent/10 px-4 py-2.5 text-sm font-bold text-accent-text">
          <FaCircleCheck aria-hidden="true" /> Você concluiu esta missão
        </span>
      );
    }

    return (
      <main id="conteudo" className="mx-auto max-w-6xl space-y-6 px-4 py-5">
        <Link to="/missoes" className="inline-flex items-center gap-2 text-sm font-bold text-primary-text hover:underline">
          <FaArrowLeft aria-hidden="true" /> Voltar às missões
        </Link>

        {/* Cabeçalho da missão */}
        <section className="relative overflow-hidden rounded-3xl border border-border bg-card shadow-sm">
          {missao.capaId && (
            <ImagemSalva id={missao.capaId} aria-hidden="true" className="h-48 w-full object-cover md:h-64" />
          )}
          <span className={`block h-2 w-full ${ring.bg}`} aria-hidden="true" />
          <div className="p-6 md:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold text-white dark:text-slate-950 ${ring.bg}`}>
                  <RingIcon aria-hidden="true" /> {ring.label}
                </span>
                <span className={`rounded-full border px-2.5 py-1 text-xs font-bold ${statusClass}`}>{missao.status}</span>
                <SeloPrazo prazo={missao.prazo} completo />
                <SeloAcesso missao={missao} />
              </div>
              {ehCriador && (
                <div className="flex flex-wrap items-center gap-2">
                  {!concluidaPeloLider &&
                    (confirmandoEncerrar ? (
                      <span className="flex flex-wrap items-center gap-2 rounded-xl bg-accent/10 px-3 py-2 text-sm">
                        <span className="font-semibold text-accent-text">Encerrar e mover para Concluídas?</span>
                        <Button variant="ecological" size="sm" disabled={salvando} onClick={encerrar}>Sim, encerrar</Button>
                        <Button variant="ghost" size="sm" onClick={() => setConfirmandoEncerrar(false)}>Cancelar</Button>
                      </span>
                    ) : (
                      <Button variant="ecological" size="sm" onClick={() => setConfirmandoEncerrar(true)}>
                        <FaBandeira aria-hidden="true" /> Encerrar missão (+{XP.encerrarMissao} XP)
                      </Button>
                    ))}
                  <Button variant="outline" size="sm" onClick={() => setEditando(true)}>
                    <FaPenToSquare aria-hidden="true" /> Editar missão
                  </Button>
                </div>
              )}
            </div>

            <h1 className="mt-4 text-3xl font-black tracking-tight text-foreground md:text-4xl">{missao.title}</h1>
            {missao.creatorName && <p className="mt-1 text-sm text-foreground-muted">Registrada por {missao.creatorName}</p>}
            <p className="mt-4 max-w-3xl leading-relaxed text-foreground-muted">{missao.description}</p>

            <div className="mt-6 flex flex-col gap-4 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold text-foreground-muted">
                <span className="flex items-center gap-1.5"><FaLocationDot aria-hidden="true" className="text-primary-text" /> {missao.location}</span>
                <span className="flex items-center gap-1.5"><FaUsers aria-hidden="true" className="text-primary-text" /> {totalProtetores(missao)} {totalProtetores(missao) === 1 ? 'protetor' : 'protetores'}</span>
                <span className="flex items-center gap-1.5"><FaFlagCheckered aria-hidden="true" className="text-accent-text" /> {(missao.concluidoPor || []).length} concluíram</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {ehCriador &&
                  (confirmandoExclusao ? (
                    <span className="flex items-center gap-2 rounded-xl bg-danger-text/10 px-3 py-2 text-sm">
                      <span className="font-semibold text-danger-text">Excluir de vez?</span>
                      <Button variant="danger" size="sm" disabled={salvando} onClick={excluir}>Sim, excluir</Button>
                      <Button variant="ghost" size="sm" onClick={() => setConfirmandoExclusao(false)}>Cancelar</Button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmandoExclusao(true)}
                      className="inline-flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm font-bold text-danger-text hover:bg-danger-text/10"
                    >
                      <FaTrash aria-hidden="true" /> Excluir missão
                    </button>
                  ))}
                {acaoPrincipal}
              </div>
            </div>
          </div>
        </section>

        {Object.keys(missao.comprovacoes || {}).length > 0 && (
          <section className="rounded-2xl border border-border bg-card p-6 shadow-sm">
            <h2 className="text-base font-bold text-foreground">Missão feita: fotos de quem concluiu</h2>
            <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {Object.entries(missao.comprovacoes)
                .sort((a, b) => String(b[1].em).localeCompare(String(a[1].em)))
                .map(([uidFoto, foto]) => {
                  const autor = membros.find((m) => m.uid === uidFoto);
                  return (
                    <li key={uidFoto}>
                      <button
                        type="button"
                        onClick={() => setFotoAberta(foto.imagemId)}
                        aria-label={`Ver foto de ${autor?.nome || 'protetor'}`}
                        className="relative block aspect-square w-full cursor-zoom-in overflow-hidden rounded-xl bg-foreground/5"
                      >
                        <ImagemSalva id={foto.imagemId} className="h-full w-full object-cover" />
                        <span className="absolute inset-x-0 bottom-0 truncate bg-linear-to-t from-black/70 to-transparent px-2 pb-1.5 pt-5 text-left text-xs font-bold text-white">
                          {autor?.nome || 'Protetor'}
                        </span>
                      </button>
                    </li>
                  );
                })}
            </ul>
          </section>
        )}

        {fotoAberta && <VisualizadorImagem id={fotoAberta} alt="Foto de comprovação da missão" onFechar={() => setFotoAberta(null)} />}

        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          <Conversa
            caminho={['missoes', id, 'mensagens']}
            titulo="Conversa da missão"
            textoBloqueado="Entre na missão para ver as mensagens, combinar a ação e trocar fotos com os outros protetores."
            podeParticipar={membro}
            usuarioUid={usuario?.uid}
            subtitulo={`${membros.length} ${membros.length === 1 ? 'protetor' : 'protetores'} na missão`}
            fotosMembros={fotosMembros}
            acaoBloqueado={acaoPrincipal}
          />

          <aside className="h-fit rounded-2xl border border-border bg-card p-6 shadow-sm lg:sticky lg:top-24">
            {ehCriador && pendentes.length > 0 && (
              <div className="mb-6 border-b border-border pb-5">
                <h2 className="flex items-center justify-between text-base font-bold text-foreground">
                  Pedidos para entrar
                  <span className="rounded-full bg-amber-400/20 px-2.5 py-0.5 text-xs text-amber-800 dark:text-amber-300">{pendentes.length}</span>
                </h2>
                <ul className="mt-4 space-y-3">
                  {pendentes.map((p) => (
                    <li key={p.uid} className="flex items-center gap-3">
                      <LinkPerfil uid={p.uid} className="flex min-w-0 flex-1 items-center gap-3">
                        <Avatar nome={p.nome} anel={p.anel} fotoId={p.avatarId} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-bold text-foreground">{p.nome}</span>
                          <span className="block text-xs text-foreground-muted">Nível {nivelDe(p.xp).numero} · {getRing(p.anel).label}</span>
                        </span>
                      </LinkPerfil>
                      <button
                        type="button"
                        disabled={salvando}
                        onClick={() => responder(p.uid, true)}
                        aria-label={`Aceitar ${p.nome}`}
                        className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-accent-text text-white disabled:opacity-50 dark:text-slate-950"
                      >
                        <FaCheck aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={salvando}
                        onClick={() => responder(p.uid, false)}
                        aria-label={`Recusar ${p.nome}`}
                        className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-foreground/10 text-foreground disabled:opacity-50"
                      >
                        <FaXmark aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <h2 className="flex items-center justify-between text-base font-bold text-foreground">
              Membros
              <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs text-primary-text">{membros.length}</span>
            </h2>
            {membros.length === 0 ? (
              <p className="mt-4 text-sm text-foreground-muted">Ninguém entrou nesta missão ainda. Seja o primeiro!</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {membros.map((m) => (
                  <li key={m.uid} className="flex items-center gap-3">
                    <LinkPerfil uid={m.uid} className="flex min-w-0 flex-1 items-center gap-3">
                    <Avatar nome={m.nome} anel={m.anel} fotoId={m.avatarId} />
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 truncate text-sm font-bold text-foreground">
                        {m.nome}
                        {m.uid === usuario?.uid && <span className="text-xs font-semibold text-foreground-muted">(você)</span>}
                      </p>
                      <p className="text-xs text-foreground-muted">Nível {nivelDe(m.xp).numero} · {nivelDe(m.xp).nome}</p>
                    </div>
                    </LinkPerfil>
                    {m.papel === 'criador' && (
                      <span title="Líder da missão" className="flex items-center gap-1 rounded-full bg-amber-400/20 px-2 py-0.5 text-xs font-bold text-amber-800 dark:text-amber-300">
                        <FaCrown aria-hidden="true" /> Líder
                      </span>
                    )}
                    <BotaoAmizade uid={m.uid} nome={m.nome} compacto />
                  </li>
                ))}
              </ul>
            )}
          </aside>
        </div>

        {ehCriador && (
          <Modal isOpen={editando} onClose={() => setEditando(false)} title="Editar missão">
            {editando && (
              <FormEditarMissao missao={missao} onSalvar={salvarEdicao} onCancelar={() => setEditando(false)} />
            )}
          </Modal>
        )}

        {toast &&
          createPortal(
            <div
              role="status"
              aria-live="polite"
              className={`fixed bottom-24 left-1/2 z-[95] flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center gap-3 rounded-2xl px-5 py-4 shadow-2xl animate-fadeIn ${
                toast.type === 'error' ? 'bg-ring-fire text-white' : 'bg-accent-text text-white dark:text-slate-950'
              }`}
            >
              {toast.type === 'error' ? <FaTriangleExclamation aria-hidden="true" /> : <FaCircleCheck aria-hidden="true" />}
              <span className="flex-1 text-sm font-semibold">{toast.text}</span>
              <button onClick={() => setToast(null)} aria-label="Fechar aviso" className="cursor-pointer rounded-md p-1 hover:bg-white/15">
                <FaXmark aria-hidden="true" />
              </button>
            </div>,
            raizPortal()
          )}
      </main>
    );
  };

  return (
    <IonPage>
      <AppHeader titulo="Missão" voltar="/missoes" />
      <IonContent ref={contentRef} fullscreen>
        {renderConteudo()}
      </IonContent>
    </IonPage>
  );
}