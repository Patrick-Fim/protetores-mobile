// Ações sobre mensagens do chat (estilo WhatsApp): editar, reagir, fixar, responder,
// encaminhar e favoritar. O envio e o "apagar" ficam em servicos.js.
import { deleteField, doc, updateDoc } from 'firebase/firestore';
import { db } from './firebase';
import { auth } from './firebaseAuth';
import { CHAT } from './missoes';
import { enviarMensagem } from './servicos';
import { resumoDaPublicacao } from './feed';

export const REACOES_RAPIDAS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

function usuarioAtual() {
  const usuario = auth.currentUser;
  if (!usuario) throw new Error('Faça login para continuar.');
  return usuario;
}

const refMensagem = (caminho, id) => doc(db, ...caminho, id);

// O autor edita o texto da própria mensagem (fica marcada como "editada").
export async function editarMensagem(caminho, mensagem, novoTexto) {
  const usuario = usuarioAtual();
  if (mensagem.autorUid !== usuario.uid) throw new Error('Só dá para editar as suas mensagens.');
  const texto = String(novoTexto || '').trim();
  if (!texto && !mensagem.imagem && !mensagem.midia && !mensagem.midias?.length && !mensagem.figurinha && !mensagem.gif) throw new Error('A mensagem não pode ficar vazia.');
  if (texto.length > CHAT.limiteTexto) throw new Error(`A mensagem deve ter no máximo ${CHAT.limiteTexto} caracteres.`);
  if (texto === mensagem.texto) return;
  await updateDoc(refMensagem(caminho, mensagem.id), { texto, editadaEm: new Date().toISOString() });
}

// Reage com um emoji; tocar no mesmo emoji de novo remove a reação. Uma reação por pessoa.
export async function reagirMensagem(caminho, mensagem, emoji) {
  const usuario = usuarioAtual();
  const atual = mensagem.reacoes?.[usuario.uid];
  await updateDoc(refMensagem(caminho, mensagem.id), {
    [`reacoes.${usuario.uid}`]: atual === emoji ? deleteField() : emoji,
  });
}

// Fixa (ou desafixa) a mensagem no topo da conversa, para todos.
export async function fixarMensagem(caminho, mensagem) {
  const usuario = usuarioAtual();
  const fixar = !mensagem.fixada;
  await updateDoc(refMensagem(caminho, mensagem.id), {
    fixada: fixar,
    fixadaEm: fixar ? new Date().toISOString() : null,
    fixadaPor: fixar ? usuario.uid : null,
  });
}

// Resumo da mensagem respondida, guardado junto com a resposta.
// Texto curto que representa a mensagem (prévias, respostas, modais).
export const previaMensagem = (m) =>
  m?.texto || (m?.post ? `📰 Publicação de ${m.post.autorNome}` : m?.imagem ? '📷 Foto' : m?.midias?.length > 1 ? `🎬 ${m.midias.length} vídeos/GIFs` : m?.midia ? (m.midia.tipo === 'gif' ? '🎞️ GIF' : m.midia.tipo === 'audio' ? '🎤 Áudio' : '🎬 Vídeo') : m?.figurinha ? '🏷️ Figurinha' : m?.gif ? '🎞️ GIF' : '');

export function resumoResposta(mensagem) {
  return {
    id: mensagem.id,
    autorNome: mensagem.autorNome,
    texto: String(previaMensagem(mensagem)).slice(0, 140),
    temImagem: Boolean(mensagem.imagem),
  };
}

// Encaminha a mensagem (texto, imagem e publicação compartilhada) para outra conversa.
export async function encaminharMensagem(mensagem, caminhoDestino, perfil) {
  // A publicação compartilhada vai como está agora (e fica de fora se já foi apagada).
  const post = mensagem.post ? await resumoDaPublicacao(mensagem.post.id) : null;
  const temOutroConteudo = Boolean(mensagem.texto || mensagem.imagem || mensagem.midia || mensagem.midias?.length || mensagem.figurinha || mensagem.gif);
  if (mensagem.post && !post && !temOutroConteudo) throw new Error('A publicação desta mensagem foi apagada.');
  await enviarMensagem(
    caminhoDestino,
    { texto: mensagem.texto || '', imagem: mensagem.imagem || null, midia: mensagem.midia || null, midias: mensagem.midias || null, figurinha: mensagem.figurinha || null, gif: mensagem.gif || null, post, encaminhada: true },
    perfil
  );
}

// Agrupa as reações: [{ emoji, total, minha }], do mais usado ao menos usado.
export function resumoReacoes(reacoes = {}, uid) {
  const grupos = {};
  for (const [quem, emoji] of Object.entries(reacoes || {})) {
    grupos[emoji] ??= { emoji, total: 0, minha: false };
    grupos[emoji].total += 1;
    if (quem === uid) grupos[emoji].minha = true;
  }
  return Object.values(grupos).sort((a, b) => b.total - a.total);
}

// ---------- Favoritas (ficam só no aparelho de quem favoritou, como no WhatsApp) ----------

const chaveFavoritas = (uid) => `favoritas:${uid}`;

export function lerFavoritas(uid) {
  try {
    return new Set(JSON.parse(localStorage.getItem(chaveFavoritas(uid)) || '[]'));
  } catch {
    return new Set();
  }
}

export function alternarFavoritas(uid, ids) {
  const favoritas = lerFavoritas(uid);
  const todasJa = ids.every((id) => favoritas.has(id));
  ids.forEach((id) => (todasJa ? favoritas.delete(id) : favoritas.add(id)));
  localStorage.setItem(chaveFavoritas(uid), JSON.stringify([...favoritas]));
  return favoritas;
}
