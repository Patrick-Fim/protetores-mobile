// Publicações salvas: salvos/{uid} = { ids: [...] } (só o dono lê e grava).
// Uma única escuta compartilhada por todos os cartões do feed.
import { useEffect, useState } from 'react';
import { arrayRemove, arrayUnion, doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import { auth } from './firebaseAuth';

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
    doc(db, 'salvos', uid),
    (snap) => {
      ids = snap.exists() ? snap.data().ids || [] : [];
      ouvintes.forEach((f) => f(ids));
    },
    () => {}
  );
}

// Lista de ids salvos do usuário logado (atualiza sozinha).
export function useSalvos(uid) {
  const [lista, setLista] = useState(ids);
  useEffect(() => {
    iniciar(uid || null);
    ouvintes.add(setLista);
    setLista(ids);
    return () => ouvintes.delete(setLista);
  }, [uid]);
  return lista;
}

export async function alternarSalvo(postId, salvar) {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Faça login para salvar publicações.');
  await setDoc(doc(db, 'salvos', uid), { ids: salvar ? arrayUnion(postId) : arrayRemove(postId) }, { merge: true });
}
