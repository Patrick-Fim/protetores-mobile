// Notificações dentro do app: notificacoes/{uid}/itens/{id}.
// Quem faz a ação (curtir, comentar, pedir amizade...) grava o aviso na caixa do outro.
// As regras só deixam gravar em nome próprio e só o dono lê, marca como lida e apaga.
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';
import { auth } from './firebaseAuth';

export const TIPOS_NOTIFICACAO = {
  curtida: 'curtiu sua publicação',
  comentario: 'comentou na sua publicação',
  pedido: 'quer ser seu amigo',
  aceito: 'aceitou seu pedido de amizade',
  voto: 'votou na sua enquete',
  story: 'viu seu story',
  pedidoMissao: 'pediu para entrar na sua missão',
  missaoAprovada: 'aprovou sua entrada na missão',
  mencao: 'mencionou você',
  resposta: 'respondeu seu comentário',
  curtidaComentario: 'curtiu seu comentário',
  reacaoStory: 'reagiu ao seu story',
};

const caixa = (uid) => collection(db, 'notificacoes', uid, 'itens');

// Envia um aviso para outra pessoa. Nunca quebra a ação principal se falhar.
// idFixo: um aviso por ação (ex.: curtir, descurtir e curtir de novo gera um aviso só).
// As regras conferem o aviso contra a ação real: o id fixo, o post/comentário/missão/story
// de onde ele veio e o texto, que tem de ser o do próprio conteúdo (por isso vai inteiro).
export async function notificar(
  paraUid,
  tipo,
  { postId = null, missaoId = null, comentarioId = null, storyId = null, texto = '', idFixo } = {}
) {
  const eu = auth.currentUser;
  if (!eu || !paraUid || paraUid === eu.uid || !TIPOS_NOTIFICACAO[tipo] || !idFixo) return;
  try {
    await setDoc(doc(caixa(paraUid), idFixo), {
      tipo,
      deUid: eu.uid,
      postId,
      ...(missaoId ? { missaoId } : {}),
      ...(comentarioId ? { comentarioId } : {}),
      ...(storyId ? { storyId } : {}),
      texto: String(texto || ''),
      lida: false,
      criadoEm: new Date().toISOString(),
    });
  } catch {
    // Já existia (aviso repetido) ou sem conexão: tudo bem.
  }
}

export function ouvirNotificacoes(uid, aoMudar, aoErrar) {
  const consulta = query(caixa(uid), orderBy('criadoEm', 'desc'), limit(60));
  return onSnapshot(
    consulta,
    (snap) => aoMudar(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    (erro) => aoErrar?.(erro)
  );
}

export async function marcarComoLidas(uid, itens) {
  const pendentes = itens.filter((n) => !n.lida);
  if (!pendentes.length) return;
  const lote = writeBatch(db);
  pendentes.forEach((n) => lote.update(doc(caixa(uid), n.id), { lida: true }));
  await lote.commit();
}

export const apagarNotificacao = (uid, id) => deleteDoc(doc(caixa(uid), id));

export async function limparNotificacoes(uid, itens) {
  const lote = writeBatch(db);
  itens.forEach((n) => lote.delete(doc(caixa(uid), n.id)));
  await lote.commit();
}

// Para onde o toque na notificação leva.
export function destinoNotificacao(n) {
  if (n.missaoId) return `/missao?id=${encodeURIComponent(n.missaoId)}`;
  if (n.postId) return `/post?id=${encodeURIComponent(n.postId)}`;
  if (n.tipo === 'pedido') return '/amigos';
  return `/protetor?uid=${encodeURIComponent(n.deUid)}`;
}
