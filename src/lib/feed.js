// Feed da comunidade: publicações com texto e/ou imagem, curtidas e comentários.
// Coleção "posts" e subcoleção "posts/{id}/comentarios" (ver firestore.rules.feed na raiz).
import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';
import { auth } from './firebaseAuth';
import { enviarImagem, apagarImagem } from './servicos';
import { FORMATO_DATA_URL } from './imagens';

export const FEED = {
  limiteTexto: 500,
  limiteComentario: 280,
};

function usuarioAtual() {
  const usuario = auth.currentUser;
  if (!usuario) throw new Error('Faça login para continuar.');
  return usuario;
}

const autorDe = (usuario, perfil) => ({
  autorUid: usuario.uid,
  autorNome: perfil?.nome || usuario.displayName || 'Protetor',
  autorAnel: perfil?.anel || 'terra',
  autorAvatarId: perfil?.avatarId || null,
});

const comDados = (snap) => ({
  id: snap.id,
  curtidas: [],
  totalCurtidas: 0,
  totalComentarios: 0,
  ...snap.data(),
});

// Acompanha as publicações mais recentes em tempo real. Devolve a função para parar.
export function ouvirFeed(quantidade, aoMudar, aoErrar) {
  const consulta = query(collection(db, 'posts'), orderBy('criadoEm', 'desc'), limit(quantidade));
  return onSnapshot(
    consulta,
    (snap) => aoMudar(snap.docs.map(comDados)),
    (erro) => aoErrar?.(erro)
  );
}

// Acompanha uma publicação (null se não existir mais).
export function ouvirPost(id, aoMudar, aoErrar) {
  return onSnapshot(
    doc(db, 'posts', id),
    (snap) => aoMudar(snap.exists() ? comDados(snap) : null),
    (erro) => aoErrar?.(erro)
  );
}

// Acompanha os comentários de uma publicação, do mais antigo para o mais novo.
export function ouvirComentarios(id, aoMudar, aoErrar) {
  const consulta = query(collection(db, 'posts', id, 'comentarios'), orderBy('criadoEm', 'asc'), limit(200));
  return onSnapshot(
    consulta,
    (snap) => aoMudar(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    (erro) => aoErrar?.(erro)
  );
}

// Publica um texto e/ou uma imagem (data URL já comprimida).
export async function publicarPost({ texto, imagem }, perfil) {
  const usuario = usuarioAtual();
  const conteudo = String(texto || '').trim();
  if (!conteudo && !imagem) throw new Error('Escreva algo ou escolha uma imagem.');
  if (conteudo.length > FEED.limiteTexto) throw new Error(`A publicação deve ter no máximo ${FEED.limiteTexto} caracteres.`);
  if (imagem && !FORMATO_DATA_URL.test(imagem)) throw new Error('Imagem inválida.');

  const imagemId = imagem ? await enviarImagem(imagem, 'chat') : null;
  await addDoc(collection(db, 'posts'), {
    ...autorDe(usuario, perfil),
    texto: conteudo,
    imagemId,
    curtidas: [],
    totalCurtidas: 0,
    totalComentarios: 0,
    criadoEm: new Date().toISOString(),
  });
}

// Curte ou descurte (só mexe nos campos de curtida).
export async function alternarCurtida(post) {
  const usuario = usuarioAtual();
  const curtiu = (post.curtidas || []).includes(usuario.uid);
  await updateDoc(doc(db, 'posts', post.id), {
    curtidas: curtiu ? arrayRemove(usuario.uid) : arrayUnion(usuario.uid),
    totalCurtidas: increment(curtiu ? -1 : 1),
  });
  return !curtiu;
}

// O autor apaga a própria publicação (e a imagem dela).
export async function apagarPost(post) {
  const usuario = usuarioAtual();
  if (post.autorUid !== usuario.uid) throw new Error('Só o autor pode apagar esta publicação.');
  await deleteDoc(doc(db, 'posts', post.id));
  if (post.imagemId) await apagarImagem(post.imagemId);
}

// Comenta e atualiza o contador da publicação na mesma gravação.
export async function comentar(postId, texto, perfil) {
  const usuario = usuarioAtual();
  const conteudo = String(texto || '').trim();
  if (!conteudo) throw new Error('Escreva um comentário.');
  if (conteudo.length > FEED.limiteComentario) {
    throw new Error(`O comentário deve ter no máximo ${FEED.limiteComentario} caracteres.`);
  }

  const lote = writeBatch(db);
  lote.set(doc(collection(db, 'posts', postId, 'comentarios')), {
    ...autorDe(usuario, perfil),
    texto: conteudo,
    criadoEm: new Date().toISOString(),
  });
  lote.update(doc(db, 'posts', postId), { totalComentarios: increment(1) });
  await lote.commit();
}

// O autor apaga o próprio comentário.
export async function apagarComentario(postId, comentario) {
  const usuario = usuarioAtual();
  if (comentario.autorUid !== usuario.uid) throw new Error('Só o autor pode apagar este comentário.');
  const lote = writeBatch(db);
  lote.delete(doc(db, 'posts', postId, 'comentarios', comentario.id));
  lote.update(doc(db, 'posts', postId), { totalComentarios: increment(-1) });
  await lote.commit();
}

// "Em alta": curtidas e comentários dos últimos dias pesam mais que publicações antigas.
export function pontuacaoPost(post, agora = Date.now()) {
  const horas = Math.max(1, (agora - new Date(post.criadoEm).getTime()) / 3600000);
  return ((post.totalCurtidas || 0) + 2 * (post.totalComentarios || 0) + 1) / Math.pow(horas + 2, 0.8);
}
