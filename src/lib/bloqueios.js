// Bloqueio de usuários: bloqueios/{uid} = { uids: [...] }. Só o dono lê e grava a própria lista.
// Quem foi bloqueado não consegue mandar pedido de amizade, mensagem nem notificação
// (as regras do Firestore conferem) e o conteúdo dele some do feed de quem bloqueou.
import { arrayRemove, arrayUnion, doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import { auth } from './firebaseAuth';
import { idPar, removerAmizade } from './servicos';

const refBloqueios = (uid) => doc(db, 'bloqueios', uid);

export function ouvirBloqueios(uid, aoMudar) {
  return onSnapshot(
    refBloqueios(uid),
    (snap) => aoMudar(snap.exists() ? snap.data().uids || [] : []),
    () => aoMudar([])
  );
}

function meuUid() {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Faça login para continuar.');
  return uid;
}

// Bloquear também desfaz a amizade (e com ela a conversa privada).
export async function bloquear(outroUid) {
  const uid = meuUid();
  if (outroUid === uid) throw new Error('Você não pode bloquear a si mesmo.');
  await setDoc(refBloqueios(uid), { uids: arrayUnion(outroUid) }, { merge: true });
  await removerAmizade(idPar(uid, outroUid)).catch(() => {});
}

export async function desbloquear(outroUid) {
  const uid = meuUid();
  await setDoc(refBloqueios(uid), { uids: arrayRemove(outroUid) }, { merge: true });
}
