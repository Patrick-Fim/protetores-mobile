// Testa no simulador de regras as mensagens de áudio: o arquivo na coleção midias (tipo 'audio',
// até 3 MB), a mensagem no chat e a citação de um áudio ("🎤 Áudio"; versões antigas: "🎬 Vídeo").
// Uso (na raiz do projeto): node docs/security-audit/testar-audio.cjs firestore.rules <projeto>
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

const MB = 1024 * 1024;
const arquivo = (extra) => ({ tipo: 'audio', mime: 'audio/webm;codecs=opus', tamanho: 240000, partes: 1, largura: null, altura: null, duracao: 60, capa: null, donoUid: A, completo: false, criadoEm: 'agora', ...extra });
caso('app: subir áudio de 1 minuto', 'ALLOW', op('create', A, '/midias/AU1', arquivo()));
caso('app: subir áudio de 3 MB (limite)', 'ALLOW', op('create', A, '/midias/AU1', arquivo({ tamanho: 3 * MB, partes: 5 })));
caso('app: vídeo continua até 15 MB', 'ALLOW', op('create', A, '/midias/V1', arquivo({ tipo: 'video', mime: 'video/mp4', tamanho: 15 * MB, partes: 22 })));
caso('ataque: áudio de 4 MB', 'DENY', op('create', A, '/midias/AU1', arquivo({ tamanho: 4 * MB, partes: 6 })));
caso('ataque: tipo de arquivo desconhecido', 'DENY', op('create', A, '/midias/X1', arquivo({ tipo: 'pdf' })));
caso('ataque: áudio em nome de outra pessoa', 'DENY', op('create', A, '/midias/AU1', arquivo({ donoUid: B })));

const PAR = `${A}_${B}`;
const CONVERSA = `/conversas/${PAR}/mensagens`;
const conversa = [get(`/amizades/${PAR}`, { status: 'aceita', usuarios: [A, B] }), exists(`/bloqueios/${B}`, false)];
const refAudio = { id: 'AU1', tipo: 'audio', largura: null, altura: null, duracao: 12 };
const mensagem = (extra) => ({ autorUid: A, autorNome: 'Ana', autorAnel: 'terra', autorAvatarId: null, texto: '', imagem: null, midias: [], midia: null, figurinha: null, gif: null, apagada: false, resposta: null, encaminhada: false, post: null, criadoEm: 'agora', ...extra });
caso('app: mandar áudio na conversa', 'ALLOW', op('create', A, `${CONVERSA}/novo`, mensagem({ midias: [refAudio], midia: refAudio })), null, conversa);

const audioDaBia = { autorUid: B, autorNome: 'Bia', texto: '', imagem: null, midias: [refAudio], midia: refAudio };
const responder = (resposta) => op('create', A, `${CONVERSA}/novo`, mensagem({ texto: 'ok', resposta }));
const comAudio = [...conversa, get(`${CONVERSA}/AU`, audioDaBia)];
caso('app: responder um áudio', 'ALLOW', responder(resumoResposta({ id: 'AU', ...audioDaBia })), null, comAudio);
caso('app antigo: responder um áudio (citado como vídeo)', 'ALLOW', responder({ id: 'AU', autorNome: 'Bia', texto: '🎬 Vídeo', temImagem: false }), null, comAudio);
caso('ataque: citação falsa de um áudio', 'DENY', responder({ id: 'AU', autorNome: 'Bia', texto: 'Eu disse que não vou', temImagem: false }), null, comAudio);
const videoDaBia = { ...audioDaBia, midias: [{ ...refAudio, tipo: 'video' }], midia: { ...refAudio, tipo: 'video' } };
caso('ataque: citar um vídeo como áudio', 'DENY', responder({ id: 'AU', autorNome: 'Bia', texto: '🎤 Áudio', temImagem: false }), null, [...conversa, get(`${CONVERSA}/AU`, videoDaBia)]);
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
