// Músicas do Deezer nas publicações (como no Instagram): busca, capa e o trecho de 30 s.
//
// A API pública do Deezer não exige chave, mas não libera chamadas diretas do navegador (CORS).
// Por isso a busca passa pela "ponte" (public/deezer-ponte.html): uma página aberta num iframe
// com sandbox, sem acesso ao login nem aos dados do app, que chama a API e devolve a resposta
// por postMessage. Aqui só aproveitamos os campos esperados, conferindo cada um.
//
// No post fica só { id, titulo, artista, capa, duracao }. O link do trecho (preview) do Deezer
// expira em poucas horas: ele é buscado de novo na hora de tocar (previaDaMusica).
// Música inteira: só no app/site do Deezer (botão "Ouvir no Deezer").

const CAPA_OK = /^https:\/\/[a-z-]+\.dzcdn\.net\/images\/cover\/[A-Za-z0-9]+\/[0-9x-]+\.jpg$/;
const PREVIA_OK = /^https:\/\/[a-z0-9-]+\.dzcdn\.net\/[^\s"'<>]+$/;
const TEMPO_LIMITE = 12000;

let ponte = null; // Promise<HTMLIFrameElement>
let proximoPedido = 1;
const pendentes = new Map(); // id → { resolver, rejeitar, timer }

function abrirPonte() {
  if (ponte) return ponte;
  ponte = new Promise((resolver, rejeitar) => {
    const iframe = document.createElement('iframe');
    iframe.src = '/deezer-ponte.html';
    iframe.setAttribute('sandbox', 'allow-scripts'); // sem allow-same-origin: origem opaca
    iframe.setAttribute('aria-hidden', 'true');
    iframe.tabIndex = -1;
    iframe.title = 'Ponte do Deezer';
    iframe.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none;';
    const limite = setTimeout(() => {
      ponte = null;
      iframe.remove();
      rejeitar(new Error('Não foi possível falar com o Deezer agora. Tente de novo.'));
    }, TEMPO_LIMITE);

    window.addEventListener('message', (e) => {
      if (e.source !== iframe.contentWindow) return;
      const d = e.data || {};
      if (d.pronta) {
        clearTimeout(limite);
        resolver(iframe);
        return;
      }
      const pedido = pendentes.get(d.id);
      if (!pedido) return;
      pendentes.delete(d.id);
      clearTimeout(pedido.timer);
      if (d.erro || !d.dados || typeof d.dados !== 'object') pedido.rejeitar(new Error('O Deezer não respondeu. Tente de novo.'));
      else if (d.dados.error) pedido.rejeitar(new Error('O Deezer recusou a busca agora. Espere um pouco e tente de novo.'));
      else pedido.resolver(d.dados);
    });
    document.body.appendChild(iframe);
  });
  return ponte;
}

async function chamarApi(caminho) {
  const iframe = await abrirPonte();
  const id = proximoPedido++;
  return new Promise((resolver, rejeitar) => {
    const timer = setTimeout(() => {
      pendentes.delete(id);
      rejeitar(new Error('O Deezer demorou para responder. Tente de novo.'));
    }, TEMPO_LIMITE);
    pendentes.set(id, { resolver, rejeitar, timer });
    iframe.contentWindow.postMessage({ id, caminho }, '*');
  });
}

const texto = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

// Confere e reduz uma faixa da API ao que guardamos (null se faltar algo).
function faixaDaApi(f) {
  if (!f || typeof f !== 'object' || !Number.isSafeInteger(f.id) || f.id <= 0 || f.readable === false) return null;
  const titulo = texto(f.title);
  const artista = texto(f.artist?.name);
  if (!titulo || !artista) return null;
  const capa = typeof f.album?.cover_medium === 'string' && CAPA_OK.test(f.album.cover_medium) ? f.album.cover_medium : null;
  const previa = typeof f.preview === 'string' && PREVIA_OK.test(f.preview) ? f.preview : null;
  if (!previa) return null; // sem trecho para tocar
  return { id: f.id, titulo, artista, capa, duracao: Number.isFinite(f.duration) ? Math.round(f.duration) : null, previa };
}

const cachePrevias = new Map(); // id → { url, ate }

function lembrarPrevias(faixas) {
  const ate = Date.now() + 20 * 60 * 1000;
  faixas.forEach((f) => cachePrevias.set(f.id, { url: f.previa, ate }));
  return faixas;
}

// Busca músicas pelo nome ou artista. Sem termo: as mais tocadas no Deezer agora.
export async function buscarMusicas(termo = '') {
  const t = String(termo || '').trim().slice(0, 100);
  const caminho = t ? `search?q=${encodeURIComponent(t)}&limit=25` : 'chart/0/tracks?limit=25';
  const resposta = await chamarApi(caminho);
  const lista = Array.isArray(resposta?.data) ? resposta.data : [];
  return lembrarPrevias(lista.map(faixaDaApi).filter(Boolean));
}

// Link do trecho de 30 s, buscado na hora (o do Deezer expira).
export async function previaDaMusica(id) {
  const guardada = cachePrevias.get(id);
  if (guardada && guardada.ate > Date.now()) return guardada.url;
  const faixa = faixaDaApi(await chamarApi(`track/${Number(id)}`));
  if (!faixa) throw new Error('Esta música não está mais disponível no Deezer.');
  lembrarPrevias([faixa]);
  return faixa.previa;
}

// O que vai gravado na publicação.
export const musicaParaPost = (m) => ({ id: m.id, titulo: texto(m.titulo), artista: texto(m.artista), capa: m.capa || null, duracao: m.duracao ?? null });

export const musicaValida = (m) =>
  Boolean(m) &&
  Number.isSafeInteger(m.id) &&
  m.id > 0 &&
  typeof m.titulo === 'string' &&
  typeof m.artista === 'string' &&
  (m.capa == null || (typeof m.capa === 'string' && CAPA_OK.test(m.capa)));

export const linkNoDeezer = (id) => `https://www.deezer.com/track/${Number(id)}`;

// Só uma música toca por vez no app: tocar uma pausa a anterior.
let tocandoAgora = null;
export function assumirTocador(audio) {
  if (tocandoAgora && tocandoAgora !== audio) tocandoAgora.pause();
  tocandoAgora = audio;
}
