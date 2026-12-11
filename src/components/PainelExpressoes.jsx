import { useEffect, useRef, useState } from 'react';
import { FaRegFaceSmile, FaPlus, FaXmark, FaMagnifyingGlass, FaMobileScreen } from 'react-icons/fa6';
import { TbSticker } from 'react-icons/tb';
import SeletorEmoji from './SeletorEmoji';
import ImagemSalva from './ImagemSalva';
import { PROPORCOES, useEscolherERecortar } from './RecortarImagem';
import { criarFigurinha, removerFigurinha, useMinhasFigurinhas } from '../lib/figurinhas';
import { buscaDeGifsAtiva, buscarGifs } from '../lib/gifs';
import { useVoltarAndroid } from '../lib/rotas';

const ABAS = [
  { id: 'emoji', rotulo: 'Emojis', conteudo: <FaRegFaceSmile aria-hidden="true" className="text-lg" /> },
  { id: 'gif', rotulo: 'GIFs', conteudo: <span className="text-xs font-black tracking-wide">GIF</span> },
  { id: 'figurinha', rotulo: 'Figurinhas', conteudo: <TbSticker aria-hidden="true" className="text-xl" /> },
];

// ---------- Aba GIF ----------
function AbaGif({ onGif, onGifDoCelular, onErro }) {
  const [termo, setTermo] = useState('');
  const [gifs, setGifs] = useState([]);
  const [carregando, setCarregando] = useState(false);

  useEffect(() => {
    if (!buscaDeGifsAtiva) return undefined;
    let ativo = true;
    const timer = setTimeout(async () => {
      setCarregando(true);
      try {
        const lista = await buscarGifs(termo);
        if (ativo) setGifs(lista);
      } catch (erro) {
        if (ativo) onErro?.(erro.message);
      } finally {
        if (ativo) setCarregando(false);
      }
    }, termo ? 400 : 0);
    return () => {
      ativo = false;
      clearTimeout(timer);
    };
  }, [termo, onErro]);

  const botaoCelular = (
    <button
      type="button"
      onClick={onGifDoCelular}
      className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-border py-2 text-sm font-bold text-primary-text active:bg-primary/10"
    >
      <FaMobileScreen aria-hidden="true" /> Enviar GIF do celular
    </button>
  );

  if (!buscaDeGifsAtiva) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-4 text-center">
        <p className="text-sm text-foreground-muted">A busca de GIFs ainda não foi ativada nesta versão.</p>
        {botaoCelular}
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 p-2">
        <label className="flex min-w-0 flex-1 items-center gap-2 rounded-xl bg-background px-3 py-1.5">
          <FaMagnifyingGlass aria-hidden="true" className="shrink-0 text-foreground-muted" />
          <input
            value={termo}
            onChange={(e) => setTermo(e.target.value)}
            placeholder="Pesquisar GIFs"
            aria-label="Pesquisar GIFs"
            enterKeyHint="search"
            className="min-w-0 flex-1 bg-transparent text-[16px] text-foreground placeholder:text-foreground-muted/70 focus:outline-none"
          />
        </label>
        <button type="button" onClick={onGifDoCelular} aria-label="Enviar GIF do celular" className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-primary-text active:bg-primary/10">
          <FaMobileScreen aria-hidden="true" />
        </button>
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-2 gap-1 overflow-y-auto px-2 pb-1 sm:grid-cols-3">
        {carregando && gifs.length === 0 &&
          Array.from({ length: 6 }, (_, i) => <span key={i} className="h-24 animate-pulse rounded-lg bg-foreground/10" />)}
        {gifs.map((g) => (
          <button key={g.id} type="button" onClick={() => onGif(g)} aria-label={`Enviar GIF: ${g.titulo}`} className="cursor-pointer overflow-hidden rounded-lg bg-foreground/5 active:scale-95">
            <img src={g.previa} alt="" loading="lazy" className="h-24 w-full object-cover" />
          </button>
        ))}
        {!carregando && gifs.length === 0 && <p className="col-span-full py-6 text-center text-sm text-foreground-muted">Nenhum GIF encontrado.</p>}
      </div>
      <p className="py-1 text-center text-[10px] font-bold uppercase tracking-wider text-foreground-muted">Powered by GIPHY</p>
    </div>
  );
}

