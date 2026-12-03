// Transforma o local digitado na missão ("Praça da Sé, São Paulo") em coordenadas para o mapa.
// Usa o Nominatim (OpenStreetMap), grátis, com no máximo 1 pedido por segundo e cache no aparelho.
const CHAVE_CACHE = 'geo-cache-v1';
const INTERVALO = 1100;

let cache = null;
let fila = Promise.resolve();
let ultimoPedido = 0;

function lerCache() {
  if (!cache) {
    try {
      cache = JSON.parse(localStorage.getItem(CHAVE_CACHE) || '{}');
    } catch {
      cache = {};
    }
  }
  return cache;
}

function salvarCache() {
  try {
    localStorage.setItem(CHAVE_CACHE, JSON.stringify(cache));
  } catch {
    // Sem espaço: tudo bem, só busca de novo depois.
  }
}

const normalizar = (texto) => String(texto || '').trim().toLowerCase().replace(/\s+/g, ' ');

export function coordenadaEmCache(texto) {
  const chave = normalizar(texto);
  return chave in lerCache() ? lerCache()[chave] : undefined;
}

async function buscar(texto) {
  const espera = Math.max(0, ultimoPedido + INTERVALO - Date.now());
  if (espera) await new Promise((r) => setTimeout(r, espera));
  ultimoPedido = Date.now();
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&accept-language=pt-BR&q=${encodeURIComponent(texto)}`;
  const resposta = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!resposta.ok) throw new Error('Falha ao buscar o local.');
  const [primeiro] = await resposta.json();
  return primeiro ? { lat: Number(primeiro.lat), lng: Number(primeiro.lon) } : null;
}

// Coordenadas de um texto de local (null = não encontrado). Pedidos vão em fila.
export function geocodificar(texto) {
  const chave = normalizar(texto);
  if (!chave) return Promise.resolve(null);
  const salvo = coordenadaEmCache(chave);
  if (salvo !== undefined) return Promise.resolve(salvo);

  const tarefa = fila.then(async () => {
    const jaTem = coordenadaEmCache(chave);
    if (jaTem !== undefined) return jaTem;
    try {
      const coords = await buscar(texto);
      lerCache()[chave] = coords;
      salvarCache();
      return coords;
    } catch {
      return null; // sem internet: não guarda, tenta de novo depois
    }
  });
  fila = tarefa.catch(() => null);
  return tarefa;
}

// Coordenadas de uma missão: as salvas nela ou as encontradas pelo texto do local.
export async function coordenadasDaMissao(missao) {
  if (Number.isFinite(missao.lat) && Number.isFinite(missao.lng)) return { lat: missao.lat, lng: missao.lng };
  return geocodificar(missao.location);
}

// Distância em km entre dois pontos (para "perto de mim").
export function distanciaKm(a, b) {
  const rad = (g) => (g * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}
