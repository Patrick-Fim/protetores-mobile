// Testa no simulador de regras a música do Deezer nas publicações: só id, nome, artista, duração
// e a capa vinda do CDN do Deezer (nenhum outro link de fora entra no post).
// Uso (na raiz do projeto): node docs/security-audit/testar-musica.cjs firestore.rules <projeto>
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

const novoPost = (extra) => ({ autorUid: A, autorNome: 'Ana', autorAnel: 'terra', texto: '', hashtags: [], mencoes: [], curtidas: [], totalCurtidas: 0, totalComentarios: 0, visualizadoPor: [], midias: [], midia: null, imagemId: null, figurinha: null, gif: null, criadoEm: 'agora', ...extra });
const criar = (extra) => op('create', A, '/posts/P9', novoPost(extra));
const musica = { id: 3128096, titulo: 'Yellow', artista: 'Coldplay', capa: 'https://cdn-images.dzcdn.net/images/cover/a1daba932b0a93ef42df76700e88dcbf/250x250-000000-80-0-0.jpg', duracao: 266 };
caso('app: post só com música', 'ALLOW', criar({ musica }));
caso('app: post com texto, foto e música', 'ALLOW', criar({ texto: 'Mutirão com trilha sonora', imagemId: 'img1', musica }));
caso('app: música sem capa', 'ALLOW', criar({ musica: { ...musica, capa: null } }));
caso('app: post sem música (como antes)', 'ALLOW', criar({ texto: 'oi' }));
caso('ataque: capa de outro site (rastrear quem abre)', 'DENY', criar({ musica: { ...musica, capa: 'https://evil.example/pixel.jpg' } }));
caso('ataque: capa com domínio parecido', 'DENY', criar({ musica: { ...musica, capa: 'https://cdn-images.dzcdn.net.evil.example/images/cover/a1/250x250.jpg' } }));
caso('ataque: link de áudio de fora guardado no post', 'DENY', criar({ musica: { ...musica, previa: 'https://evil.example/a.mp3' } }));
caso('ataque: id da música não é número', 'DENY', criar({ musica: { ...musica, id: '3128096' } }));
caso('ataque: nome da música gigante', 'DENY', criar({ musica: { ...musica, titulo: 'x'.repeat(201) } }));
caso('ataque: música vazia', 'DENY', criar({ musica: { id: 1, titulo: '', artista: '' } }));
caso('ataque: trocar a música depois de publicar', 'DENY', op('update', A, '/posts/P9', { ...novoPost({ musica }), musica: { ...musica, titulo: 'Outra' } }), novoPost({ musica }));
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
