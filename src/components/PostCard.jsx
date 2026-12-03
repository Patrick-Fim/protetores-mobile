import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FaHeart, FaRegHeart, FaRegComment, FaShareNodes, FaTrash } from 'react-icons/fa6';
import Avatar from './Avatar';
import ImagemSalva from './ImagemSalva';
import { getRing } from '../lib/rings';
import { tempoRelativo } from '../lib/datas';
import { alternarCurtida, apagarPost } from '../lib/feed';
import { useAuth } from '../context/AuthContext';

// Uma publicação do feed, no estilo de rede social: autor, texto, imagem e ações.
// completo: na tela da publicação o texto não é cortado e o cartão não vira link.
export default function PostCard({ post, completo = false, onErro, onApagado }) {
  const navigate = useNavigate();
  const { usuario } = useAuth();
  const ring = getRing(post.autorAnel);
  const curtiuServidor = usuario ? (post.curtidas || []).includes(usuario.uid) : false;

  // Curtida otimista: a tela responde na hora e o servidor confirma depois.
  const [curtidaLocal, setCurtidaLocal] = useState(null);
  const curtiu = curtidaLocal ?? curtiuServidor;
  const totalCurtidas = (post.totalCurtidas || 0) + (curtidaLocal === null || curtidaLocal === curtiuServidor ? 0 : curtidaLocal ? 1 : -1);
  const [apagando, setApagando] = useState(false);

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

  const compartilhar = async (e) => {
    e.stopPropagation();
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
      await apagarPost(post);
      onApagado?.();
    } catch (erro) {
      setApagando(false);
      onErro?.(erro.message);
    }
  };

  const acao = 'flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1.5 text-sm font-semibold transition active:scale-95';

  return (
    <article
      onClick={abrir}
      className={`flex gap-3 border-b border-border px-4 py-3.5 ${completo ? '' : 'cursor-pointer active:bg-foreground/5'} ${apagando ? 'opacity-50' : ''}`}
    >
      <Avatar nome={post.autorNome} anel={post.autorAnel} fotoId={post.autorAvatarId} tamanho="md" />

      <div className="min-w-0 flex-1">
        <header className="flex items-center gap-1.5 text-sm">
          <span className="truncate font-bold text-foreground">{post.autorNome}</span>
          <span className={`shrink-0 rounded-full px-1.5 py-px text-[10px] font-bold text-white dark:text-slate-950 ${ring.bg}`}>
            {ring.label}
          </span>
          <span className="shrink-0 text-foreground-muted">· {tempoRelativo(post.criadoEm)}</span>
        </header>

        {post.texto && (
          <p className={`mt-1 whitespace-pre-wrap break-words text-[15px] leading-snug text-foreground ${completo ? '' : 'line-clamp-[10]'}`}>
            {post.texto}
          </p>
        )}

        {post.imagemId && (
          <ImagemSalva
            id={post.imagemId}
            alt={post.texto ? `Imagem da publicação: ${post.texto.slice(0, 80)}` : 'Imagem da publicação'}
            className="mt-2.5 max-h-[28rem] w-full rounded-2xl border border-border object-cover aspect-[4/3]"
          />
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

          <button type="button" onClick={compartilhar} aria-label="Compartilhar" className={`${acao} hover:text-primary-text`}>
            <FaShareNodes aria-hidden="true" />
          </button>

          {usuario?.uid === post.autorUid && (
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
    </article>
  );
}
