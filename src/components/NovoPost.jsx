import { useState } from 'react';
import { FaImage, FaXmark, FaSquarePollVertical, FaPlus } from 'react-icons/fa6';
import Avatar from './Avatar';
import CampoRevisado from './RevisaoTexto';
import { useMencoes } from './SugestoesMencao';
import { PROPORCOES, useEscolherERecortar } from './RecortarImagem';
import { useAnexoMidia, PreviaAnexoMidia } from './AnexoMidia';
import { comprimirImagem } from '../lib/imagens';
import { apagarMidia } from '../lib/midias';
import { FEED, publicarPost } from '../lib/feed';
import { useAuth } from '../context/AuthContext';

// Caixa "O que está acontecendo?" do topo do feed: texto, foto/vídeo/GIF e botão de publicar.
export default function NovoPost({ onPublicado, onErro }) {
  const { perfil, setPerfil } = useAuth();
  const [texto, setTexto] = useState('');
  const [imagem, setImagem] = useState(null);
  const [preparando, setPreparando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [opcoes, setOpcoes] = useState(null); // null = sem enquete
  const anexo = useAnexoMidia(onErro);

  const restante = FEED.limiteTexto - texto.length;
  const enqueteOk = !opcoes || (texto.trim() && opcoes.filter((o) => o.trim()).length >= 2);
  const podePublicar = (texto.trim() || imagem || anexo.temMidia) && enqueteOk && restante >= 0 && !enviando && !preparando && !anexo.ocupado;

  const escolherImagem = async (arquivo) => {
    if (!arquivo) return;
    anexo.limpar(); // foto OU vídeos/GIFs na mesma publicação
    try {
      setPreparando(true);
      setImagem(await comprimirImagem(arquivo, 'chat'));
    } catch (erro) {
      onErro?.(erro.message);
    } finally {
      setPreparando(false);
    }
  };

  const [abrirFoto, janelaRecorte] = useEscolherERecortar(escolherImagem, onErro, {
    proporcoes: [PROPORCOES.original, PROPORCOES.quadrado, PROPORCOES.retrato, PROPORCOES.paisagem],
    onMidia: (arquivo) => {
      setImagem(null);
      anexo.anexar(arquivo);
    },
  });

  const mencoes = useMencoes(texto, setTexto);

  const publicar = async (e) => {
    e.preventDefault();
    if (!podePublicar) return;
    let midias = [];
    try {
      setEnviando(true);
      midias = anexo.temMidia ? await anexo.enviar() : [];
      const perfilAtualizado = await publicarPost({ texto, imagem, midias, enquete: opcoes, mencoes: mencoes.mencoes() }, perfil);
      if (perfilAtualizado) setPerfil(perfilAtualizado);
      setTexto('');
      setImagem(null);
      anexo.limpar();
      setOpcoes(null);
      onPublicado?.();
    } catch (erro) {
      midias.forEach((m) => apagarMidia(m.id)); // não deixa arquivo enviado sem publicação
      onErro?.(erro.message);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <form onSubmit={publicar} className="flex gap-3 border-b border-border px-4 py-3.5">
      {janelaRecorte}
      <Avatar nome={perfil?.nome} anel={perfil?.anel} fotoId={perfil?.avatarId} tamanho="md" />

      <div className="min-w-0 flex-1">
        <label htmlFor="novo-post" className="sr-only">Nova publicação</label>
        <CampoRevisado
          id="novo-post"
          value={texto}
          onChange={mencoes.aoMudar}
          onSelect={mencoes.aoSelecionar}
          rows={2}
          maxLength={FEED.limiteTexto + 50}
          placeholder={opcoes ? 'Faça uma pergunta...' : 'O que está acontecendo na sua região?'}
          className="min-h-14 pt-2 text-[16px] leading-snug text-foreground placeholder:text-foreground-muted/70"
        />
        {mencoes.painel}

        {opcoes && (
          <div className="mt-2 space-y-2 rounded-2xl border border-border p-3">
            {opcoes.map((opcao, i) => (
              <div key={i} className="flex items-center gap-2">
                <input
                  value={opcao}
                  onChange={(e) => setOpcoes(opcoes.map((o, j) => (j === i ? e.target.value : o)))}
                  maxLength={60}
                  placeholder={`Opção ${i + 1}`}
                  aria-label={`Opção ${i + 1} da enquete`}
                  className="min-w-0 flex-1 rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
                />
                {opcoes.length > 2 && (
                  <button
                    type="button"
                    onClick={() => setOpcoes(opcoes.filter((_, j) => j !== i))}
                    aria-label={`Remover opção ${i + 1}`}
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-foreground-muted hover:bg-foreground/5"
                  >
                    <FaXmark aria-hidden="true" />
                  </button>
                )}
              </div>
            ))}
            <div className="flex items-center justify-between">
              {opcoes.length < 4 ? (
                <button type="button" onClick={() => setOpcoes([...opcoes, ''])} className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-bold text-primary-text">
                  <FaPlus aria-hidden="true" /> Adicionar opção
                </button>
              ) : (
                <span />
              )}
              <button type="button" onClick={() => setOpcoes(null)} className="cursor-pointer text-sm font-semibold text-foreground-muted">
                Remover enquete
              </button>
            </div>
          </div>
        )}

        <PreviaAnexoMidia anexo={anexo} />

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
          <button
            type="button"
            onClick={abrirFoto}
            disabled={preparando || enviando || anexo.cheio}
            aria-label="Adicionar imagem, vídeo ou GIF"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-lg text-primary-text active:bg-primary/10"
          >
            <FaImage aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setOpcoes(opcoes ? null : ['', ''])}
            aria-pressed={Boolean(opcoes)}
            aria-label="Criar enquete"
            className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-lg text-primary-text active:bg-primary/10 ${opcoes ? 'bg-primary/15' : ''}`}
          >
            <FaSquarePollVertical aria-hidden="true" />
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
