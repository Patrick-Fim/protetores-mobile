// Testa no simulador oficial de regras as correções da P1 (F1 notificações, F7 denúncias,
// F12 contador de comentários): os fluxos do app têm de passar e os ataques, não.
const fs = require('fs');
const [, , arquivoRegras, projeto, arquivoFeed] = process.argv;
const token = require(process.env.USERPROFILE + '/.config/configstore/firebase-tools.json').tokens.access_token;
const regras = fs.readFileSync(arquivoRegras, 'utf8');

// Os rótulos de anexo vêm do próprio feed.js (bytes iguais aos do app).
const linhaRotulos = fs.readFileSync(arquivoFeed, 'utf8').split('\n').find((l) => l.includes('const textoAviso'));
const rotulos = [...linhaRotulos.matchAll(/'([^']+)'/g)].map((m) => m[1]);
const rotuloGif = rotulos.find((r) => r.includes('GIF'));

const D = '/databases/(default)/documents';
const A = 'uidA', V = 'uidV', X = 'uidX';
const parAV = [A, V].sort().join('_');
const casos = [];
const caso = (nome, esperado, request, resource = null, functionMocks = []) =>
  casos.push({ nome, esperado, tc: { expectation: esperado, request: { time: '2026-12-09T19:00:00Z', ...request }, ...(resource ? { resource: { data: resource } } : {}), functionMocks } });
const op = (metodo, uid, caminho, data) => ({ ...(uid ? { auth: { uid } } : {}), method: metodo, path: D + caminho, ...(data ? { resource: { data } } : {}) });
const mock = (fn, caminho, value) => ({ function: fn, args: [{ exactValue: D + caminho }], result: { value } });
const get = (c, data) => mock('get', c, { data });
const getAfter = (c, data) => mock('getAfter', c, { data });
const exists = (c, v) => mock('exists', c, v);
const existsAfter = (c, v) => mock('existsAfter', c, v);
const naoAdmin = (uid) => exists(`/admins/${uid}`, false);
const semBloqueio = exists(`/bloqueios/${V}`, false);

// ---------- F7: denúncia ----------
const post = { autorUid: V, texto: 'post', curtidas: [], totalCurtidas: 0, totalComentarios: 5, denunciadoPor: [] };
caso('F7 app: denunciar post (registro existe)', 'ALLOW', op('update', A, '/posts/p1', { ...post, denunciadoPor: [A] }), post, [exists(`/denunciasConteudo/post_p1_${A}`, true), naoAdmin(A)]);
caso('F7 ataque: marcar post sem registrar a denúncia', 'DENY', op('update', A, '/posts/p1', { ...post, denunciadoPor: [A] }), post, [exists(`/denunciasConteudo/post_p1_${A}`, false), naoAdmin(A)]);
const com = { autorUid: V, texto: 'oi', curtidas: [], denunciadoPor: [] };
caso('F7 app: denunciar comentário (registro existe)', 'ALLOW', op('update', A, '/posts/p1/comentarios/c1', { ...com, denunciadoPor: [A] }), com, [exists(`/denunciasConteudo/comentario_c1_${A}`, true), naoAdmin(A)]);
caso('F7 ataque: marcar comentário sem registrar', 'DENY', op('update', A, '/posts/p1/comentarios/c1', { ...com, denunciadoPor: [A] }), com, [exists(`/denunciasConteudo/comentario_c1_${A}`, false), naoAdmin(A)]);
caso('F7 ataque: marcar em nome de outra pessoa', 'DENY', op('update', A, '/posts/p1', { ...post, denunciadoPor: [X] }), post, [exists(`/denunciasConteudo/post_p1_${A}`, true), exists(`/denunciasConteudo/post_p1_${X}`, true), naoAdmin(A)]);

