import { useRef, useState } from 'react';
import { FaImage, FaXmark } from 'react-icons/fa6';
import Avatar from './Avatar';
import RevisaoTexto from './RevisaoTexto';
import { comprimirImagem } from '../lib/imagens';
import { FEED, publicarPost } from '../lib/feed';
import { useAuth } from '../context/AuthContext';

// Caixa "O que está acontecendo?" do topo do feed: texto, foto e botão de publicar.
export default function NovoPost({ onPublicado, onErro }) {
  const { perfil, setPerfil } = useAuth();
  const inputRef = useRef(null);
  const [texto, setTexto] = useState('');
  const [imagem, setImagem] = useState(null);
  const [preparando, setPreparando] = useState(false);
  const [enviando, setEnviando] = useState(false);

  const restante = FEED.limiteTexto - texto.length;
  const podePublicar = (texto.trim() || imagem) && restante >= 0 && !enviando && !preparando;

  const escolherImagem = async (arquivo) => {
    if (!arquivo) return;
    try {
      setPreparando(true);
      setImagem(await comprimirImagem(arquivo, 'chat'));
    } catch (erro) {
      onErro?.(erro.message);
    } finally {
      setPreparando(false);
    }
  };

  const publicar = async (e) => {
    e.preventDefault();
    if (!podePublicar) return;
    try {
      setEnviando(true);
      const perfilAtualizado = await publicarPost({ texto, imagem }, perfil);
      if (perfilAtualizado) setPerfil(perfilAtualizado);
      setTexto('');
      setImagem(null);
      onPublicado?.();
    } catch (erro) {
      onErro?.(erro.message);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <form onSubmit={publicar} className="flex gap-3 border-b border-border px-4 py-3.5">
      <Avatar nome={perfil?.nome} anel={perfil?.anel} fotoId={perfil?.avatarId} tamanho="md" />

      <div className="min-w-0 flex-1">
        <label htmlFor="novo-post" className="sr-only">Nova publicação</label>
        <textarea
          id="novo-post"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          rows={texto ? 3 : 2}
          maxLength={FEED.limiteTexto + 50}
          placeholder="O que está acontecendo na sua região?"
          lang="pt-BR"
          spellCheck
          autoCorrect="on"
          autoCapitalize="sentences"
          className="w-full resize-none bg-transparent pt-2 text-[16px] leading-snug text-foreground placeholder:text-foreground-muted/70 focus:outline-none"
        />

        <RevisaoTexto texto={texto} onCorrigir={setTexto} />

        {(imagem || preparando) && (
          <div className="relative mt-2 overflow-hidden rounded-2xl border border-border">
            {imagem ? (
              <img src={imagem} alt="Pré-visualização da imagem" className="aspect-[4/3] w-full object-cover" />
            ) : (
              <div className="aspect-[4/3] w-full animate-pulse bg-foreground/10" />
            )}
            {imagem && (
              <button
                type="button"
                onClick={() => setImagem(null)}
                aria-label="Remover imagem"
                className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white"
              >
                <FaXmark aria-hidden="true" />
              </button>
            )}
          </div>
        )}

        <div className="mt-2 flex items-center gap-2 border-t border-border pt-2">
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            className="sr-only"
            aria-label="Escolher imagem"
            onChange={(e) => {
              escolherImagem(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={preparando || enviando}
            aria-label="Adicionar imagem"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-lg text-primary-text active:bg-primary/10"
          >
            <FaImage aria-hidden="true" />
          </button>

          <span className={`ml-auto text-xs font-semibold ${restante < 0 ? 'text-ring-fire' : 'text-foreground-muted'}`}>
            {texto && restante}
          </span>

          <button
            type="submit"
            disabled={!podePublicar}
            className="rounded-full bg-primary-dark px-4 py-1.5 text-sm font-bold text-white transition disabled:opacity-40 dark:text-slate-950"
          >
            {enviando ? 'Publicando...' : 'Publicar'}
          </button>
        </div>
      </div>
    </form>
  );
}
