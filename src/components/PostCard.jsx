import { useEffect, useRef, useState } from 'react';
import { gifValido } from '../lib/gifs';
import { Link, useNavigate } from 'react-router-dom';
import { FaHeart, FaRegHeart, FaRegComment, FaShareNodes, FaTrash, FaChartSimple, FaFlag, FaEyeSlash, FaBookmark, FaRegBookmark, FaPen } from 'react-icons/fa6';
import Modal from './Modal';
import CampoRevisado from './RevisaoTexto';
import { useSalvos, alternarSalvo } from '../lib/salvos';
import Avatar from './Avatar';
import ImagemSalva from './ImagemSalva';
import { GradeMidias } from './MidiaSalva';
import { midiasDe } from '../lib/midias';
import LinkPerfil from './LinkPerfil';
import TextoComTags from './TextoComTags';
import Enquete from './Enquete';
import VisualizadorImagem from './VisualizadorImagem';
import Denunciar from './Denunciar';
import { SeloVerificado } from './Selos';
import { ocultoPorDenuncias, removerConteudo, useEhAdmin } from '../lib/moderacao';
import { EncaminharPublicacao } from './ModaisMensagem';
import { getRing } from '../lib/rings';
import { classeItem } from '../lib/loja';
import { tempoRelativo } from '../lib/datas';
import { FEED, alternarCurtida, apagarPost, editarPost, registrarVisualizacao } from '../lib/feed';
import { useAuth } from '../context/AuthContext';
import { useAutores } from '../lib/autores';

