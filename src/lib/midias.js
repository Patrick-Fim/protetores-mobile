// Vídeos e GIFs do Feed e do chat.
//
// O app usa o plano gratuito do Firebase, que não tem o Storage. Por isso o arquivo é guardado
// no Firestore em PEDAÇOS (cada documento aceita no máximo 1 MB):
//   midias/{id}                 → { tipo, mime, tamanho, partes, largura, altura, duracao, capa, donoUid, completo }
//   midias/{id}/partes/{000..}  → { dados: base64 de até 720 KB do arquivo, donoUid }
// "capa" é uma miniatura JPEG pequena: aparece na hora, antes de baixar o vídeo.
//
// Para caber na cota gratuita (1 GB guardado e 10 GB de download por mês):
// - o arquivo final tem no máximo 15 MB e o vídeo no máximo 60 s;
// - vídeo maior que isso é comprimido no próprio aparelho (480p) antes de enviar;
// - o vídeo só é baixado quando a pessoa toca para assistir;
// - o que já foi baixado fica guardado no aparelho (Cache Storage) e não é baixado de novo.
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc } from 'firebase/firestore';
import { db } from './firebase';
import { auth } from './firebaseAuth';

export const MIDIA = {
  limiteBytes: 15 * 1024 * 1024,
  duracaoMaxima: 60, // segundos
  tamanhoMaxEntrada: 200 * 1024 * 1024, // vídeo escolhido (antes de comprimir)
  ladoMaximoVideo: 854, // 480p
  pedaco: 720000, // bytes por documento (múltiplo de 3: o base64 fica sem "=" no meio)
};

const CACHE = 'midias-v1';
const urlCache = (id) => `/__midias/${id}`;

