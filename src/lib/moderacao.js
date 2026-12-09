// Denúncias e moderação.
// - Qualquer protetor denuncia uma publicação, comentário ou perfil (uma vez por item).
// - Com 3 denúncias, a publicação/comentário fica oculto para todos até um moderador revisar.
// - Moderadores = quem tem um documento em admins/{uid} (criado no console do Firebase).
import { useEffect, useState } from 'react';
import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  increment,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  writeBatch,
  limit,
} from 'firebase/firestore';
import { db } from './firebase';
import { auth } from './firebaseAuth';
import { apagarImagem } from './servicos';

export const LIMITE_OCULTAR = 3;

export const MOTIVOS_DENUNCIA = [
  { id: 'spam', rotulo: 'Spam ou propaganda' },
  { id: 'ofensivo', rotulo: 'Ofensivo, ódio ou bullying' },
  { id: 'improprio', rotulo: 'Conteúdo impróprio' },
  { id: 'falso', rotulo: 'Informação falsa' },
  { id: 'outro', rotulo: 'Outro motivo' },
];

export const ocultoPorDenuncias = (item) => (item?.denunciadoPor || []).length >= LIMITE_OCULTAR;

function usuarioAtual() {
  const usuario = auth.currentUser;
  if (!usuario) throw new Error('Faça login para denunciar.');
  return usuario;
}

// alvo: { tipo: 'post' | 'comentario' | 'usuario', id, postId?, autorUid, resumo }
export async function denunciar(alvo, motivo, detalhe = '') {
  const usuario = usuarioAtual();
  if (alvo.autorUid === usuario.uid) throw new Error('Você não pode denunciar o próprio conteúdo.');
  const id = `${alvo.tipo}_${alvo.id}_${usuario.uid}`;

  try {
    await setDoc(doc(db, 'denunciasConteudo', id), {
      tipo: alvo.tipo,
      alvoId: alvo.id,
      postId: alvo.postId || null,
      alvoUid: alvo.autorUid || null,
      resumo: String(alvo.resumo || '').slice(0, 200),
      motivo,
      detalhe: String(detalhe || '').trim().slice(0, 300),
      deUid: usuario.uid,
      criadoEm: new Date().toISOString(),
    });
  } catch (erro) {
    if (erro?.code === 'permission-denied') throw new Error('Você já denunciou isto. Obrigado, a moderação vai analisar.');
    throw erro;
  }

  // Marca no próprio conteúdo (para ocultar com várias denúncias).
  const ref =
    alvo.tipo === 'post'
      ? doc(db, 'posts', alvo.id)
      : alvo.tipo === 'comentario'
        ? doc(db, 'posts', alvo.postId, 'comentarios', alvo.id)
        : null;
  if (ref) await updateDoc(ref, { denunciadoPor: arrayUnion(usuario.uid) }).catch(() => {});
}

// ---------- Moderadores ----------
const cacheAdmin = new Map();

export function verificarAdmin(uid) {
  if (!uid) return Promise.resolve(false);
  if (!cacheAdmin.has(uid)) {
    cacheAdmin.set(
      uid,
      getDoc(doc(db, 'admins', uid))
        .then((snap) => snap.exists())
        .catch(() => false)
    );
  }
  return cacheAdmin.get(uid);
}

export function useEhAdmin(uid) {
  const [admin, setAdmin] = useState(false);
  useEffect(() => {
    let ativo = true;
    verificarAdmin(uid).then((r) => ativo && setAdmin(r));
    return () => {
      ativo = false;
    };
  }, [uid]);
  return admin;
}

export function ouvirDenuncias(aoMudar, aoErrar) {
  const consulta = query(collection(db, 'denunciasConteudo'), orderBy('criadoEm', 'desc'), limit(200));
  return onSnapshot(
    consulta,
    (snap) => aoMudar(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    (erro) => aoErrar?.(erro)
  );
}

// Junta as denúncias do mesmo item (vários protetores denunciando a mesma coisa).
export function agruparDenuncias(denuncias) {
  const grupos = new Map();
  denuncias.forEach((d) => {
    const chave = `${d.tipo}_${d.alvoId}`;
    if (!grupos.has(chave)) grupos.set(chave, { chave, tipo: d.tipo, alvoId: d.alvoId, postId: d.postId, alvoUid: d.alvoUid, resumo: d.resumo, itens: [] });
    grupos.get(chave).itens.push(d);
  });
  return [...grupos.values()].sort((a, b) => b.itens.length - a.itens.length);
}

async function arquivar(grupo) {
  const lote = writeBatch(db);
  grupo.itens.forEach((d) => lote.delete(doc(db, 'denunciasConteudo', d.id)));
  await lote.commit();
}

// Moderador: o conteúdo está ok. Some das denúncias e volta a aparecer.
export async function manterConteudo(grupo) {
  if (grupo.tipo === 'post') await updateDoc(doc(db, 'posts', grupo.alvoId), { denunciadoPor: [] }).catch(() => {});
  if (grupo.tipo === 'comentario') {
    await updateDoc(doc(db, 'posts', grupo.postId, 'comentarios', grupo.alvoId), { denunciadoPor: [] }).catch(() => {});
  }
  await arquivar(grupo);
}

// Moderador: remove o conteúdo denunciado.
export async function removerConteudo(grupo) {
  if (grupo.tipo === 'post') {
    const snap = await getDoc(doc(db, 'posts', grupo.alvoId));
    if (snap.exists()) {
      await deleteDoc(snap.ref);
      const { imagemId, imagens } = snap.data();
      for (const id of imagens?.length ? imagens : imagemId ? [imagemId] : []) await apagarImagem(id);
    }
  }
  if (grupo.tipo === 'comentario') {
    const lote = writeBatch(db);
    lote.delete(doc(db, 'posts', grupo.postId, 'comentarios', grupo.alvoId));
    lote.update(doc(db, 'posts', grupo.postId), { totalComentarios: increment(-1), comentarioAlterado: grupo.alvoId });
    await lote.commit().catch(() => {});
  }
  await arquivar(grupo);
}

export const dispensarDenuncias = arquivar;
