import { useState } from 'react';
import { FaImage, FaXmark, FaSquarePollVertical, FaPlus, FaRegFaceSmile } from 'react-icons/fa6';
import PainelExpressoes from './PainelExpressoes';
import ImagemSalva from './ImagemSalva';
import { escolherArquivo } from '../lib/midia';
import Avatar from './Avatar';
import CampoRevisado from './RevisaoTexto';
import { useMencoes } from './SugestoesMencao';
import { PROPORCOES, useEscolherERecortar } from './RecortarImagem';
import { useAnexoMidia, PreviaAnexoMidia } from './AnexoMidia';
import { comprimirImagem } from '../lib/imagens';
import { apagarMidia } from '../lib/midias';
import { FEED, publicarPost } from '../lib/feed';
import { useAuth } from '../context/AuthContext';

// Caixa "O que está acontecendo?" do topo do feed: texto, foto/vídeo/GIF, figurinha, emojis e botão de publicar.
// O painel Emoji | GIF | Figurinhas é o mesmo do chat e dos comentários.
export default function NovoPost({ onPublicado, onErro }) {
  const { usuario, perfil, setPerfil } = useAuth();
  const [texto, setTexto] = useState('');
  const [imagem, setImagem] = useState(null);
  const [preparando, setPreparando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [opcoes, setOpcoes] = useState(null); // null = sem enquete
  const anexo = useAnexoMidia(onErro);
  // Figurinha ou GIF do GIPHY escolhidos no painel (um por publicação, no lugar de foto/vídeos).
  const [figurinha, setFigurinha] = useState(null);
  const [gif, setGif] = useState(null);
  const [painelAberto, setPainelAberto] = useState(false);

  // Uma coisa por vez: foto, OU vídeos/GIFs do celular, OU figurinha, OU GIF.
  const limparAnexos = () => {
    setImagem(null);
    anexo.limpar();
    setFigurinha(null);
    setGif(null);
  };

  const restante = FEED.limiteTexto - texto.length;
  const enqueteOk = !opcoes || (texto.trim() && opcoes.filter((o) => o.trim()).length >= 2);
  const podePublicar = (texto.trim() || imagem || anexo.temMidia || figurinha || gif) && enqueteOk && restante >= 0 && !enviando && !preparando && !anexo.ocupado;

  const escolherImagem = async (arquivo) => {
    if (!arquivo) return;
    limparAnexos(); // foto OU vídeos/GIFs OU figurinha/GIF na mesma publicação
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
      setFigurinha(null);
      setGif(null);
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
      const perfilAtualizado = await publicarPost({ texto, imagem, midias, figurinha, gif, enquete: opcoes, mencoes: mencoes.mencoes() }, perfil);
      if (perfilAtualizado) setPerfil(perfilAtualizado);
      setTexto('');
      limparAnexos();
      setPainelAberto(false);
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

        {painelAberto && (
          <div className="mt-2">
            <PainelExpressoes
              usuarioUid={usuario?.uid}
              onEmoji={(emoji) => setTexto((t) => t + emoji)}
              onGif={(g) => {
                limparAnexos();
                setGif(g);
                setPainelAberto(false);
              }}
              onGifDoCelular={() =>
                escolherArquivo('image/gif').then((arquivo) => {
                  if (!arquivo) return;
                  limparAnexos();
                  anexo.anexar(arquivo);
                  setPainelAberto(false);
                })
              }
              onFigurinha={(imagemId) => {
                limparAnexos();
                setFigurinha({ imagemId });
                setPainelAberto(false);
              }}
              onErro={onErro}
            />
          </div>
        )}

        {(figurinha || gif) && (
          <div className="relative mt-2 inline-block">
            {figurinha ? (
              <ImagemSalva id={figurinha.imagemId} alt="Figurinha escolhida" className="h-32 w-32 object-contain" />
            ) : (
              <img src={gif.url} alt="GIF escolhido" className="max-h-48 rounded-2xl border border-border" />
            )}
            <button
              type="button"
              onClick={() => {
                setFigurinha(null);
                setGif(null);
              }}
              aria-label={figurinha ? 'Remover figurinha' : 'Remover GIF'}
              className="absolute right-1 top-1 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-black/60 text-white"
            >
              <FaXmark aria-hidden="true" />
            </button>
          </div>
        )}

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
            onClick={() => setPainelAberto((v) => !v)}
            aria-label="Emojis, GIFs e figurinhas"
            aria-expanded={painelAberto}
            className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-lg text-primary-text active:bg-primary/10 ${painelAberto ? 'bg-primary/15' : ''}`}
          >
            <FaRegFaceSmile aria-hidden="true" />
          </button>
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
