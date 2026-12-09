import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FaXmark, FaCheck, FaMagnifyingGlassMinus, FaMagnifyingGlassPlus, FaRotateRight } from 'react-icons/fa6';
import { raizPortal } from '../lib/portal';
import { useVoltarAndroid } from '../lib/rotas';
import { ehVideoOuGif, useEscolherFoto } from '../lib/midia';

// Formatos de recorte prontos. valor = largura / altura (null = imagem inteira, sem cortar).
export const PROPORCOES = {
  original: { id: 'original', rotulo: 'Original', valor: null },
  quadrado: { id: 'quadrado', rotulo: '1:1', valor: 1 },
  retrato: { id: 'retrato', rotulo: '4:5', valor: 4 / 5 },
  paisagem: { id: 'paisagem', rotulo: '16:9', valor: 16 / 9 },
  banner: { id: 'banner', rotulo: '3:1', valor: 3 },
  story: { id: 'story', rotulo: '9:16', valor: 9 / 16 },
};

const ZOOM_MAXIMO = 4;
const LADO_MAXIMO_SAIDA = 2000;

function carregarImagem(arquivo) {
  return new Promise((resolver, rejeitar) => {
    const url = URL.createObjectURL(arquivo);
    const img = new Image();
    img.onload = () => resolver({ img, url });
    img.onerror = () => {
      URL.revokeObjectURL(url);
      rejeitar(new Error('Não foi possível abrir esta imagem.'));
    };
    img.src = url;
  });
}

const limitar = (v, min, max) => Math.min(max, Math.max(min, v));

