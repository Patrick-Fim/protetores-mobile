import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FaHeart, FaRegHeart, FaRegComment, FaShareNodes, FaTrash, FaChartSimple, FaFlag, FaEyeSlash } from 'react-icons/fa6';
import Avatar from './Avatar';
import ImagemSalva from './ImagemSalva';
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
import { alternarCurtida, apagarPost, registrarVisualizacao } from '../lib/feed';
import { useAuth } from '../context/AuthContext';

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
  const ring = getRing(post.autorAnel);
  const curtiuServidor = usuario ? (post.curtidas || []).includes(usuario.uid) : false;

  // Curtida otimista: a tela responde na hora e o servidor confirma depois.
  const [curtidaLocal, setCurtidaLocal] = useState(null);
  const curtiu = curtidaLocal ?? curtiuServidor;
  const totalCurtidas = (post.totalCurtidas || 0) + (curtidaLocal === null || curtidaLocal === curtiuServidor ? 0 : curtidaLocal ? 1 : -1);
  const [apagando, setApagando] = useState(false);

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
    const texto = `${post.autorNome} no Protetores da Terra: ${post.texto || ''}`.trim();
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

  const acao = 'flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1.5 text-sm font-semibold transition active:scale-95';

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
      <LinkPerfil uid={post.autorUid} aria-label={`Perfil de ${post.autorNome}`} className="shrink-0 self-start">
        <Avatar nome={post.autorNome} anel={post.autorAnel} fotoId={post.autorAvatarId} tamanho="md" moldura={post.autorMoldura} />
      </LinkPerfil>

      <div className="min-w-0 flex-1">
        <header className="flex items-center gap-1.5 text-sm">
          <LinkPerfil uid={post.autorUid} className={`truncate font-bold hover:underline ${classeItem(post.autorCorNome) || 'text-foreground'}`}>{post.autorNome}</LinkPerfil>
          {post.autorVerificado && <SeloVerificado className="-ml-0.5 text-[13px]" />}
          <span className={`shrink-0 rounded-full px-1.5 py-px text-[10px] font-bold text-white dark:text-slate-950 ${ring.bg}`}>
            {ring.label}
          </span>
          <span className="shrink-0 text-foreground-muted">· {tempoRelativo(post.criadoEm)}</span>
        </header>

        {post.texto && (
          <p className={`mt-1 whitespace-pre-wrap break-words text-[15px] leading-snug text-foreground ${completo ? '' : 'line-clamp-[10]'}`}>
            <TextoComTags texto={post.texto} />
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

        <footer className="-ml-2.5 mt-1.5 flex items-center gap-1 text-foreground-muted">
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
              className={`${acao} ml-auto hover:text-ring-fire`}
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
            alvo={{ tipo: 'post', id: post.id, autorUid: post.autorUid, resumo: post.texto || '(imagem)' }}
            onFechar={() => setDenunciando(false)}
            onEnviada={() => onAviso?.('Denúncia enviada. Obrigado por cuidar da comunidade!')}
            onErro={onErro}
          />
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
