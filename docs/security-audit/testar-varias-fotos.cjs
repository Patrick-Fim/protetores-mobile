// Testa no simulador de regras as publicações com várias fotos (até 10) e o cartão de publicação
// compartilhado no chat para esses posts (versões antigas do app mandam o cartão sem a lista).
// Uso (na raiz do projeto): node docs/security-audit/testar-varias-fotos.cjs firestore.rules <projeto>
const fs = require('fs');
const [, , arquivoRegras, projeto] = process.argv;
const token = require(process.env.USERPROFILE + '/.config/configstore/firebase-tools.json').tokens.access_token;
const regras = fs.readFileSync(arquivoRegras, 'utf8');
const ler = (arquivo) => fs.readFileSync(arquivo, 'utf8').replace(/\r\n/g, '\n');

// ---------- Funções do app (src/lib/feed.js e src/lib/chat.js) ----------
const feed = ler('src/lib/feed.js');
const chat = ler('src/lib/chat.js');
const resumoPost = eval(feed.match(/export const resumoPost = (\(post\) => \(\{[\s\S]*?\}\));\n/)[1]);
const previaMensagem = eval(chat.match(/export const previaMensagem = (\(m\) =>[\s\S]*?);\n/)[1]);
const resumoResposta = eval('(' + chat.match(/export (function resumoResposta\(mensagem\) \{[\s\S]*?\n\})/)[1] + ')');
void previaMensagem;

// ---------- Casos no simulador ----------
const D = '/databases/(default)/documents';
const A = 'uidA', B = 'uidB', C = 'uidC', X = 'uidX';
const HORA = '2026-12-09T19:00:00Z';
const T = Date.parse(HORA);
const casos = [];
const caso = (nome, esperado, request, resource = null, functionMocks = []) =>
  casos.push({ nome, esperado, tc: { expectation: esperado, request: { time: HORA, ...request }, ...(resource ? { resource: { data: resource } } : {}), functionMocks } });
const op = (metodo, uid, caminho, data) => ({ ...(uid ? { auth: { uid } } : {}), method: metodo, path: D + caminho, ...(data ? { resource: { data } } : {}) });
const mock = (fn, caminho, value) => ({ function: fn, args: [{ exactValue: D + caminho }], result: { value } });
const get = (c, data) => mock('get', c, data === null ? null : { data });
const exists = (c, v) => mock('exists', c, v);

// ---------- F10/F11: publicação compartilhada e citação nas mensagens ----------

const ids = (n) => Array.from({ length: n }, (_, i) => `img${i + 1}`);
const novoPost = (extra) => ({ autorUid: A, autorNome: 'Ana', autorAnel: 'terra', texto: 'Mutirão', hashtags: [], mencoes: [], curtidas: [], totalCurtidas: 0, totalComentarios: 0, visualizadoPor: [], midias: [], midia: null, figurinha: null, gif: null, criadoEm: 'agora', ...extra });
const criar = (extra) => op('create', A, '/posts/P9', novoPost(extra));

caso('app: post com 1 foto (só imagemId, como sempre)', 'ALLOW', criar({ imagemId: 'img1' }));
caso('app: post com 2 fotos', 'ALLOW', criar({ imagemId: 'img1', imagens: ids(2) }));
caso('app: post com 10 fotos', 'ALLOW', criar({ imagemId: 'img1', imagens: ids(10) }));
caso('ataque: post com 11 fotos', 'DENY', criar({ imagemId: 'img1', imagens: ids(11) }));
caso('ataque: lista de fotos vazia', 'DENY', criar({ imagemId: null, imagens: [] }));
caso('ataque: imagemId diferente da primeira foto', 'DENY', criar({ imagemId: 'outra', imagens: ids(3) }));
caso('ataque: imagens não é lista', 'DENY', criar({ imagemId: 'img1', imagens: 'img1' }));
caso('ataque: autor muda as fotos depois de publicar', 'DENY', op('update', A, '/posts/P9', { ...novoPost({ imagemId: 'img1', imagens: ids(2) }), imagens: ['img1', 'x'] }), novoPost({ imagemId: 'img1', imagens: ids(2) }));

// Cartão do post com várias fotos no chat (amizade aceita A–B).
const PAR = `${A}_${B}`;
const conversa = [get(`/amizades/${PAR}`, { status: 'aceita', usuarios: [A, B] }), exists(`/bloqueios/${B}`, false)];
const postFotos = novoPost({ autorUid: B, autorNome: 'Bia', autorAnel: 'agua', autorAvatarId: null, imagemId: 'img1', imagens: ids(4) });
const mensagem = (post) => ({ autorUid: A, autorNome: 'Ana', autorAnel: 'terra', autorAvatarId: null, texto: '', imagem: null, midias: [], midia: null, figurinha: null, gif: null, apagada: false, resposta: null, encaminhada: false, post, criadoEm: 'agora' });
const enviar = (post) => op('create', A, `/conversas/${PAR}/mensagens/novo`, mensagem(post));
const comPost = [...conversa, get('/posts/PF', postFotos)];
const cartaoApp = resumoPost({ id: 'PF', ...postFotos });
const { imagens: _semLista, ...cartaoAntigo } = cartaoApp;
void _semLista;
caso('app: compartilhar post com várias fotos', 'ALLOW', enviar(cartaoApp), null, comPost);
caso('app antigo: cartão sem a lista de fotos', 'ALLOW', enviar(cartaoAntigo), null, comPost);
caso('ataque: cartão com fotos que não são do post', 'DENY', enviar({ ...cartaoApp, imagens: ['img1', 'falsa'] }), null, comPost);
caso('ataque: cartão com a lista e a primeira foto trocadas', 'DENY', enviar({ ...cartaoApp, imagemId: 'falsa' }), null, comPost);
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
  const fluxos = casos.filter((c) => c.esperado === 'ALLOW').length;
  console.log(`\n${casos.length - falhas}/${casos.length} ok (${fluxos} fluxos do app, ${casos.length - fluxos} ataques)`);
  process.exit(falhas ? 1 : 0);
})();