// ---------- F12: contador de comentários ----------
const cPath = '/posts/p1/comentarios/c1';
caso('F12 app: +1 junto com o comentário novo', 'ALLOW', op('update', A, '/posts/p1', { ...post, totalComentarios: 6, comentarioAlterado: 'c1' }), post, [exists(cPath, false), existsAfter(cPath, true)]);
caso('F12 app: -1 junto com o comentário apagado', 'ALLOW', op('update', A, '/posts/p1', { ...post, totalComentarios: 4, comentarioAlterado: 'c1' }), post, [exists(cPath, true), existsAfter(cPath, false)]);
caso('F12 ataque: +1 sem comentário (formato antigo)', 'DENY', op('update', A, '/posts/p1', { ...post, totalComentarios: 6 }), post, [naoAdmin(A)]);
caso('F12 ataque: +1 citando comentário que já existia', 'DENY', op('update', A, '/posts/p1', { ...post, totalComentarios: 6, comentarioAlterado: 'c1' }), post, [exists(cPath, true), existsAfter(cPath, true), naoAdmin(A)]);
caso('F12 ataque: -1 sem apagar nada', 'DENY', op('update', A, '/posts/p1', { ...post, totalComentarios: 4, comentarioAlterado: 'c1' }), post, [exists(cPath, true), existsAfter(cPath, true), naoAdmin(A)]);
caso('F12 ataque: +2 de uma vez', 'DENY', op('update', A, '/posts/p1', { ...post, totalComentarios: 7, comentarioAlterado: 'c1' }), post, [exists(cPath, false), existsAfter(cPath, true), naoAdmin(A)]);
const novoCom = { autorUid: A, autorNome: 'A', texto: 'legal', mencoes: [], curtidas: [], criadoEm: 'x' };
caso('F12 app: criar comentário com o +1 no lote', 'ALLOW', op('create', A, cPath, novoCom), null, [get('/posts/p1', post), getAfter('/posts/p1', { ...post, totalComentarios: 6 })]);
caso('F12 ataque: criar comentário sem o +1', 'DENY', op('create', A, cPath, novoCom), null, [get('/posts/p1', post), getAfter('/posts/p1', post)]);
caso('F12 app: autor apaga comentário com o -1', 'ALLOW', op('delete', A, cPath), novoCom, [existsAfter('/posts/p1', true), get('/posts/p1', post), getAfter('/posts/p1', { ...post, totalComentarios: 4 })]);
caso('F12 ataque: apagar comentário sem o -1 (para recriar e inflar)', 'DENY', op('delete', A, cPath), novoCom, [existsAfter('/posts/p1', true), get('/posts/p1', post), getAfter('/posts/p1', post), naoAdmin(A)]);
caso('F12 app: apagar comentário de post que já não existe', 'ALLOW', op('delete', A, cPath), novoCom, [existsAfter('/posts/p1', false)]);
caso('F12 app: moderador remove comentário com o -1', 'ALLOW', op('delete', X, cPath), novoCom, [exists(`/admins/${X}`, true), existsAfter('/posts/p1', true), get('/posts/p1', post), getAfter('/posts/p1', { ...post, totalComentarios: 4 })]);