// Tela de recorte: arraste para posicionar, pinça (ou a barra) para dar zoom,
// escolha o formato e gire. Devolve um novo arquivo só com a parte escolhida.
export default function RecortarImagem({ arquivo, proporcoes = [PROPORCOES.original], redondo = false, onPronto, onCancelar }) {
  const [imagem, setImagem] = useState(null); // { img, url }
  const [erro, setErro] = useState('');
  const [proporcao, setProporcao] = useState(proporcoes[0]);
  const [giro, setGiro] = useState(0); // 0, 90, 180, 270
  const [zoom, setZoom] = useState(1);
  const [desvio, setDesvio] = useState({ x: 0, y: 0 });
  const [area, setArea] = useState({ w: 320, h: 480 });
  const [salvando, setSalvando] = useState(false);
  const palco = useRef(null);
  const toques = useRef(new Map());
  const pinca = useRef(null);

  useVoltarAndroid(true, onCancelar, 200);

  useEffect(() => {
    let ativo = true;
    let url = null;
    carregarImagem(arquivo)
      .then((r) => {
        url = r.url;
        if (ativo) setImagem(r);
        else URL.revokeObjectURL(r.url);
      })
      .catch((e) => ativo && setErro(e.message));
    return () => {
      ativo = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [arquivo]);

  // Espaço disponível para a moldura (muda com a tela e o teclado).
  useLayoutEffect(() => {
    const medir = () => {
      const r = palco.current?.getBoundingClientRect();
      if (r) setArea({ w: r.width - 32, h: r.height - 32 });
    };
    medir();
    const obs = new ResizeObserver(medir);
    if (palco.current) obs.observe(palco.current);
    return () => obs.disconnect();
  }, []);

  // Tamanho da imagem já girada.
  const deitada = giro % 180 !== 0;
  const larguraImg = imagem ? (deitada ? imagem.img.naturalHeight : imagem.img.naturalWidth) : 1;
  const alturaImg = imagem ? (deitada ? imagem.img.naturalWidth : imagem.img.naturalHeight) : 1;

  // Moldura: o maior retângulo do formato escolhido que cabe na tela.
  const razao = proporcao.valor ?? larguraImg / alturaImg;
  let fw = Math.max(80, area.w);
  let fh = fw / razao;
  if (fh > area.h) {
    fh = Math.max(80, area.h);
    fw = fh * razao;
  }

  // A imagem sempre cobre a moldura toda (escala "cover"), e o zoom aumenta a partir daí.
  const base = Math.max(fw / larguraImg, fh / alturaImg);
  const escala = base * zoom;
  const dw = larguraImg * escala;
  const dh = alturaImg * escala;
  const maxX = Math.max(0, (dw - fw) / 2);
  const maxY = Math.max(0, (dh - fh) / 2);
  const x = limitar(desvio.x, -maxX, maxX);
  const y = limitar(desvio.y, -maxY, maxY);

  const trocarProporcao = (p) => {
    setProporcao(p);
    setZoom(1);
    setDesvio({ x: 0, y: 0 });
  };

  const girar = () => {
    setGiro((g) => (g + 90) % 360);
    setZoom(1);
    setDesvio({ x: 0, y: 0 });
  };

  // ---------- Arrastar e pinça ----------
  const aoApertar = (e) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    toques.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (toques.current.size === 2) {
      const [a, b] = [...toques.current.values()];
      pinca.current = { distancia: Math.hypot(a.x - b.x, a.y - b.y), zoom };
    }
  };

  const aoMover = (e) => {
    const anterior = toques.current.get(e.pointerId);
    if (!anterior) return;
    const atual = { x: e.clientX, y: e.clientY };
    toques.current.set(e.pointerId, atual);
    if (toques.current.size === 2 && pinca.current) {
      const [a, b] = [...toques.current.values()];
      const distancia = Math.hypot(a.x - b.x, a.y - b.y);
      setZoom(limitar((pinca.current.zoom * distancia) / pinca.current.distancia, 1, ZOOM_MAXIMO));
    } else if (toques.current.size === 1) {
      setDesvio({ x: x + atual.x - anterior.x, y: y + atual.y - anterior.y });
    }
  };

  const aoSoltar = (e) => {
    toques.current.delete(e.pointerId);
    if (toques.current.size < 2) pinca.current = null;
  };

  const aoRolar = (e) => setZoom((z) => limitar(z * (e.deltaY < 0 ? 1.1 : 0.9), 1, ZOOM_MAXIMO));

  // ---------- Gerar o arquivo recortado ----------
  const confirmar = useCallback(async () => {
    if (!imagem) return;
    // Sem cortar, sem girar: devolve a foto original.
    if (!proporcao.valor && giro === 0 && zoom === 1) return onPronto(arquivo);
    try {
      setSalvando(true);
      // Recorte em pixels da imagem (já girada).
      const sw = fw / escala;
      const sh = fh / escala;
      const sx = (dw / 2 - fw / 2 - x) / escala;
      const sy = (dh / 2 - fh / 2 - y) / escala;
      const reducao = Math.min(1, LADO_MAXIMO_SAIDA / Math.max(sw, sh));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(sw * reducao);
      canvas.height = Math.round(sh * reducao);
      const ctx = canvas.getContext('2d');
      ctx.scale(reducao, reducao);
      ctx.translate(-sx, -sy);
      // Gira em torno do centro da imagem girada.
      ctx.translate(larguraImg / 2, alturaImg / 2);
      ctx.rotate((giro * Math.PI) / 180);
      ctx.drawImage(imagem.img, -imagem.img.naturalWidth / 2, -imagem.img.naturalHeight / 2);
      const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.92));
      if (!blob) throw new Error('Não foi possível recortar a imagem.');
      onPronto(new File([blob], 'recorte.jpg', { type: 'image/jpeg' }));
    } catch (e) {
      setErro(e.message);
      setSalvando(false);
    }
  }, [imagem, proporcao, giro, zoom, arquivo, onPronto, fw, fh, escala, dw, dh, x, y, larguraImg, alturaImg]);

  const botaoTopo = 'flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-xl text-white hover:bg-white/10';

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Recortar imagem" className="fixed inset-0 z-[150] flex flex-col bg-black text-white animate-fadeIn">
      <header className="flex items-center gap-2 px-2 pb-2 pt-[calc(var(--ion-safe-area-top)+0.5rem)]">
        <button type="button" onClick={onCancelar} aria-label="Cancelar" className={botaoTopo}>
          <FaXmark aria-hidden="true" />
        </button>
        <p className="flex-1 text-center font-bold">Ajustar foto</p>
        <button type="button" onClick={girar} aria-label="Girar 90 graus" className={botaoTopo}>
          <FaRotateRight aria-hidden="true" />
        </button>
      </header>

      <div
        ref={palco}
        className="relative flex min-h-0 flex-1 touch-none select-none items-center justify-center overflow-hidden"
        onPointerDown={aoApertar}
        onPointerMove={aoMover}
        onPointerUp={aoSoltar}
        onPointerCancel={aoSoltar}
        onWheel={aoRolar}
      >
        {erro && <p className="px-6 text-center text-sm font-semibold text-red-300">{erro}</p>}
        {!erro && !imagem && <span className="h-10 w-10 animate-spin rounded-full border-4 border-white/30 border-t-white" />}
        {imagem && (
          <div
            className={`relative overflow-hidden shadow-[0_0_0_9999px_rgba(0,0,0,0.6)] ring-2 ring-white/90 ${redondo ? 'rounded-full' : 'rounded-md'}`}
            style={{ width: fw, height: fh }}
          >
            <img
              src={imagem.url}
              alt="Imagem sendo ajustada"
              draggable={false}
              className="pointer-events-none absolute max-w-none"
              style={{
                width: deitada ? dh : dw,
                height: deitada ? dw : dh,
                left: fw / 2 + x,
                top: fh / 2 + y,
                transform: `translate(-50%, -50%) rotate(${giro}deg)`,
              }}
            />
            {/* Grade de terços para ajudar a enquadrar. */}
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3 opacity-40">
              {Array.from({ length: 9 }, (_, i) => (
                <span key={i} className="border-[0.5px] border-white/50" />
              ))}
            </div>
          </div>
        )}
      </div>

      <footer className="space-y-3 px-4 pb-[calc(var(--ion-safe-area-bottom)+1rem)] pt-3">
        <div className="flex items-center gap-3">
          <FaMagnifyingGlassMinus aria-hidden="true" className="shrink-0 text-white/70" />
          <input
            type="range"
            min="1"
            max={ZOOM_MAXIMO}
            step="0.01"
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            aria-label="Zoom"
            className="w-full accent-white"
          />
          <FaMagnifyingGlassPlus aria-hidden="true" className="shrink-0 text-white/70" />
        </div>

        {proporcoes.length > 1 && (
          <div className="flex justify-center gap-2 overflow-x-auto" role="radiogroup" aria-label="Formato do recorte">
            {proporcoes.map((p) => (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={proporcao.id === p.id}
                onClick={() => trocarProporcao(p)}
                className={`shrink-0 cursor-pointer rounded-full px-4 py-1.5 text-sm font-bold transition ${
                  proporcao.id === p.id ? 'bg-white text-black' : 'bg-white/15 text-white'
                }`}
              >
                {p.rotulo}
              </button>
            ))}
          </div>
        )}

        <div className="flex gap-3">
          <button type="button" onClick={onCancelar} className="flex-1 cursor-pointer rounded-full bg-white/15 py-3 font-bold text-white">
            Cancelar
          </button>
          <button
            type="button"
            onClick={confirmar}
            disabled={!imagem || salvando}
            className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-full bg-white py-3 font-bold text-black disabled:opacity-50"
          >
            <FaCheck aria-hidden="true" /> {salvando ? 'Recortando...' : 'Usar foto'}
          </button>
        </div>
      </footer>
    </div>,
    raizPortal()
  );
}