const mb = (bytes) => `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;

function usuarioAtual() {
  const usuario = auth.currentUser;
  if (!usuario) throw new Error('Faça login para continuar.');
  return usuario;
}

// ============================ Preparar (no aparelho) ============================

// Abre o vídeo escondido na página e espera o primeiro quadro.
// No iPhone (Safari) um vídeo fora da página, ou que ninguém mandou tocar, NUNCA carrega
// (o preload é ignorado): por isso ele entra na página e toca mudo por um instante.
function abrirVideo(arquivo) {
  return new Promise((resolver, rejeitar) => {
    const url = URL.createObjectURL(arquivo);
    const video = document.createElement('video');
    video.preload = 'auto';
    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    video.setAttribute('muted', '');
    video.style.cssText = 'position:fixed;left:-9999px;top:0;width:2px;height:2px;opacity:0;pointer-events:none;';
    document.body.appendChild(video);

    let terminou = false;
    const limpar = () => {
      video.remove();
      URL.revokeObjectURL(url);
    };
    const falhar = (mensagem) => {
      if (terminou) return;
      terminou = true;
      clearTimeout(limite);
      limpar();
      rejeitar(new Error(mensagem));
    };
    const pronto = () => {
      if (terminou || video.readyState < 2) return;
      terminou = true;
      clearTimeout(limite);
      video.pause();
      resolver({ video, url });
    };
    const limite = setTimeout(() => falhar('Este vídeo demorou demais para abrir. Tente um vídeo mais curto.'), 20000);

    video.addEventListener('loadeddata', pronto);
    video.addEventListener('canplay', pronto);
    video.addEventListener('error', () => falhar('Não foi possível abrir este vídeo. Tente um vídeo em MP4.'));
    video.src = url;
    video.load();
    // Tocar (mudo) força o carregamento no iPhone; o pause vem logo em seguida.
    video.play().then(pronto, () => {});
  });
}

// Fecha o vídeo aberto com abrirVideo.
function fecharVideo({ video, url }) {
  video.pause();
  video.removeAttribute('src');
  video.load();
  video.remove();
  URL.revokeObjectURL(url);
}

// Miniatura JPEG pequena (até ~40 KB) de uma imagem ou quadro de vídeo.
function miniatura(fonte, largura, altura) {
  const escala = Math.min(1, 360 / Math.max(largura, altura));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(largura * escala));
  canvas.height = Math.max(1, Math.round(altura * escala));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(fonte, 0, 0, canvas.width, canvas.height);
  let qualidade = 0.7;
  let dados = canvas.toDataURL('image/jpeg', qualidade);
  while (dados.length > 60000 && qualidade > 0.3) {
    qualidade -= 0.15;
    dados = canvas.toDataURL('image/jpeg', qualidade);
  }
  return dados;
}

async function capaDoVideo(video) {
  // Um pouco depois do início: o primeiro quadro costuma ser preto.
  const alvo = Math.min(0.5, (video.duration || 1) / 4);
  await new Promise((resolver) => {
    const pronto = () => resolver();
    video.addEventListener('seeked', pronto, { once: true });
    setTimeout(pronto, 1500);
    video.currentTime = alvo;
  });
  return miniatura(video, video.videoWidth, video.videoHeight);
}

// O iPhone só deixa processar áudio se o AudioContext for ligado durante um toque.
// desbloquearAudio() é chamado no toque do botão de anexar; a compressão usa o mesmo contexto depois.
let contextoAudio = null;
export function desbloquearAudio() {
  try {
    const Contexto = window.AudioContext || window.webkitAudioContext;
    if (!Contexto) return;
    contextoAudio ??= new Contexto();
    if (contextoAudio.state !== 'running') contextoAudio.resume().catch(() => {});
  } catch {
    contextoAudio = null;
  }
}

// Formato de gravação que funciona aqui (MP4 primeiro: toca em iPhone e Android).
function formatoGravacao() {
  const opcoes = ['video/mp4;codecs=avc1,mp4a', 'video/mp4', 'video/webm;codecs=vp8,opus', 'video/webm'];
  return opcoes.find((t) => window.MediaRecorder?.isTypeSupported?.(t)) || null;
}

// Regrava o vídeo em 480p (e corta em 60 s), tocando-o num canvas. Leva o tempo do vídeo.
// fator < 1: segunda tentativa, menor e com menos qualidade (alguns aparelhos ignoram a taxa pedida).
async function comprimirVideo(arquivo, video, aoProgresso, fator = 1) {
  const mime = formatoGravacao();
  const canvas = document.createElement('canvas');
  if (!mime || typeof canvas.captureStream !== 'function') {
    throw new Error(`Este vídeo tem ${mb(arquivo.size)} e o limite é ${mb(MIDIA.limiteBytes)}. Este navegador não consegue reduzi-lo: envie um vídeo mais curto.`);
  }

  const duracao = Math.min(video.duration, MIDIA.duracaoMaxima);
  const escala = Math.min(1, (MIDIA.ladoMaximoVideo * fator) / Math.max(video.videoWidth, video.videoHeight));
  // Dimensões pares (exigência dos codificadores de vídeo).
  canvas.width = Math.max(2, Math.round((video.videoWidth * escala) / 2) * 2);
  canvas.height = Math.max(2, Math.round((video.videoHeight * escala) / 2) * 2);
  const ctx = canvas.getContext('2d');

  const stream = canvas.captureStream(30);

  // Som: decodifica a trilha de áudio do arquivo e toca junto com a gravação (sem sair no alto-falante).
  let audio = null;
  try {
    const contexto = contextoAudio;
    if (contexto && contexto.state !== 'running') await contexto.resume().catch(() => {});
    if (contexto?.state === 'running' && arquivo.size <= 120 * 1024 * 1024) {
      const buffer = await contexto.decodeAudioData(await arquivo.arrayBuffer());
      const destino = contexto.createMediaStreamDestination();
      const fonte = contexto.createBufferSource();
      fonte.buffer = buffer;
      fonte.connect(destino);
      destino.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
      audio = { fonte, destino };
    }
  } catch {
    audio = null; // vídeo sem som ou formato de áudio não suportado: segue só com a imagem
  }

  // Taxa que garante caber no limite (com folga), até 1,2 Mbps.
  const bitsDisponiveis = MIDIA.limiteBytes * 8 * 0.85 * fator;
  const audioBps = audio ? 64000 : 0;
  const videoBps = Math.max(150000, Math.min(1200000, Math.floor(bitsDisponiveis / duracao) - audioBps));

  const gravador = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: videoBps, ...(audio ? { audioBitsPerSecond: audioBps } : {}) });
  const pedacos = [];
  gravador.ondataavailable = (e) => e.data?.size && pedacos.push(e.data);
  const terminou = new Promise((resolver) => (gravador.onstop = resolver));

  video.currentTime = 0;
  await new Promise((r) => {
    video.addEventListener('seeked', r, { once: true });
    setTimeout(r, 1000);
  });

  let ativo = true;
  const desenhar = () => {
    if (!ativo) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    aoProgresso?.(Math.min(1, video.currentTime / duracao));
    if (video.currentTime >= duracao || video.ended) return parar();
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(desenhar);
    else requestAnimationFrame(desenhar);
  };
  const parar = () => {
    if (!ativo) return;
    ativo = false;
    video.pause();
    audio?.fonte.stop();
    if (gravador.state !== 'inactive') gravador.stop();
  };
  video.onended = parar;

  gravador.start(1000);
  audio?.fonte.start(0, 0, duracao);
  try {
    await video.play();
  } catch {
    parar();
    throw new Error('Não foi possível processar o vídeo neste aparelho. Tente um vídeo mais curto.');
  }
  desenhar();
  await terminou;
  stream.getTracks().forEach((t) => t.stop());
  audio?.fonte.disconnect();

  const tipoFinal = mime.split(';')[0];
  const blob = new Blob(pedacos, { type: tipoFinal });
  if (!blob.size) throw new Error('Não foi possível processar o vídeo neste aparelho.');
  if (blob.size > MIDIA.limiteBytes) {
    const erro = new Error(`Mesmo reduzido, o vídeo ficou com ${mb(blob.size)}. Envie um trecho mais curto.`);
    erro.grandeDemais = true;
    throw erro;
  }
  return { blob, duracao, largura: canvas.width, altura: canvas.height };
}

// Recebe o arquivo escolhido e devolve o que será enviado:
// { blob, tipo: 'video' | 'gif', mime, largura, altura, duracao, capa, previa (URL para mostrar já) }.
// aoProgresso(0..1, rotulo) acompanha a compressão do vídeo.
export async function prepararMidia(arquivo, aoProgresso) {
  if (!arquivo) return null;

  if (arquivo.type === 'image/gif') {
    if (arquivo.size > MIDIA.limiteBytes) throw new Error(`O GIF tem ${mb(arquivo.size)}; o limite é ${mb(MIDIA.limiteBytes)}.`);
    const bitmap = await createImageBitmap(arquivo).catch(() => null);
    if (!bitmap) throw new Error('Não foi possível abrir este GIF.');
    const capa = miniatura(bitmap, bitmap.width, bitmap.height);
    const { width: largura, height: altura } = bitmap;
    bitmap.close?.();
    return { blob: arquivo, tipo: 'gif', mime: 'image/gif', largura, altura, duracao: null, capa, previa: URL.createObjectURL(arquivo) };
  }

  if (!arquivo.type?.startsWith('video/')) throw new Error('Envie um vídeo ou um GIF.');
  if (arquivo.size > MIDIA.tamanhoMaxEntrada) throw new Error(`O vídeo tem ${mb(arquivo.size)}. Escolha um vídeo menor que ${mb(MIDIA.tamanhoMaxEntrada)}.`);

  const { video, url } = await abrirVideo(arquivo);
  try {
    if (!video.videoWidth || !Number.isFinite(video.duration)) throw new Error('Não foi possível ler este vídeo. Tente um vídeo em MP4.');
    const capa = await capaDoVideo(video);

    // Já cabe: envia o arquivo original (melhor qualidade, sem esperar).
    if (arquivo.size <= MIDIA.limiteBytes && video.duration <= MIDIA.duracaoMaxima + 0.5) {
      return {
        blob: arquivo,
        tipo: 'video',
        mime: arquivo.type || 'video/mp4',
        largura: video.videoWidth,
        altura: video.videoHeight,
        duracao: video.duration,
        capa,
        previa: URL.createObjectURL(arquivo),
      };
    }

    aoProgresso?.(0, video.duration > MIDIA.duracaoMaxima ? 'Cortando em 60 s e reduzindo o vídeo...' : 'Reduzindo o vídeo...');
    let r;
    try {
      r = await comprimirVideo(arquivo, video, (p) => aoProgresso?.(p));
    } catch (erro) {
      if (!erro.grandeDemais) throw erro;
      aoProgresso?.(0, 'Reduzindo mais um pouco...');
      r = await comprimirVideo(arquivo, video, (p) => aoProgresso?.(p), 0.6);
    }
    return { blob: r.blob, tipo: 'video', mime: r.blob.type, largura: r.largura, altura: r.altura, duracao: r.duracao, capa, previa: URL.createObjectURL(r.blob) };
  } finally {
    fecharVideo({ video, url });
  }
}

export const descartarPrevia = (preparada) => preparada?.previa && URL.revokeObjectURL(preparada.previa);

// ============================ Enviar ============================

function paraBase64(blob) {
  return new Promise((resolver, rejeitar) => {
    const leitor = new FileReader();
    leitor.onload = () => resolver(String(leitor.result).split(',')[1] || '');
    leitor.onerror = () => rejeitar(new Error('Não foi possível ler o arquivo.'));
    leitor.readAsDataURL(blob);
  });
}

const nomeParte = (i) => String(i).padStart(3, '0');

// Envia a mídia preparada e devolve a referência que vai na publicação/mensagem:
// { id, tipo, largura, altura, duracao }.
export async function enviarMidia(preparada, aoProgresso) {
  const usuario = usuarioAtual();
  const { blob, tipo, mime, largura, altura, duracao, capa } = preparada;
  if (!blob?.size || blob.size > MIDIA.limiteBytes) throw new Error('Arquivo inválido ou grande demais.');

  const partes = Math.ceil(blob.size / MIDIA.pedaco);
  const ref = doc(collection(db, 'midias'));
  await setDoc(ref, {
    tipo,
    mime,
    tamanho: blob.size,
    partes,
    largura: largura || null,
    altura: altura || null,
    duracao: duracao ? Math.round(duracao * 10) / 10 : null,
    capa: capa || null,
    donoUid: usuario.uid,
    completo: false,
    criadoEm: new Date().toISOString(),
  });

  try {
    for (let i = 0; i < partes; i += 1) {
      const dados = await paraBase64(blob.slice(i * MIDIA.pedaco, (i + 1) * MIDIA.pedaco));
      await setDoc(doc(db, 'midias', ref.id, 'partes', nomeParte(i)), { dados, donoUid: usuario.uid });
      aoProgresso?.((i + 1) / partes);
    }
    await updateDoc(ref, { completo: true });
  } catch (erro) {
    apagarMidia(ref.id, partes);
    console.error('Falha ao enviar mídia', erro);
    // O código (ex.: permission-denied) ajuda a descobrir o motivo quando alguém relata o erro.
    const codigo = erro?.code ? ` (${erro.code})` : '';
    throw new Error(`Não foi possível enviar o arquivo. Verifique a internet e tente de novo.${codigo}`);
  }

  // Quem enviou já tem o arquivo: guarda no aparelho para não baixar de novo.
  guardarNoAparelho(ref.id, blob);
  cacheInfo.set(ref.id, Promise.resolve({ id: ref.id, tipo, mime, partes, largura, altura, duracao, capa, completo: true }));
  return { id: ref.id, tipo, largura: largura || null, altura: altura || null, duracao: duracao ? Math.round(duracao) : null };
}

export async function apagarMidia(id, partes) {
  if (!id) return;
  cacheInfo.delete(id);
  cacheUrls.delete(id);
  try {
    const total = partes ?? (await getDoc(doc(db, 'midias', id))).data()?.partes ?? 0;
    await Promise.all(Array.from({ length: total }, (_, i) => deleteDoc(doc(db, 'midias', id, 'partes', nomeParte(i))).catch(() => {})));
    await deleteDoc(doc(db, 'midias', id));
    if ('caches' in window) (await caches.open(CACHE)).delete(urlCache(id));
  } catch {
    // Se falhar, o arquivo só fica sem uso.
  }
}

// ============================ Carregar ============================

const cacheInfo = new Map(); // id → Promise<info>
const cacheUrls = new Map(); // id → Promise<objectURL>

// Dados da mídia (tipo, capa, tamanho) — leve, sem o arquivo.
export function carregarInfoMidia(id) {
  if (!id) return Promise.resolve(null);
  if (!cacheInfo.has(id)) {
    cacheInfo.set(
      id,
      getDoc(doc(db, 'midias', id))
        .then((s) => (s.exists() ? { id, ...s.data() } : null))
        .catch(() => {
          cacheInfo.delete(id);
          return null;
        })
    );
  }
  return cacheInfo.get(id);
}

async function guardarNoAparelho(id, blob) {
  try {
    if (!('caches' in window)) return;
    const cache = await caches.open(CACHE);
    await cache.put(urlCache(id), new Response(blob, { headers: { 'Content-Type': blob.type } }));
  } catch {
    // Sem espaço ou sem suporte: só não fica guardado.
  }
}

async function lerDoAparelho(id) {
  try {
    if (!('caches' in window)) return null;
    const resposta = await (await caches.open(CACHE)).match(urlCache(id));
    return resposta ? await resposta.blob() : null;
  } catch {
    return null;
  }
}

function base64ParaBytes(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

// Baixa o arquivo (ou pega o guardado no aparelho) e devolve uma URL para <video>/<img>.
export function carregarMidia(id) {
  if (!id) return Promise.resolve(null);
  if (!cacheUrls.has(id)) {
    const promessa = (async () => {
      const info = await carregarInfoMidia(id);
      if (!info?.completo) throw new Error('Arquivo indisponível.');
      let blob = await lerDoAparelho(id);
      if (!blob) {
        const snap = await getDocs(collection(db, 'midias', id, 'partes'));
        const partes = snap.docs.sort((a, b) => a.id.localeCompare(b.id)).map((d) => base64ParaBytes(d.data().dados || ''));
        if (partes.length !== info.partes) throw new Error('Arquivo incompleto.');
        blob = new Blob(partes, { type: info.mime });
        guardarNoAparelho(id, blob);
      }
      return URL.createObjectURL(blob);
    })();
    promessa.catch(() => cacheUrls.delete(id));
    cacheUrls.set(id, promessa);
  }
  return cacheUrls.get(id);
}

export const duracaoTexto = (s) => {
  const total = Math.max(0, Math.round(s || 0));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};