// ---------- F1: notificações ----------
const aviso = (item, dados) => op('create', A, `/notificacoes/${V}/itens/${item}`, { deUid: A, lida: false, criadoEm: '2026-12-09T19:00:00Z', postId: null, texto: '', ...dados });
const pPath = '/posts/p1';
caso('F1 app: curtida', 'ALLOW', aviso(`curtida_p1_${A}`, { tipo: 'curtida', postId: 'p1' }), null, [semBloqueio, get(pPath, { autorUid: V, curtidas: [A] })]);
caso('F1 app: voto na enquete', 'ALLOW', aviso(`voto_p1_${A}`, { tipo: 'voto', postId: 'p1' }), null, [semBloqueio, get(pPath, { autorUid: V, enquete: { votos: { [A]: 1 } } })]);
caso('F1 app: comentário com texto', 'ALLOW', aviso('comentario_c1', { tipo: 'comentario', postId: 'p1', comentarioId: 'c1', texto: 'legal' }), null, [semBloqueio, get(pPath, { autorUid: V }), get(cPath, { autorUid: A, texto: 'legal' })]);
caso('F1 app: comentário só com GIF', 'ALLOW', aviso('comentario_c1', { tipo: 'comentario', postId: 'p1', comentarioId: 'c1', texto: rotuloGif }), null, [semBloqueio, get(pPath, { autorUid: V }), get(cPath, { autorUid: A, texto: '' })]);
caso('F1 app: resposta a comentário', 'ALLOW', aviso('resposta_c1', { tipo: 'resposta', postId: 'p1', comentarioId: 'c1', texto: 'concordo' }), null, [semBloqueio, get(cPath, { autorUid: A, texto: 'concordo', respostaA: { autorUid: V } })]);
caso('F1 app: curtida em comentário', 'ALLOW', aviso(`curtidaComentario_c1_${A}`, { tipo: 'curtidaComentario', postId: 'p1', comentarioId: 'c1', texto: 'meu comentário' }), null, [semBloqueio, get(cPath, { autorUid: V, texto: 'meu comentário', curtidas: [A] })]);
caso('F1 app: menção em post', 'ALLOW', aviso('mencao_p1', { tipo: 'mencao', postId: 'p1', texto: 'oi @v' }), null, [semBloqueio, get(pPath, { autorUid: A, texto: 'oi @v', mencoes: [{ uid: X, handle: 'x' }, { uid: V, handle: 'v' }] })]);
caso('F1 app: menção em comentário', 'ALLOW', aviso('mencao_c1', { tipo: 'mencao', postId: 'p1', comentarioId: 'c1', texto: 'olha @v' }), null, [semBloqueio, get(cPath, { autorUid: A, texto: 'olha @v', mencoes: [{ uid: V, handle: 'v' }] })]);
caso('F1 app: pedido de amizade', 'ALLOW', aviso(`pedido_${A}`, { tipo: 'pedido' }), null, [semBloqueio, get(`/amizades/${parAV}`, { status: 'pendente', de: A, para: V })]);
caso('F1 app: amizade aceita', 'ALLOW', aviso(`aceito_${A}`, { tipo: 'aceito' }), null, [semBloqueio, get(`/amizades/${parAV}`, { status: 'aceita', de: V, para: A })]);
caso('F1 app: pedido para entrar na missão', 'ALLOW', aviso(`pedidoMissao_M1_${A}`, { tipo: 'pedidoMissao', missaoId: 'M1', texto: 'Limpar a praia' }), null, [semBloqueio, get('/missoes/M1', { creatorUid: V, pedidos: [A], title: 'Limpar a praia' })]);
caso('F1 app: líder aprova entrada na missão', 'ALLOW', aviso(`missaoAprovada_M1_${V}`, { tipo: 'missaoAprovada', missaoId: 'M1', texto: 'Limpar a praia' }), null, [semBloqueio, get('/missoes/M1', { creatorUid: A, aprovados: [V], title: 'Limpar a praia' })]);
caso('F1 app: reação a story', 'ALLOW', aviso(`reacaoStory_s1_${A}`, { tipo: 'reacaoStory', storyId: 's1', texto: '🌱' }), null, [semBloqueio, get('/stories/s1', { autorUid: V, reacoes: { [A]: '🌱' } })]);

