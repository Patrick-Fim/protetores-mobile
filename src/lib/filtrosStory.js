// Filtros dos stories. Cada filtro é uma matriz de cor (4x5, valores de 0 a 1, em sRGB).
// A mesma matriz serve para a prévia (filtro SVG feColorMatrix, que o iPhone suporta) e para
// gravar a foto final (aplicada pixel a pixel num canvas), então o que se vê é o que sai.
import { FORMATOS_IMAGEM } from './imagens';

const IDENTIDADE = [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0];

// Aplica a matriz b depois da a (as duas 4x5; a 5ª linha implícita é 0 0 0 0 1).
function compor(a, b) {
  const r = new Array(20).fill(0);
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 5; j++) {
      let soma = j === 4 ? b[i * 5 + 4] : 0;
      for (let k = 0; k < 4; k++) soma += b[i * 5 + k] * a[k * 5 + j];
      r[i * 5 + j] = soma;
    }
  }
  return r;
}

const saturacao = (s) => {
  const [lr, lg, lb] = [0.2126, 0.7152, 0.0722];
  return [
    lr + (1 - lr) * s, lg - lg * s, lb - lb * s, 0, 0,
    lr - lr * s, lg + (1 - lg) * s, lb - lb * s, 0, 0,
    lr - lr * s, lg - lg * s, lb + (1 - lb) * s, 0, 0,
    0, 0, 0, 1, 0,
  ];
};
const contraste = (c) => {
  const o = 0.5 * (1 - c);
  return [c, 0, 0, 0, o, 0, c, 0, 0, o, 0, 0, c, 0, o, 0, 0, 0, 1, 0];
};
const canais = (r, g, b) => [r, 0, 0, 0, 0, 0, g, 0, 0, 0, 0, 0, b, 0, 0, 0, 0, 0, 1, 0];
const brilho = (v) => canais(v, v, v);
const tom = (r, g, b) => [1, 0, 0, 0, r, 0, 1, 0, 0, g, 0, 0, 1, 0, b, 0, 0, 0, 1, 0];
const sepia = (a) => {
  const s = [0.393, 0.769, 0.189, 0, 0, 0.349, 0.686, 0.168, 0, 0, 0.272, 0.534, 0.131, 0, 0, 0, 0, 0, 1, 0];
  return IDENTIDADE.map((v, i) => v * (1 - a) + s[i] * a);
};
const sequencia = (...passos) => passos.reduce(compor, IDENTIDADE);

export const FILTROS = [
  { id: 'normal', nome: 'Normal', matriz: IDENTIDADE },
  { id: 'floresta', nome: 'Floresta', matriz: sequencia(canais(0.95, 1.06, 0.94), saturacao(1.15), contraste(1.05)) },
  { id: 'oceano', nome: 'Oceano', matriz: sequencia(canais(0.9, 1, 1.1), tom(0, 0.01, 0.04), saturacao(1.1)) },
  { id: 'entardecer', nome: 'Entardecer', matriz: sequencia(canais(1.1, 1, 0.86), tom(0.04, 0.01, 0), saturacao(1.15)) },
  { id: 'vivido', nome: 'Vívido', matriz: sequencia(saturacao(1.45), contraste(1.12)) },
  { id: 'retro', nome: 'Retrô', matriz: sequencia(sepia(0.38), contraste(0.9), tom(0.04, 0.03, 0.01)) },
  { id: 'neblina', nome: 'Neblina', matriz: sequencia(saturacao(0.82), contraste(0.82), brilho(1.04), tom(0.05, 0.05, 0.06)) },
  { id: 'noite', nome: 'Noite', matriz: sequencia(canais(0.88, 0.94, 1.1), brilho(0.9), contraste(1.12)) },
  { id: 'pb', nome: 'P&B', matriz: sequencia(saturacao(0), contraste(1.15)) },
];

export const filtroPorId = (id) => FILTROS.find((f) => f.id === id) || FILTROS[0];
export const idSvgFiltro = (id) => `filtro-story-${id}`;
export const valoresSvg = (matriz) => matriz.map((v) => +v.toFixed(4)).join(' ');

const carregarImagem = (src) =>
  new Promise((resolver, rejeitar) => {
    const img = new Image();
    img.onload = () => resolver(img);
    img.onerror = () => rejeitar(new Error('Não foi possível aplicar o filtro nesta foto.'));
    img.src = src;
  });

// Grava o filtro na foto (JPEG dentro do limite das imagens do chat).
export async function aplicarFiltro(dataUrl, filtroId) {
  const filtro = filtroPorId(filtroId);
  if (filtro.id === 'normal') return dataUrl;
  const img = await carregarImagem(dataUrl);
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return dataUrl;
  ctx.drawImage(img, 0, 0);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = pixels.data;
  const m = filtro.matriz;
  for (let p = 0; p < d.length; p += 4) {
    const r = d[p], g = d[p + 1], b = d[p + 2];
    d[p] = m[0] * r + m[1] * g + m[2] * b + m[4] * 255;
    d[p + 1] = m[5] * r + m[6] * g + m[7] * b + m[9] * 255;
    d[p + 2] = m[10] * r + m[11] * g + m[12] * b + m[14] * 255;
  }
  ctx.putImageData(pixels, 0, 0);
  const limite = FORMATOS_IMAGEM.chat.limite;
  let resultado = dataUrl;
  for (const qualidade of [0.85, 0.75, 0.65, 0.55, 0.45]) {
    resultado = canvas.toDataURL('image/jpeg', qualidade);
    if (resultado.length <= limite) return resultado;
  }
  return dataUrl; // não coube com filtro: vai a foto sem filtro
}