// ---------- Aba Figurinhas ----------
function AbaFigurinhas({ usuarioUid, onFigurinha, onErro, onAviso }) {
  const figurinhas = useMinhasFigurinhas(usuarioUid);
  const [criando, setCriando] = useState(false);
  const [editando, setEditando] = useState(false);

  const criar = async (arquivo) => {
    try {
      setCriando(true);
      await criarFigurinha(arquivo);
      onAviso?.('Figurinha criada! Toque nela para enviar.');
    } catch (erro) {
      onErro?.(erro.message);
    } finally {
      setCriando(false);
    }
  };

  const [abrirFoto, janelaRecorte] = useEscolherERecortar(criar, onErro, { proporcoes: [PROPORCOES.quadrado] });

  const remover = async (id) => {
    try {
      await removerFigurinha(id);
    } catch (erro) {
      onErro?.(erro.message);
    }
  };

  return (
    <div className="flex h-full flex-col">
      {janelaRecorte}
      <div className="flex items-center justify-between px-3 pt-2">
        <p className="text-xs font-bold uppercase tracking-wider text-foreground-muted">Minhas figurinhas</p>
        {figurinhas.length > 0 && (
          <button type="button" onClick={() => setEditando((v) => !v)} className="cursor-pointer text-xs font-bold text-primary-text">
            {editando ? 'Pronto' : 'Editar'}
          </button>
        )}
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-4 content-start gap-2 overflow-y-auto p-2 sm:grid-cols-5">
        <button
          type="button"
          onClick={abrirFoto}
          disabled={criando}
          aria-label="Criar figurinha a partir de uma foto"
          className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-border text-foreground-muted active:bg-foreground/5 disabled:opacity-60"
        >
          {criando ? (
            <span className="h-6 w-6 animate-spin rounded-full border-2 border-foreground/20 border-t-foreground/70" />
          ) : (
            <>
              <FaPlus aria-hidden="true" className="text-lg" />
              <span className="text-[10px] font-bold">Criar</span>
            </>
          )}
        </button>

        {figurinhas.map((id) => (
          <div key={id} className="relative aspect-square">
            <button
              type="button"
              onClick={() => (editando ? remover(id) : onFigurinha(id))}
              aria-label={editando ? 'Remover figurinha' : 'Enviar figurinha'}
              className={`h-full w-full cursor-pointer transition active:scale-90 ${editando ? 'animate-pulse' : ''}`}
            >
              <ImagemSalva id={id} alt="" className="h-full w-full rounded-lg object-contain" />
            </button>
            {editando && (
              <span aria-hidden="true" className="pointer-events-none absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-ring-fire text-[10px] text-white shadow">
                <FaXmark />
              </span>
            )}
          </div>
        ))}
      </div>
      {figurinhas.length === 0 && !criando && (
        <p className="px-4 pb-3 text-center text-xs text-foreground-muted">
          Toque em <strong>Criar</strong> para transformar uma foto em figurinha. Figurinhas recebidas podem ser salvas segurando a mensagem.
        </p>
      )}
    </div>
  );
}

// Fecha o painel com toque fora dele, o voltar do Android, Esc ou o X (onFechar).
// Toques dentro do painel (e das janelas abertas a partir dele, como o recorte da figurinha,
// que é um portal filho dele no React) são marcados antes de chegar ao documento.
// Quem abre o painel marca o próprio botão com data-abre-painel (senão o toque nele fecharia
// e o clique reabriria o painel).
function useFecharPainel(onFechar) {
  const fechar = useRef(onFechar);
  fechar.current = onFechar;
  const toqueDentro = useRef(null);
  const ativo = Boolean(onFechar);
  useVoltarAndroid(ativo, () => fechar.current?.(), 195);

  useEffect(() => {
    if (!ativo) return undefined;
    const aoTocar = (e) => {
      if (e === toqueDentro.current) return;
      // Menus do Ionic (ex.: "Tirar foto / Escolher da galeria" ao criar figurinha) ficam fora do painel.
      if (e.target.closest?.('[data-abre-painel], ion-action-sheet, ion-alert, ion-modal, ion-popover')) return;
      fechar.current?.();
    };
    const aoTeclar = (e) => e.key === 'Escape' && fechar.current?.();
    document.addEventListener('pointerdown', aoTocar);
    document.addEventListener('keydown', aoTeclar);
    return () => {
      document.removeEventListener('pointerdown', aoTocar);
      document.removeEventListener('keydown', aoTeclar);
    };
  }, [ativo]);

  return (e) => {
    toqueDentro.current = e.nativeEvent;
  };
}

// Painel do chat com abas Emoji | GIF | Figurinhas (como no WhatsApp).
export default function PainelExpressoes({ usuarioUid, abaInicial = 'emoji', onEmoji, onGif, onGifDoCelular, onFigurinha, onErro, onAviso, onFechar, saindo = false }) {
  const [aba, setAba] = useState(abaInicial);
  const marcarToqueDentro = useFecharPainel(onFechar);

  return (
    <div onPointerDown={marcarToqueDentro} className={`flex h-80 origin-bottom flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-xl ${saindo ? 'saida-escala' : 'animate-scaleUp'}`}>
      <div className="min-h-0 flex-1" role="tabpanel" aria-label={ABAS.find((a) => a.id === aba).rotulo}>
        {aba === 'emoji' && <SeletorEmoji simples onEscolher={onEmoji} className="h-full [&>div:last-child]:max-h-none [&>div:last-child]:h-[calc(100%-2.75rem)]" />}
        {aba === 'gif' && <AbaGif onGif={onGif} onGifDoCelular={onGifDoCelular} onErro={onErro} />}
        {aba === 'figurinha' && <AbaFigurinhas usuarioUid={usuarioUid} onFigurinha={onFigurinha} onErro={onErro} onAviso={onAviso} />}
      </div>

      <div role="tablist" aria-label="Emojis, GIFs e figurinhas" className="m-2 flex rounded-full border border-border p-0.5">
        {ABAS.map((a) => (
          <button
            key={a.id}
            type="button"
            role="tab"
            aria-selected={aba === a.id}
            aria-label={a.rotulo}
            onClick={() => setAba(a.id)}
            className={`flex h-9 flex-1 cursor-pointer items-center justify-center rounded-full transition ${
              aba === a.id ? 'bg-foreground/10 text-foreground' : 'text-foreground-muted'
            }`}
          >
            {a.conteudo}
          </button>
        ))}
        {onFechar && (
          <button
            type="button"
            onClick={onFechar}
            aria-label="Fechar emojis, GIFs e figurinhas"
            className="ml-0.5 flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-foreground-muted active:bg-foreground/10"
          >
            <FaXmark aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
