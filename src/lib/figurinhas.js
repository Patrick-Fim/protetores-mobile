// Figurinhas do chat (como no WhatsApp).
// - Cada figurinha é uma imagem 512x512 com cantos arredondados e borda branca, guardada na
//   coleção "imagens" (formato 'figurinha', ver servicos.js) — não gasta nada além de uma imagem.
// - A coleção de cada pessoa fica em figurinhas/{uid} = { ids: [...] } (só o dono lê e grava).
// - Figurinha recebida pode ser salva na própria coleção pelo menu da mensagem.
import { useEffect, useState } from 'react';
import { arrayRemove, arrayUnion, doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import { auth } from './firebaseAuth';
import { enviarImagem } from './servicos';
import { FORMATOS_IMAGEM } from './imagens';

export const MAX_FIGURINHAS = 200;

// ============================ Coleção do usuário ============================

let uidAtual = null;
let parar = null;
let ids = [];
const ouvintes = new Set();

function iniciar(uid) {
  if (uid === uidAtual) return;
  parar?.();
  uidAtual = uid;
  ids = [];
  ouvintes.forEach((f) => f(ids));
  if (!uid) {
    parar = null;
    return;
  }
  parar = onSnapshot(
    doc(db, 'figurinhas', uid),
    (snap) => {
      ids = snap.exists() ? snap.data().ids || [] : [];
      ouvintes.forEach((f) => f(ids));
    },
    () => {}
  );
}

// Ids das figurinhas salvas pelo usuário logado (mais recentes primeiro; atualiza sozinha).
export function useMinhasFigurinhas(uid) {
  const [lista, setLista] = useState(ids);
  useEffect(() => {
    iniciar(uid || null);
    ouvintes.add(setLista);
    setLista(ids);
    return () => ouvintes.delete(setLista);
  }, [uid]);
  return [...lista].reverse();
}

function uidLogado() {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Faça login para usar figurinhas.');
  return uid;
}

export async function salvarFigurinha(imagemId) {
  const uid = uidLogado();
  if (ids.includes(imagemId)) return false;
  if (ids.length >= MAX_FIGURINHAS) throw new Error(`Você já tem ${MAX_FIGURINHAS} figurinhas. Remova alguma para salvar outra.`);
  await setDoc(doc(db, 'figurinhas', uid), { ids: arrayUnion(imagemId) }, { merge: true });
  return true;
}

export async function removerFigurinha(imagemId) {
  const uid = uidLogado();
  await setDoc(doc(db, 'figurinhas', uid), { ids: arrayRemove(imagemId) }, { merge: true });
}

export const figurinhaSalva = (imagemId) => ids.includes(imagemId);

// ============================ Criar a partir de uma foto ============================

function caminhoArredondado(ctx, x, y, lado, raio) {
  ctx.beginPath();
  ctx.moveTo(x + raio, y);
  ctx.arcTo(x + lado, y, x + lado, y + lado, raio);
  ctx.arcTo(x + lado, y + lado, x, y + lado, raio);
  ctx.arcTo(x, y + lado, x, y, raio);
  ctx.arcTo(x, y, x + lado, y, raio);
  ctx.closePath();
}

// Desenha a figurinha: fundo transparente, borda branca e a foto (cortada em quadrado) dentro.
function desenhar(fonte, larguraFonte, alturaFonte, lado) {
  const canvas = document.createElement('canvas');
  canvas.width = lado;
  canvas.height = lado;
  const ctx = canvas.getContext('2d');
  const margem = Math.round(lado * 0.03);
  const borda = Math.round(lado * 0.035);
  const externo = lado - margem * 2;

  // Borda branca com uma sombra leve (fica bonita no fundo claro e no escuro).
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.25)';
  ctx.shadowBlur = Math.round(lado * 0.02);
  ctx.fillStyle = '#ffffff';
  caminhoArredondado(ctx, margem, margem, externo, externo * 0.18);
  ctx.fill();
  ctx.restore();

  // Foto em "cover" dentro da borda.
  const interno = externo - borda * 2;
  ctx.save();
  caminhoArredondado(ctx, margem + borda, margem + borda, interno, interno * 0.15);
  ctx.clip();
  const escala = Math.max(interno / larguraFonte, interno / alturaFonte);
  const w = larguraFonte * escala;
  const h = alturaFonte * escala;
  ctx.drawImage(fonte, margem + borda + (interno - w) / 2, margem + borda + (interno - h) / 2, w, h);
  ctx.restore();
  return canvas;
}

// WebP (leve e com transparência) quando o navegador sabe gerar; senão PNG.
function exportar(canvas) {
  const webp = canvas.toDataURL('image/webp', 0.85);
  return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/png');
}

// Cria a figurinha a partir de um arquivo/Blob de imagem, envia e já salva na coleção.
// Devolve o id da imagem.
export async function criarFigurinha(arquivo) {
  uidLogado();
  if (!arquivo?.type?.startsWith('image/')) throw new Error('Escolha uma imagem para virar figurinha.');
  const bitmap = await createImageBitmap(arquivo).catch(() => null);
  if (!bitmap) throw new Error('Não foi possível abrir esta imagem.');
  try {
    const { limite } = FORMATOS_IMAGEM.figurinha;
    let dados = null;
    for (const lado of [512, 400, 320, 256]) {
      dados = exportar(desenhar(bitmap, bitmap.width, bitmap.height, lado));
      if (dados.length <= limite) break;
    }
    if (dados.length > limite) throw new Error('Não foi possível reduzir esta imagem. Tente outra.');
    const id = await enviarImagem(dados, 'figurinha');
    await salvarFigurinha(id);
    return id;
  } finally {
    bitmap.close?.();
  }
}

// Figurinha a partir de uma imagem já mostrada no chat (data URL).
export async function criarFigurinhaDeDataUrl(dataUrl) {
  const blob = await (await fetch(dataUrl)).blob();
  return criarFigurinha(blob);
}
