// Feed da comunidade: publicações com texto e/ou imagem, curtidas e comentários.
// Coleção "posts" e subcoleção "posts/{id}/comentarios" (ver firestore.rules.feed na raiz).
import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';
import { auth } from './firebaseAuth';
import { enviarImagem, apagarImagem, enviarMensagem, publicarComXp, apagarPostComXp } from './servicos';
import { apagarMidia, midiasDe } from './midias';
import { gifValido } from './gifs';
import { FORMATO_DATA_URL } from './imagens';
import { notificar } from './notificacoes';
import { ehVerificado } from './ligas';
import { REGEX_MENCAO } from './mencoes';
import { musicaParaPost, musicaValida } from './deezer';

// Só ficam as menções cujo @ ainda está no texto; avisa quem foi mencionado.
const mencoesValidas = (texto, mencoes) => {
  const handles = new Set([...String(texto || '').matchAll(REGEX_MENCAO)].map((m) => m[1].toLowerCase()));
  return (mencoes || []).filter((m) => handles.has(String(m.handle).toLowerCase())).slice(0, 10);
};
// Menção num post: um aviso por post; num comentário: um por comentário.
const avisarMencionados = (mencoes, postId, texto, comentarioId = null) =>
  mencoes.forEach((m) =>
    notificar(m.uid, 'mencao', { postId, comentarioId, texto, idFixo: `mencao_${comentarioId || postId}` })
  );

export const FEED = {
  limiteTexto: 500,
  limiteComentario: 280,
  maxFotos: 10, // fotos por publicação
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
  autorMoldura: perfil?.molduraEquipada || null,
  autorCorNome: perfil?.corNomeEquipada || null,
  autorVerificado: ehVerificado(perfil),
});

const comDados = (snap) => ({
  id: snap.id,
  curtidas: [],
  totalCurtidas: 0,
  totalComentarios: 0,
  visualizadoPor: [],
  ...snap.data(),
});