caso('F1 ataque: "missão aprovada" de quem não é o líder', 'DENY', aviso(`missaoAprovada_M1_${V}`, { tipo: 'missaoAprovada', missaoId: 'M1', texto: 'Limpar a praia' }), null, [semBloqueio, get('/missoes/M1', { creatorUid: X, aprovados: [V], title: 'Limpar a praia' })]);
caso('F1 ataque: aviso com id aleatório (inundação)', 'DENY', aviso('aleatorio123', { tipo: 'curtida', postId: 'p1' }), null, [semBloqueio, get(pPath, { autorUid: V, curtidas: [A] })]);
caso('F1 ataque: curtida que não aconteceu', 'DENY', aviso(`curtida_p1_${A}`, { tipo: 'curtida', postId: 'p1' }), null, [semBloqueio, get(pPath, { autorUid: V, curtidas: [] })]);
caso('F1 ataque: curtida com texto inventado', 'DENY', aviso(`curtida_p1_${A}`, { tipo: 'curtida', postId: 'p1', texto: 'Sua conta será suspensa, clique aqui' }), null, [semBloqueio, get(pPath, { autorUid: V, curtidas: [A] })]);
caso('F1 ataque: comentário com texto diferente do real', 'DENY', aviso('comentario_c1', { tipo: 'comentario', postId: 'p1', comentarioId: 'c1', texto: 'golpe' }), null, [semBloqueio, get(pPath, { autorUid: V }), get(cPath, { autorUid: A, texto: 'legal' })]);
caso('F1 ataque: comentário de outra pessoa como se fosse meu', 'DENY', aviso('comentario_c1', { tipo: 'comentario', postId: 'p1', comentarioId: 'c1', texto: 'legal' }), null, [semBloqueio, get(pPath, { autorUid: V }), get(cPath, { autorUid: X, texto: 'legal' })]);
caso('F1 ataque: curtida em post de outra pessoa (não da vítima)', 'DENY', aviso(`curtida_p1_${A}`, { tipo: 'curtida', postId: 'p1' }), null, [semBloqueio, get(pPath, { autorUid: X, curtidas: [A] })]);
caso('F1 ataque: campo extra (link)', 'DENY', aviso(`curtida_p1_${A}`, { tipo: 'curtida', postId: 'p1', link: 'https://golpe.example' }), null, [semBloqueio, get(pPath, { autorUid: V, curtidas: [A] })]);
caso('F1 ataque: tipo "story" sem ação', 'DENY', aviso(`story_s1_${A}`, { tipo: 'story' }), null, [semBloqueio]);
caso('F1 ataque: "aceitou seu pedido" sem amizade aceita', 'DENY', aviso(`aceito_${A}`, { tipo: 'aceito' }), null, [semBloqueio, get(`/amizades/${parAV}`, { status: 'pendente', de: A, para: V })]);
caso('F1 ataque: menção sem mencionar a vítima', 'DENY', aviso('mencao_p1', { tipo: 'mencao', postId: 'p1', texto: 'oi' }), null, [semBloqueio, get(pPath, { autorUid: A, texto: 'oi', mencoes: [{ uid: X }] })]);
caso('F1 ataque: aviso em nome de outra pessoa', 'DENY', aviso(`curtida_p1_${A}`, { tipo: 'curtida', postId: 'p1', deUid: X }), null, [semBloqueio, get(pPath, { autorUid: V, curtidas: [A] })]);
caso('F1 bloqueio: quem foi bloqueado não avisa', 'DENY', aviso(`curtida_p1_${A}`, { tipo: 'curtida', postId: 'p1' }), null, [exists(`/bloqueios/${V}`, true), get(`/bloqueios/${V}`, { uids: [A] }), get(pPath, { autorUid: V, curtidas: [A] })]);

(async () => {
  const resposta = await fetch(`https://firebaserules.googleapis.com/v1/projects/${projeto}:test`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ source: { files: [{ name: 'firestore.rules', content: regras }] }, testSuite: { testCases: casos.map((c) => c.tc) } }),
  });
  const json = await resposta.json();
  if (!resposta.ok) {
    console.log('ERRO', resposta.status, JSON.stringify(json).slice(0, 2500));
    process.exit(1);
  }
  let falhas = 0;
  json.testResults.forEach((r, i) => {
    const ok = r.state === 'SUCCESS';
    if (!ok) falhas++;
    console.log(`${ok ? 'ok  ' : 'FALHOU'} [${casos[i].esperado}] ${casos[i].nome}${ok ? '' : '  -> ' + JSON.stringify(r.debugMessages || r.errorPosition || r).slice(0, 400)}`);
  });
  console.log(`\n${casos.length - falhas}/${casos.length} ok`);
  process.exit(falhas ? 1 : 0);
})();
