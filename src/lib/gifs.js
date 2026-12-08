// Busca de GIFs (aba "GIF" do chat), pela API do GIPHY.
// O Tenor (que o WhatsApp usava) foi desligado pelo Google em 30/06/2026.
// A chave vem de VITE_GIPHY_KEY (arquivo .env.local ou variável no build). Sem chave, a aba
// mostra só a opção de mandar um GIF do celular.
// O GIF enviado é só um link do GIPHY: não ocupa espaço nem cota do Firebase.

const CHAVE = import.meta.env.VITE_GIPHY_KEY || '';
export const buscaDeGifsAtiva = Boolean(CHAVE);

const BASE = 'https://api.giphy.com/v1/gifs';

const paraGif = (g) => {
  const img = g.images?.fixed_width || g.images?.downsized || {};
  const previa = g.images?.fixed_width_small || img;
  return {
    id: g.id,
    titulo: g.title || 'GIF',
    url: img.url,
    previa: previa.url,
    largura: Number(img.width) || null,
    altura: Number(img.height) || null,
  };
};

// termo vazio = GIFs em alta.
export async function buscarGifs(termo = '', { offset = 0, limite = 30 } = {}) {
  if (!CHAVE) return [];
  const params = new URLSearchParams({ api_key: CHAVE, limit: String(limite), offset: String(offset), rating: 'pg-13' });
  let url = `${BASE}/trending?${params}`;
  if (termo.trim()) {
    params.set('q', termo.trim());
    params.set('lang', 'pt');
    url = `${BASE}/search?${params}`;
  }
  const resposta = await fetch(url);
  if (!resposta.ok) throw new Error('Não foi possível buscar GIFs agora.');
  const { data } = await resposta.json();
  return (data || []).map(paraGif).filter((g) => g.url);
}

// Só aceita links do próprio GIPHY dentro das mensagens (evita link qualquer no chat).
export const gifValido = (gif) => typeof gif?.url === 'string' && /^https:\/\/media\d*\.giphy\.com\//.test(gif.url);