// ---------- Hashtags ----------
// "#Reciclagem" e "#reciclágem" viram a mesma tag: "reciclagem".
export const normalizarTag = (tag) =>
  String(tag || '')
    .replace(/^#/, '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

export const REGEX_HASHTAG = /#([\p{L}\p{N}_]{2,30})/gu;

export function extrairHashtags(texto) {
  const tags = [...String(texto || '').matchAll(REGEX_HASHTAG)].map((m) => normalizarTag(m[1]));
  return [...new Set(tags)].slice(0, 10);
}

// Tags mais usadas nas publicações carregadas (as mais recentes pesam igual).
export function assuntosEmAlta(posts, quantos = 8) {
  const contagem = new Map();
  (posts || []).forEach((p) => (p.hashtags || []).forEach((t) => contagem.set(t, (contagem.get(t) || 0) + 1)));
  return [...contagem.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, quantos)
    .map(([tag, total]) => ({ tag, total }));
}

// Publicações com uma tag (ordena no aparelho: sem índice composto).
export function ouvirPostsPorTag(tag, aoMudar, aoErrar) {
  const consulta = query(collection(db, 'posts'), where('hashtags', 'array-contains', normalizarTag(tag)), limit(60));
  return onSnapshot(
    consulta,
    (snap) => aoMudar(snap.docs.map(comDados).sort((a, b) => String(b.criadoEm).localeCompare(String(a.criadoEm)))),
    (erro) => aoErrar?.(erro)
  );
}

// Busca simples (sem servidor de busca): procura no texto, no nome do autor e nas tags.
export function filtrarPosts(posts, termo) {
  const busca = normalizarTag(termo).trim();
  if (!busca) return posts;
  return (posts || []).filter((p) =>
    [p.texto, p.autorNome, ...(p.hashtags || [])].some((campo) => normalizarTag(campo).includes(busca))
  );
}

// Acompanha as publicações mais recentes em tempo real. Devolve a função para parar.
export function ouvirFeed(quantidade, aoMudar, aoErrar) {
  const consulta = query(collection(db, 'posts'), orderBy('criadoEm', 'desc'), limit(quantidade));
  return onSnapshot(
    consulta,
    (snap) => aoMudar(snap.docs.map(comDados)),
    (erro) => aoErrar?.(erro)
  );
}

// Publicações de um protetor (perfil), da mais nova para a mais antiga.
// Ordena no aparelho para não precisar de índice composto no Firestore.
export function ouvirPostsDoAutor(uid, aoMudar, aoErrar) {
  const consulta = query(collection(db, 'posts'), where('autorUid', '==', uid), limit(60));
  return onSnapshot(
    consulta,
    (snap) => aoMudar(snap.docs.map(comDados).sort((a, b) => String(b.criadoEm).localeCompare(String(a.criadoEm)))),
    (erro) => aoErrar?.(erro)
  );
}

// Publicações que o protetor curtiu (as mais recentes primeiro).
export async function listarCurtidas(uid) {
  const snap = await getDocs(query(collection(db, 'posts'), where('curtidas', 'array-contains', uid), limit(60)));
  return snap.docs.map(comDados).sort((a, b) => String(b.criadoEm).localeCompare(String(a.criadoEm)));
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

// Publica um texto e/ou uma imagem (data URL já comprimida) ou vídeo/GIF (já enviado, ver midias.js) e ganha XP.
// Devolve o perfil atualizado (ou null se o XP não puder ser somado agora).
export async function publicarPost({ texto, imagem, imagens = [], musica = null, midias = [], figurinha = null, gif = null, enquete = null, mencoes = [] }, perfil) {
  const usuario = usuarioAtual();
  const conteudo = String(texto || '').trim();
  if (gif && !gifValido(gif)) throw new Error('GIF inválido.');
  const fotos = [...(imagem ? [imagem] : []), ...imagens];
  if (!conteudo && !fotos.length && !midias.length && !figurinha && !gif && !musica) throw new Error('Escreva algo ou escolha uma imagem, vídeo, GIF ou música.');
  if (musica && !musicaValida(musica)) throw new Error('Música inválida.');
  if (conteudo.length > FEED.limiteTexto) throw new Error(`A publicação deve ter no máximo ${FEED.limiteTexto} caracteres.`);
  if (fotos.some((f) => !FORMATO_DATA_URL.test(f))) throw new Error('Imagem inválida.');
  if (fotos.length > FEED.maxFotos) throw new Error(`Dá para publicar até ${FEED.maxFotos} fotos.`);
  const opcoes = enquete ? enquete.map((o) => String(o || '').trim().slice(0, 60)).filter(Boolean) : null;
  if (enquete) {
    if (!conteudo) throw new Error('Escreva a pergunta da enquete no texto.');
    if (opcoes.length < 2) throw new Error('A enquete precisa de pelo menos 2 opções.');
    if (new Set(opcoes.map((o) => o.toLowerCase())).size !== opcoes.length) throw new Error('As opções da enquete não podem se repetir.');
  }

  // Uma foto de cada vez (cada uma é um documento de até ~900 KB). Se algo falhar, apaga as já enviadas.
  const idsFotos = [];
  try {
    for (const foto of fotos) idsFotos.push(await enviarImagem(foto, 'chat'));
  } catch (erro) {
    idsFotos.forEach((id) => apagarImagem(id).catch(() => {}));
    throw erro;
  }
  const imagemId = idsFotos[0] || null;
  const marcados = mencoesValidas(conteudo, mencoes);
  // O id vem antes para o post e o XP serem gravados juntos (ver publicarComXp).
  const novo = doc(collection(db, 'posts'));
  const dadosPost = {
    ...autorDe(usuario, perfil),
    texto: conteudo,
    hashtags: extrairHashtags(conteudo),
    mencoes: marcados,
    ...(opcoes ? { enquete: { opcoes: opcoes.slice(0, 4), votos: {} } } : {}),
    // imagens: todas as fotos (até 10). imagemId = a primeira, para versões antigas do app.
    imagemId,
    ...(idsFotos.length > 1 ? { imagens: idsFotos } : {}),
    // midias: lista (até 4). midia = a primeira, para versões antigas do app que só leem uma.
    midias: midias.slice(0, 4),
    midia: midias[0] || null,
    figurinha: figurinha ? { imagemId: figurinha.imagemId } : null,
    gif: gif ? { id: gif.id || null, url: gif.url, largura: gif.largura || null, altura: gif.altura || null } : null,
    // Música do Deezer (o trecho de 30 s é buscado na hora de tocar, ver deezer.js).
    ...(musica ? { musica: musicaParaPost(musica) } : {}),
    curtidas: [],
    totalCurtidas: 0,
    totalComentarios: 0,
    visualizadoPor: [],
    criadoEm: new Date().toISOString(),
  };
  let perfilAtualizado;
  try {
    perfilAtualizado = await publicarComXp(novo, dadosPost);
  } catch (erro) {
    idsFotos.forEach((id) => apagarImagem(id).catch(() => {}));
    throw erro;
  }
  avisarMencionados(marcados, novo.id, conteudo);
  return perfilAtualizado;
}

// O autor corrige o texto da publicação (as #tags acompanham).
export async function editarPost(post, texto) {
  const usuario = usuarioAtual();
  if (post.autorUid !== usuario.uid) throw new Error('Só o autor pode editar esta publicação.');
  const conteudo = String(texto || '').trim();
  if (!conteudo && !post.imagemId && !post.midia && !post.midias?.length && !post.figurinha && !post.gif && !post.musica) throw new Error('A publicação não pode ficar vazia.');
  if (post.enquete && !conteudo) throw new Error('A enquete precisa de uma pergunta.');
  if (conteudo.length > FEED.limiteTexto) throw new Error(`A publicação deve ter no máximo ${FEED.limiteTexto} caracteres.`);
  await updateDoc(doc(db, 'posts', post.id), {
    texto: conteudo,
    hashtags: extrairHashtags(conteudo),
    mencoes: mencoesValidas(conteudo, post.mencoes),
    editadoEm: new Date().toISOString(),
  });
}

// Busca várias publicações pelo id (as que foram apagadas ficam de fora).
export async function listarPostsPorIds(ids) {
  const snaps = await Promise.all(ids.slice(-100).map((id) => getDoc(doc(db, 'posts', id)).catch(() => null)));
  return snaps.filter((s) => s?.exists()).map(comDados).sort((a, b) => String(b.criadoEm).localeCompare(String(a.criadoEm)));
}

// Curte ou descurte (só mexe nos campos de curtida).
export async function alternarCurtida(post) {
  const usuario = usuarioAtual();
  const curtiu = (post.curtidas || []).includes(usuario.uid);
  await updateDoc(doc(db, 'posts', post.id), {
    curtidas: curtiu ? arrayRemove(usuario.uid) : arrayUnion(usuario.uid),
    totalCurtidas: increment(curtiu ? -1 : 1),
  });
  if (!curtiu) notificar(post.autorUid, 'curtida', { postId: post.id, idFixo: `curtida_${post.id}_${usuario.uid}` });
  return !curtiu;
}

// Vota numa opção da enquete (indice) ou tira o voto (null). Cada protetor tem um voto.
export async function votarEnquete(post, indice) {
  const usuario = usuarioAtual();
  await updateDoc(doc(db, 'posts', post.id), {
    [`enquete.votos.${usuario.uid}`]: indice === null ? deleteField() : indice,
  });
  if (indice !== null) notificar(post.autorUid, 'voto', { postId: post.id, idFixo: `voto_${post.id}_${usuario.uid}` });
}

// O autor apaga a própria publicação (e a imagem dela).
export async function apagarPost(post) {
  const usuario = usuarioAtual();
  if (post.autorUid !== usuario.uid) throw new Error('Só o autor pode apagar esta publicação.');
  // Apagar devolve o XP ganho ao publicar, na mesma gravação (evita publicar e apagar só pelo XP).
  const perfilAtualizado = await apagarPostComXp(doc(db, 'posts', post.id));
  for (const id of imagensDe(post)) await apagarImagem(id);
  for (const m of midiasDe(post)) await apagarMidia(m.id);
  return perfilAtualizado;
}

// Fotos da publicação: a lista (posts novos) ou só imagemId (posts de antes das várias fotos).
export const imagensDe = (post) => (post?.imagens?.length ? post.imagens : post?.imagemId ? [post.imagemId] : []);

// Resumo da publicação que vai dentro de uma mensagem do chat (cartão clicável).
export const resumoPost = (post) => ({
  id: post.id,
  autorUid: post.autorUid,
  autorNome: post.autorNome,
  autorAnel: post.autorAnel || 'terra',
  autorAvatarId: post.autorAvatarId || null,
  texto: String(post.texto || '').slice(0, 200),
  imagemId: post.imagemId || null,
  ...(post.imagens ? { imagens: post.imagens } : {}),
  midia: post.midia || null,
  midias: post.midias || null,
  figurinha: post.figurinha || null,
  gif: post.gif || null,
});

// Cartão montado a partir da publicação gravada agora: as regras conferem que ele bate com
// ela (a cópia da tela falharia se o autor tivesse editado o texto). null se foi apagada.
export async function resumoDaPublicacao(id) {
  const snap = await getDoc(doc(db, 'posts', id));
  return snap.exists() ? resumoPost({ id: snap.id, ...snap.data() }) : null;
}

// Envia a publicação para uma conversa (amigo ou chat do time).
export async function encaminharPost(post, caminhoDestino, perfil) {
  const resumo = await resumoDaPublicacao(post.id);
  if (!resumo) throw new Error('Esta publicação foi apagada.');
  await enviarMensagem(caminhoDestino, { texto: '', post: resumo }, perfil);
}

// Visualizações: cada protetor (o autor também) conta uma vez por publicação.
const jaVistos = new Set();
export async function registrarVisualizacao(post) {
  const uid = auth.currentUser?.uid;
  if (!uid || !post?.id) return;
  if ((post.visualizadoPor || []).includes(uid) || jaVistos.has(post.id)) return;
  jaVistos.add(post.id);
  try {
    await updateDoc(doc(db, 'posts', post.id), { visualizadoPor: arrayUnion(uid) });
  } catch {
    jaVistos.delete(post.id);
  }
}

// Comenta e atualiza o contador da publicação na mesma gravação.
// respostaA: { id, autorUid, autorNome } do comentário respondido (as respostas ficam abaixo dele).
// Além do texto, o comentário pode levar: imagem (data URL já comprimida), midias (vídeos/GIFs já
// enviados), figurinha { imagemId } ou gif do GIPHY { id, url, largura, altura }.
export async function comentar(
  postId,
  texto,
  perfil,
  autorPost = null,
  { respostaA = null, mencoes = [], imagem = null, midias = [], figurinha = null, gif = null } = {}
) {
  const usuario = usuarioAtual();
  const conteudo = String(texto || '').trim();
  const temAnexo = Boolean(imagem || midias.length || figurinha || gif);
  if (!conteudo && !temAnexo) throw new Error('Escreva um comentário.');
  if (imagem && !FORMATO_DATA_URL.test(imagem)) throw new Error('Imagem inválida.');
  if (gif && !gifValido(gif)) throw new Error('GIF inválido.');
  const imagemId = imagem ? await enviarImagem(imagem, 'chat') : null;
  if (conteudo.length > FEED.limiteComentario) {
    throw new Error(`O comentário deve ter no máximo ${FEED.limiteComentario} caracteres.`);
  }

  const marcados = mencoesValidas(conteudo, mencoes);
  const lote = writeBatch(db);
  const novo = doc(collection(db, 'posts', postId, 'comentarios'));
  lote.set(novo, {
    ...autorDe(usuario, perfil),
    texto: conteudo,
    mencoes: marcados,
    curtidas: [],
    ...(imagemId ? { imagemId } : {}),
    ...(midias.length ? { midias: midias.slice(0, 4) } : {}),
    ...(figurinha ? { figurinha: { imagemId: figurinha.imagemId } } : {}),
    ...(gif ? { gif: { id: gif.id || null, url: gif.url, largura: gif.largura || null, altura: gif.altura || null } } : {}),
    ...(respostaA ? { respostaA: { id: respostaA.id, autorUid: respostaA.autorUid, autorNome: respostaA.autorNome } } : {}),
    criadoEm: new Date().toISOString(),
  });
  // As regras só aceitam o +1 junto com o comentário que acabou de nascer (comentarioAlterado).
  lote.update(doc(db, 'posts', postId), { totalComentarios: increment(1), comentarioAlterado: novo.id });
  await lote.commit();
  // Sem texto, o aviso leva o rótulo do anexo (as regras aceitam só estes rótulos).
  const textoAviso = conteudo || (figurinha ? '🏷️ Figurinha' : gif || midias.some((m) => m.tipo === 'gif') ? '🎞️ GIF' : midias.length ? '🎬 Vídeo' : '📷 Foto');
  const aviso = { postId, comentarioId: novo.id, texto: textoAviso };
  notificar(autorPost, 'comentario', { ...aviso, idFixo: `comentario_${novo.id}` });
  if (respostaA && respostaA.autorUid !== autorPost) {
    notificar(respostaA.autorUid, 'resposta', { ...aviso, idFixo: `resposta_${novo.id}` });
  }
  avisarMencionados(marcados.filter((m) => m.uid !== autorPost && m.uid !== respostaA?.autorUid), postId, conteudo, novo.id);
}

// Curte ou descurte um comentário (só o próprio uid).
export async function alternarCurtidaComentario(postId, comentario) {
  const usuario = usuarioAtual();
  const curtiu = (comentario.curtidas || []).includes(usuario.uid);
  await updateDoc(doc(db, 'posts', postId, 'comentarios', comentario.id), {
    curtidas: curtiu ? arrayRemove(usuario.uid) : arrayUnion(usuario.uid),
  });
  if (!curtiu) {
    notificar(comentario.autorUid, 'curtidaComentario', {
      postId,
      comentarioId: comentario.id,
      texto: comentario.texto || '',
      idFixo: `curtidaComentario_${comentario.id}_${usuario.uid}`,
    });
  }
}

// O autor apaga o próprio comentário.
export async function apagarComentario(postId, comentario) {
  const usuario = usuarioAtual();
  if (comentario.autorUid !== usuario.uid) throw new Error('Só o autor pode apagar este comentário.');
  const lote = writeBatch(db);
  lote.delete(doc(db, 'posts', postId, 'comentarios', comentario.id));
  lote.update(doc(db, 'posts', postId), { totalComentarios: increment(-1), comentarioAlterado: comentario.id });
  await lote.commit();
  // Apaga também a foto/vídeos do comentário (a figurinha fica: ela é de quem a salvou).
  if (comentario.imagemId) apagarImagem(comentario.imagemId);
  midiasDe(comentario).forEach((m) => apagarMidia(m.id));
}

// "Em alta": curtidas e comentários dos últimos dias pesam mais que publicações antigas.
export function pontuacaoPost(post, agora = Date.now()) {
  const horas = Math.max(1, (agora - new Date(post.criadoEm).getTime()) / 3600000);
  return ((post.totalCurtidas || 0) + 2 * (post.totalComentarios || 0) + 1) / Math.pow(horas + 2, 0.8);
}