// Uma publicação do feed, no estilo de rede social: autor, texto, imagem e ações.
// completo: na tela da publicação o texto não é cortado e o cartão não vira link.
export default function PostCard({ post, completo = false, onErro, onApagado, onAviso }) {
  const navigate = useNavigate();
  const { usuario, setPerfil } = useAuth();
  const cartao = useRef(null);
  const [encaminhando, setEncaminhando] = useState(false);
  const [denunciando, setDenunciando] = useState(false);
  const [imagemAberta, setImagemAberta] = useState(false);
  const [mostrarOculto, setMostrarOculto] = useState(false);
  const ehAdmin = useEhAdmin(usuario?.uid);
  const meu = usuario?.uid === post.autorUid;
  const oculto = ocultoPorDenuncias(post) && !meu && !ehAdmin && !mostrarOculto;
  // Foto, nome e anel de agora (não os de quando o post foi feito).
  const autor = useAutores([post.autorUid])(post.autorUid, {
    nome: post.autorNome,
    anel: post.autorAnel,
    avatarId: post.autorAvatarId,
    moldura: post.autorMoldura,
    corNome: post.autorCorNome,
  });
  const ring = getRing(autor.anel);
  const curtiuServidor = usuario ? (post.curtidas || []).includes(usuario.uid) : false;

  // Curtida otimista: a tela responde na hora e o servidor confirma depois.
  const [curtidaLocal, setCurtidaLocal] = useState(null);
  const curtiu = curtidaLocal ?? curtiuServidor;
  const totalCurtidas = (post.totalCurtidas || 0) + (curtidaLocal === null || curtidaLocal === curtiuServidor ? 0 : curtidaLocal ? 1 : -1);
  const [apagando, setApagando] = useState(false);
  const salvos = useSalvos(usuario?.uid);
  const salvo = salvos.includes(post.id);
  const [editando, setEditando] = useState(null); // texto em edição
  const [salvandoEdicao, setSalvandoEdicao] = useState(false);

  const salvar = async (e) => {
    e.stopPropagation();
    if (!usuario) return navigate('/login?voltar=/feed');
    try {
      await alternarSalvo(post.id, !salvo);
      onAviso?.(salvo ? 'Removida dos salvos.' : 'Publicação salva! Veja no Histórico do seu perfil.');
    } catch (erro) {
      onErro?.(erro.message);
    }
  };

  const salvarEdicao = async (e) => {
    e.preventDefault();
    try {
      setSalvandoEdicao(true);
      await editarPost(post, editando);
      setEditando(null);
      onAviso?.('Publicação editada.');
    } catch (erro) {
      onErro?.(erro.message);
    } finally {
      setSalvandoEdicao(false);
    }
  };

  // Conta 1 visualização quando a publicação fica pelo menos metade na tela por 1 segundo
  // (na tela da publicação, conta ao abrir). Cada protetor conta uma vez só.
  useEffect(() => {
    const elemento = cartao.current;
    if (!usuario || !elemento || (post.visualizadoPor || []).includes(usuario.uid)) return undefined;
    if (completo) {
      registrarVisualizacao(post);
      return undefined;
    }
    let timer;
    const observador = new IntersectionObserver(
      ([entrada]) => {
        clearTimeout(timer);
        if (entrada.isIntersecting) timer = setTimeout(() => registrarVisualizacao(post), 1000);
      },
      { threshold: 0.5 }
    );
    observador.observe(elemento);
    return () => {
      clearTimeout(timer);
      observador.disconnect();
    };
  }, [usuario, post, completo]);

  const visualizacoes = (post.visualizadoPor || []).length;

  const abrir = () => !completo && navigate(`/post?id=${post.id}`);

  const curtir = async (e) => {
    e.stopPropagation();
    if (!usuario) return navigate('/login?voltar=/feed');
    const novo = !curtiu;
    setCurtidaLocal(novo);
    navigator.vibrate?.(10);
    try {
      await alternarCurtida(post);
    } catch (erro) {
      setCurtidaLocal(null);
      onErro?.(erro.message);
    }
  };

  // Logado: escolhe amigos/time para encaminhar. Sem login: compartilha fora do app.
  const compartilhar = async (e) => {
    e.stopPropagation();
    if (usuario) return setEncaminhando(true);
    const texto = `${autor.nome} no Protetores da Terra: ${post.texto || ''}`.trim();
    try {
      if (navigator.share) await navigator.share({ title: 'Protetores da Terra', text: texto });
      else await navigator.clipboard?.writeText(texto);
    } catch {
      // Compartilhamento cancelado.
    }
  };

  const apagar = async (e) => {
    e.stopPropagation();
    if (!window.confirm('Apagar esta publicação? Isso não pode ser desfeito.')) return;
    try {
      setApagando(true);
      if (!meu) {
        // Moderador removendo a publicação de outra pessoa.
        await removerConteudo({ tipo: 'post', alvoId: post.id, itens: [] });
        onApagado?.();
        return;
      }
      const perfilAtualizado = await apagarPost(post);
      if (perfilAtualizado) setPerfil(perfilAtualizado);
      onApagado?.();
    } catch (erro) {
      setApagando(false);
      onErro?.(erro.message);
    }
  };

  // Os ícones nunca encolhem; em telas estreitas (ex.: iPhone) o que diminui é o espaçamento.
  const acao =
    'flex shrink-0 cursor-pointer items-center gap-1 rounded-full px-1.5 py-1.5 text-sm font-semibold transition active:scale-95 min-[400px]:gap-1.5 min-[400px]:px-2.5 [&>svg]:shrink-0';

  if (oculto) {
    return (
      <div className="flex items-center gap-3 border-b border-border px-4 py-4 text-sm text-foreground-muted">
        <FaEyeSlash aria-hidden="true" className="shrink-0 text-lg" />
        <p className="flex-1">Publicação oculta: recebeu várias denúncias e está em análise.</p>
        <button type="button" onClick={() => setMostrarOculto(true)} className="shrink-0 cursor-pointer font-bold text-primary-text">
          Ver mesmo assim
        </button>
      </div>
    );
  }

  return (
    <article
      ref={cartao}
      onClick={abrir}
      className={`flex gap-3 border-b border-border px-4 py-3.5 ${completo ? '' : 'cursor-pointer active:bg-foreground/5'} ${apagando ? 'opacity-50' : ''}`}
    >
      <LinkPerfil uid={post.autorUid} aria-label={`Perfil de ${autor.nome}`} className="shrink-0 self-start">
        <Avatar nome={autor.nome} anel={autor.anel} fotoId={autor.avatarId} tamanho="md" moldura={autor.moldura} />
      </LinkPerfil>

      <div className="min-w-0 flex-1">
        <header className="flex items-center gap-1.5 text-sm">
          <LinkPerfil uid={post.autorUid} className={`truncate font-bold hover:underline ${classeItem(autor.corNome) || 'text-foreground'}`}>{autor.nome}</LinkPerfil>
          {post.autorVerificado && <SeloVerificado className="-ml-0.5 text-[13px]" />}
          <span className={`shrink-0 rounded-full px-1.5 py-px text-[10px] font-bold text-white dark:text-slate-950 ${ring.bg}`}>
            {ring.label}
          </span>
          <span className="shrink-0 text-foreground-muted">· {tempoRelativo(post.criadoEm)}</span>
          {post.editadoEm && <span className="shrink-0 text-xs text-foreground-muted">(editado)</span>}
        </header>

        {post.texto && (
          <p className={`mt-1 whitespace-pre-wrap break-words text-[15px] leading-snug text-foreground ${completo ? '' : 'line-clamp-[10]'}`}>
            <TextoComTags texto={post.texto} mencoes={post.mencoes} />
          </p>
        )}

        {ocultoPorDenuncias(post) && (meu || ehAdmin) && (
          <p className="mt-1.5 flex items-center gap-1.5 rounded-lg bg-red-500/10 px-2 py-1 text-xs font-semibold text-red-700 dark:text-red-300">
            <FaEyeSlash aria-hidden="true" /> Oculta para os outros por denúncias, aguardando a moderação.
          </p>
        )}

        {post.enquete && <Enquete post={post} onErro={onErro} />}

        {post.imagemId && (
          // Toque na imagem: abre inteira em tela cheia. Na tela do post ela já aparece sem cortes.
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setImagemAberta(true);
            }}
            aria-label="Ver imagem inteira"
            className="mt-2.5 block w-full cursor-zoom-in overflow-hidden rounded-2xl border border-border bg-foreground/5"
          >
            <ImagemSalva
              id={post.imagemId}
              alt={post.texto ? `Imagem da publicação: ${post.texto.slice(0, 80)}` : 'Imagem da publicação'}
              className={completo ? 'max-h-[70vh] w-full object-contain' : 'aspect-[4/3] max-h-[28rem] w-full object-cover'}
            />
          </button>
        )}

        {post.figurinha?.imagemId && (
          <ImagemSalva id={post.figurinha.imagemId} alt="Figurinha" className="mt-2 h-40 w-40 object-contain" />
        )}
        {gifValido(post.gif) && (
          <img
            src={post.gif.url}
            alt="GIF"
            loading="lazy"
            style={post.gif.largura && post.gif.altura ? { aspectRatio: `${post.gif.largura} / ${post.gif.altura}` } : undefined}
            className="mt-2.5 max-h-[28rem] w-full rounded-2xl border border-border object-cover"
          />
        )}

        <GradeMidias
          midias={midiasDe(post)}
          maxAltura={completo ? '70vh' : '28rem'}
          className="mt-2.5 rounded-2xl border border-border"
        />

        <footer className="-ml-1.5 mt-1.5 flex min-w-0 items-center gap-0.5 text-foreground-muted min-[400px]:-ml-2.5 min-[400px]:gap-1">
          {completo ? (
            <span className={`${acao} cursor-default`}>
              <FaRegComment aria-hidden="true" /> {post.totalComentarios || 0}
            </span>
          ) : (
            <Link
              to={`/post?id=${post.id}`}
              onClick={(e) => e.stopPropagation()}
              aria-label={`Comentários (${post.totalComentarios || 0})`}
              className={`${acao} hover:text-primary-text`}
            >
              <FaRegComment aria-hidden="true" /> {post.totalComentarios || 0}
            </Link>
          )}

          <button
            type="button"
            onClick={curtir}
            aria-pressed={curtiu}
            aria-label={`${curtiu ? 'Descurtir' : 'Curtir'} (${totalCurtidas})`}
            className={`${acao} ${curtiu ? 'text-ring-heart' : 'hover:text-ring-heart'}`}
          >
            {curtiu ? <FaHeart aria-hidden="true" className="animate-scaleUp" /> : <FaRegHeart aria-hidden="true" />}
            {totalCurtidas}
          </button>

          <span title="Visualizações (cada protetor conta uma vez)" aria-label={`${visualizacoes} ${visualizacoes === 1 ? 'visualização' : 'visualizações'}`} className={`${acao} cursor-default`}>
            <FaChartSimple aria-hidden="true" /> {visualizacoes}
          </span>

          <button type="button" onClick={compartilhar} aria-label="Encaminhar publicação" className={`${acao} hover:text-primary-text`}>
            <FaShareNodes aria-hidden="true" />
          </button>

          {usuario && (
            <button
              type="button"
              onClick={salvar}
              aria-pressed={salvo}
              aria-label={salvo ? 'Remover dos salvos' : 'Salvar publicação'}
              className={`${acao} ${salvo ? 'text-primary-text' : 'hover:text-primary-text'}`}
            >
              {salvo ? <FaBookmark aria-hidden="true" /> : <FaRegBookmark aria-hidden="true" />}
            </button>
          )}

          {meu && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setEditando(post.texto || '');
              }}
              aria-label="Editar publicação"
              className={`${acao} ml-auto hover:text-primary-text`}
            >
              <FaPen aria-hidden="true" />
            </button>
          )}

          {usuario && !meu && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setDenunciando(true);
              }}
              aria-label="Denunciar publicação"
              className={`${acao} ml-auto hover:text-red-600`}
            >
              <FaFlag aria-hidden="true" />
            </button>
          )}

          {(meu || ehAdmin) && (
            <button
              type="button"
              onClick={apagar}
              disabled={apagando}
              aria-label="Apagar publicação"
              className={`${acao} ${meu ? '' : 'ml-auto'} hover:text-ring-fire`}
            >
              <FaTrash aria-hidden="true" />
            </button>
          )}
        </footer>
      </div>

      {imagemAberta && (
        <VisualizadorImagem
          id={post.imagemId}
          alt={post.texto ? `Imagem da publicação: ${post.texto.slice(0, 80)}` : 'Imagem da publicação'}
          onFechar={() => setImagemAberta(false)}
        />
      )}

      {denunciando && (
        <span onClick={(e) => e.stopPropagation()}>
          <Denunciar
            alvo={{ tipo: 'post', id: post.id, autorUid: post.autorUid, resumo: post.texto || (post.figurinha ? '(figurinha)' : post.gif ? '(GIF)' : post.midia ? `(${post.midia.tipo === 'gif' ? 'GIF' : 'vídeo'})` : '(imagem)') }}
            onFechar={() => setDenunciando(false)}
            onEnviada={() => onAviso?.('Denúncia enviada. Obrigado por cuidar da comunidade!')}
            onErro={onErro}
          />
        </span>
      )}

      {editando !== null && (
        <span onClick={(e) => e.stopPropagation()}>
          <Modal isOpen onClose={() => setEditando(null)} title="Editar publicação">
            <form onSubmit={salvarEdicao} className="space-y-4">
              <CampoRevisado
                value={editando}
                onChange={(e) => setEditando(e.target.value)}
                maxLength={FEED.limiteTexto}
                rows={4}
                alturaMaxima={260}
                aria-label="Texto da publicação"
                caixaClassName="rounded-2xl border border-border bg-background focus-within:border-primary"
                className="px-4 py-3 text-[16px] leading-snug text-foreground"
              />
              <p className="text-right text-xs text-foreground-muted">{editando.length}/{FEED.limiteTexto}</p>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setEditando(null)} className="cursor-pointer rounded-xl px-4 py-2 text-sm font-bold text-foreground-muted">Cancelar</button>
                <button type="submit" disabled={salvandoEdicao} className="cursor-pointer rounded-xl bg-primary-dark px-4 py-2 text-sm font-bold text-white disabled:opacity-50 dark:text-slate-950">
                  {salvandoEdicao ? 'Salvando...' : 'Salvar'}
                </button>
              </div>
            </form>
          </Modal>
        </span>
      )}

      {encaminhando && (
        <span onClick={(e) => e.stopPropagation()}>
          <EncaminharPublicacao post={post} onFechar={() => setEncaminhando(false)} />
        </span>
      )}
    </article>
  );
}