// Escolher foto (câmera/galeria) e já abrir o recorte.
// Devolve [abrir, janela]: chame abrir() no botão e coloque {janela} no JSX.
// Com onMidia, também aceita vídeo e GIF: esses vão direto para onMidia, sem recorte.
// Com { onFotos, maxFotos }: várias fotos escolhidas de uma vez vão direto para onFotos(lista),
// sem recorte (recortar uma por uma seria cansativo); uma foto só continua indo para o recorte.
export function useEscolherERecortar(onArquivo, onErro, { proporcoes, redondo = false, onMidia, onFotos, maxFotos = 1 } = {}) {
  const [pendente, setPendente] = useState(null);
  const aoEscolher = useCallback(
    (arquivo) => {
      if (onMidia && ehVideoOuGif(arquivo)) onMidia(arquivo);
      // Sem onFotos, várias fotos de uma vez: só a primeira vai para o recorte.
      else setPendente((atual) => atual || arquivo);
    },
    [onMidia]
  );
  const aoEscolherVarios = useCallback(
    (lista) => {
      const fotos = lista.filter((a) => !(onMidia && ehVideoOuGif(a)));
      lista.filter((a) => onMidia && ehVideoOuGif(a)).forEach((a) => onMidia(a));
      if (fotos.length > 1 && onFotos) onFotos(fotos);
      else if (fotos.length) setPendente((atual) => atual || fotos[0]);
    },
    [onMidia, onFotos]
  );
  const abrir = useEscolherFoto(aoEscolher, onErro, { videoEGif: Boolean(onMidia), maxFotos, onVarios: aoEscolherVarios });

  const janela = pendente ? (
    <RecortarImagem
      arquivo={pendente}
      proporcoes={proporcoes}
      redondo={redondo}
      onCancelar={() => setPendente(null)}
      onPronto={(arquivo) => {
        setPendente(null);
        onArquivo(arquivo);
      }}
    />
  ) : null;

  return [abrir, janela];
}
