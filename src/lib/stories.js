// Stories: foto ou texto que some em 24 horas. Coleção "stories".
// Cada story guarda quando expira (expiraEm, em ms) e quem já viu (vistoPor).
import {
  addDoc,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from './firebase';
import { auth } from './firebaseAuth';
import { apagarImagem, enviarImagem, enviarMensagem, idPar } from './servicos';
import { notificar } from './notificacoes';
import { FORMATO_DATA_URL } from './imagens';

export const DURACAO_STORY = 24 * 60 * 60 * 1000;
export const LIMITE_LEGENDA = 120;
// Depois de vencer, o story some para os outros mas fica no arquivo do autor por este tempo.
export const GUARDAR_ARQUIVO = 90 * 24 * 60 * 60 * 1000;

// Fundos dos stories só de texto.
export const FUNDOS_STORY = [
  'from-emerald-500 to-teal-700',
  'from-sky-500 to-indigo-700',
  'from-orange-500 to-rose-600',
  'from-fuchsia-500 to-purple-700',
  'from-lime-500 to-green-700',
];

function usuarioAtual() {
  const usuario = auth.currentUser;
  if (!usuario) throw new Error('Faça login para continuar.');
  return usuario;
}

// Stories ainda válidos, agrupados por autor (o próprio usuário primeiro, depois quem tem novidade).
export function ouvirStories(aoMudar, aoErrar) {
  const consulta = query(collection(db, 'stories'), where('expiraEm', '>', Date.now()));
  return onSnapshot(
    consulta,
    (snap) => aoMudar(snap.docs.map((d) => ({ id: d.id, vistoPor: [], ...d.data() }))),
    (erro) => aoErrar?.(erro)
  );
}

export function agruparStories(stories, meuUid, agora = Date.now()) {
  const grupos = new Map();
  stories
    .filter((s) => s.expiraEm > agora)
    .sort((a, b) => String(a.criadoEm).localeCompare(String(b.criadoEm)))
    .forEach((s) => {
      if (!grupos.has(s.autorUid)) {
        grupos.set(s.autorUid, { uid: s.autorUid, nome: s.autorNome, anel: s.autorAnel, avatarId: s.autorAvatarId, itens: [] });
      }
      grupos.get(s.autorUid).itens.push(s);
    });
  return [...grupos.values()]
    .map((g) => ({ ...g, novo: g.itens.some((s) => !s.vistoPor.includes(meuUid)) }))
    .sort((a, b) => {
      if (a.uid === meuUid) return -1;
      if (b.uid === meuUid) return 1;
      if (a.novo !== b.novo) return a.novo ? -1 : 1;
      return String(b.itens.at(-1).criadoEm).localeCompare(String(a.itens.at(-1).criadoEm));
    });
}

export async function publicarStory({ imagem = null, texto = '', fundo = 0 }, perfil) {
  const usuario = usuarioAtual();
  const legenda = String(texto || '').trim().slice(0, LIMITE_LEGENDA);
  if (!imagem && !legenda) throw new Error('Escolha uma foto ou escreva algo.');
  if (imagem && !FORMATO_DATA_URL.test(imagem)) throw new Error('Imagem inválida.');

  const imagemId = imagem ? await enviarImagem(imagem, 'chat') : null;
  const agora = Date.now();
  await addDoc(collection(db, 'stories'), {
    autorUid: usuario.uid,
    autorNome: perfil?.nome || usuario.displayName || 'Protetor',
    autorAnel: perfil?.anel || 'terra',
    autorAvatarId: perfil?.avatarId || null,
    imagemId,
    texto: legenda,
    fundo: Number(fundo) || 0,
    vistoPor: [],
    criadoEm: new Date(agora).toISOString(),
    expiraEm: agora + DURACAO_STORY,
  });
}

export async function marcarStoryVisto(story) {
  const usuario = auth.currentUser;
  if (!usuario || story.vistoPor.includes(usuario.uid)) return;
  try {
    await updateDoc(doc(db, 'stories', story.id), { vistoPor: arrayUnion(usuario.uid) });
  } catch {
    // Sem conexão: tudo bem, conta da próxima vez.
  }
}

export const REACOES_STORY = ['❤️', '🔥', '👏', '😂', '😮', '🌱'];

// Reação rápida: fica no story (o autor vê na lista de quem viu) e avisa o autor uma vez.
export async function reagirStory(story, emoji) {
  const usuario = usuarioAtual();
  await updateDoc(doc(db, 'stories', story.id), { [`reacoes.${usuario.uid}`]: emoji });
  notificar(story.autorUid, 'reacaoStory', { storyId: story.id, texto: emoji, idFixo: `reacaoStory_${story.id}_${usuario.uid}` });
}

// Responder um story: vira mensagem na conversa privada (só entre amigos).
// extra: { figurinha } ou { gif } — resposta com figurinha/GIF (mesmo painel do chat).
export async function responderStory(story, texto, perfil, extra = {}) {
  const usuario = usuarioAtual();
  const resposta = String(texto || '').trim();
  const temExtra = Boolean(extra.figurinha || extra.gif);
  if (!resposta && !temExtra) throw new Error('Escreva uma resposta.');
  const sobre = story.texto ? ` "${story.texto.slice(0, 60)}"` : story.imagemId ? ' (foto)' : '';
  await enviarMensagem(
    ['conversas', idPar(usuario.uid, story.autorUid), 'mensagens'],
    { texto: `↪️ Respondeu ao seu story${sobre}${resposta ? `: ${resposta}` : ''}`.slice(0, 1000), ...extra },
    perfil
  );
}

export async function apagarStory(story) {
  usuarioAtual();
  await deleteDoc(doc(db, 'stories', story.id));
  if (story.imagemId) await apagarImagem(story.imagemId);
}

// Arquivo: todos os stories do próprio usuário (inclusive os vencidos), do mais novo ao mais antigo.
export async function listarMeusStories(uid) {
  const snap = await getDocs(query(collection(db, 'stories'), where('autorUid', '==', uid)));
  return snap.docs
    .map((d) => ({ id: d.id, vistoPor: [], ...d.data() }))
    .sort((a, b) => String(b.criadoEm).localeCompare(String(a.criadoEm)));
}

// Faxina: apaga do arquivo os stories vencidos há mais de 90 dias (e as imagens deles).
export async function limparStoriesVencidos(uid) {
  try {
    const snap = await getDocs(query(collection(db, 'stories'), where('autorUid', '==', uid)));
    const agora = Date.now();
    await Promise.all(
      snap.docs
        .filter((d) => d.data().expiraEm + GUARDAR_ARQUIVO <= agora)
        .map((d) => apagarStory({ id: d.id, ...d.data() }).catch(() => {}))
    );
  } catch {
    // Sem problema: tenta de novo outro dia.
  }
}
