// Testa no simulador oficial de regras as correções da P3 (F10 cartão de publicação e citação
// forjados nas mensagens, F2 presença só para amigos, F3 stories vencidos só para o autor):
// os fluxos do app têm de passar e os ataques, não. Os cartões e citações dos testes são
// montados com as próprias funções do app (resumoPost, resumoResposta), para não divergirem.
// Uso (na raiz do projeto): node docs/security-audit/testar-correcoes-p3.cjs firestore.rules <projeto>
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
const postReal = {
  autorUid: B, autorNome: 'Bia', autorAnel: 'agua', autorAvatarId: 'av1', texto: 'Mutirão de limpeza no sábado, 8h, na praça.',
  hashtags: [], imagemId: 'img1', midias: [], midia: null, figurinha: null, gif: null, curtidas: [], totalCurtidas: 0, totalComentarios: 0,
};
const textoLongo = 'Relato do mutirão: '.padEnd(320, 'recolhemos lixo da margem do rio e separamos para reciclagem. ');
const postLongo = { ...postReal, texto: textoLongo };
// Post antigo, gravado antes de alguns campos existirem.
const postAntigo = { autorUid: B, autorNome: 'Bia', autorAnel: 'agua', texto: 'Post de 2025', curtidas: [], totalCurtidas: 0, totalComentarios: 0 };
const cartao = (id, post) => resumoPost({ id, ...post });

const mensagem = (extra) => ({
  autorUid: A, autorNome: 'Ana', autorAnel: 'terra', autorAvatarId: null, texto: '', imagem: null, midias: [], midia: null,
  figurinha: null, gif: null, apagada: false, resposta: null, encaminhada: false, post: null, criadoEm: 'agora', ...extra,
});
// Mensagens que podem ser citadas (de Bia, na mesma conversa).
const citadas = {
  texto: { id: 'M1', autorUid: B, autorNome: 'Bia', texto: 'Amanhã eu levo as luvas', imagem: null },
  longa: { id: 'M2', autorUid: B, autorNome: 'Bia', texto: 'Combinado: '.padEnd(400, 'levo sacos, luvas e água para todo mundo. '), imagem: null },
  foto: { id: 'M3', autorUid: B, autorNome: 'Bia', texto: '', imagem: 'data:image/jpeg;base64,AAAA' },
  post: { id: 'M4', autorUid: B, autorNome: 'Bia', texto: '', imagem: null, post: cartao('P1', postReal) },
  figurinha: { id: 'M5', autorUid: B, autorNome: 'Bia', texto: '', imagem: null, figurinha: { imagemId: 'fig1' } },
  videos: { id: 'M6', autorUid: B, autorNome: 'Bia', texto: '', imagem: null, midias: [{ id: 'v1', tipo: 'video' }, { id: 'v2', tipo: 'gif' }], midia: { id: 'v1', tipo: 'video' } },
};
const semId = (m) => Object.fromEntries(Object.entries(m).filter(([k]) => k !== 'id'));

// Conversa privada A–B (amizade aceita, ninguém bloqueado).
const PAR = `${A}_${B}`;
const CONVERSA = `/conversas/${PAR}/mensagens`;
const conversa = [get(`/amizades/${PAR}`, { status: 'aceita', usuarios: [A, B] }), exists(`/bloqueios/${B}`, false)];
const enviar = (dados) => op('create', A, `${CONVERSA}/novo`, mensagem(dados));
const comPost = (id, post) => [...conversa, get(`/posts/${id}`, post)];
const comCitada = (m) => [...conversa, get(`${CONVERSA}/${m.id}`, semId(m))];

caso('F10 app: mensagem comum, sem cartão nem citação', 'ALLOW', enviar({ texto: 'oi' }), null, conversa);
caso('F10 app: compartilhar publicação de outra pessoa', 'ALLOW', enviar({ post: cartao('P1', postReal) }), null, comPost('P1', postReal));
caso('F10 app: compartilhar publicação de texto longo (app corta em 200)', 'ALLOW', enviar({ post: cartao('P2', postLongo) }), null, comPost('P2', postLongo));
caso('F10 app: compartilhar publicação antiga (sem os campos novos)', 'ALLOW', enviar({ post: cartao('P3', postAntigo) }), null, comPost('P3', postAntigo));
caso('F10 app: encaminhar mensagem com publicação', 'ALLOW', enviar({ post: cartao('P1', postReal), encaminhada: true }), null, comPost('P1', postReal));
caso('F10 app: responder mensagem de texto', 'ALLOW', enviar({ texto: 'Ótimo!', resposta: resumoResposta(citadas.texto) }), null, comCitada(citadas.texto));
caso('F10 app: responder mensagem longa (app corta em 140)', 'ALLOW', enviar({ texto: 'ok', resposta: resumoResposta(citadas.longa) }), null, comCitada(citadas.longa));
caso('F10 app: responder foto', 'ALLOW', enviar({ texto: 'linda', resposta: resumoResposta(citadas.foto) }), null, comCitada(citadas.foto));
caso('F10 app: responder publicação compartilhada', 'ALLOW', enviar({ texto: 'vou', resposta: resumoResposta(citadas.post) }), null, comCitada(citadas.post));
caso('F10 app: responder figurinha', 'ALLOW', enviar({ texto: 'haha', resposta: resumoResposta(citadas.figurinha) }), null, comCitada(citadas.figurinha));
caso('F10 app: responder vários vídeos', 'ALLOW', enviar({ texto: 'top', resposta: resumoResposta(citadas.videos) }), null, comCitada(citadas.videos));
caso('F10 app: responder com figurinha', 'ALLOW', enviar({ figurinha: { imagemId: 'fig2' }, resposta: resumoResposta(citadas.texto) }), null, comCitada(citadas.texto));
const enviada = mensagem({ texto: 'Ótimo!', resposta: resumoResposta(citadas.texto), post: null });
caso('F10 app: autor edita o texto de uma resposta', 'ALLOW', op('update', A, `${CONVERSA}/M9`, { ...enviada, texto: 'Ótimo!!', editadaEm: 'agora' }), enviada);
caso('F10 app: autor apaga mensagem com cartão', 'ALLOW', op('update', A, `${CONVERSA}/M9`, { ...mensagem({ post: cartao('P1', postReal) }), apagada: true }), mensagem({ post: cartao('P1', postReal) }));
caso('F10 app: amigo reage a mensagem com cartão', 'ALLOW', op('update', B, `${CONVERSA}/M9`, { ...mensagem({ post: cartao('P1', postReal) }), reacoes: { [B]: '❤️' } }), mensagem({ post: cartao('P1', postReal) }), [get(`/amizades/${PAR}`, { status: 'aceita', usuarios: [A, B] })]);

// Chat do time (anel) e chat de missão.
const TIME = '/times/terra/mensagens';
const time = [get(`/usuarios/${A}`, { anel: 'terra' })];
caso('F10 app: compartilhar publicação no chat do time', 'ALLOW', op('create', A, `${TIME}/novo`, mensagem({ post: cartao('P1', postReal) })), null, [...time, get('/posts/P1', postReal)]);
caso('F10 app: responder no chat do time', 'ALLOW', op('create', A, `${TIME}/novo`, mensagem({ texto: 'sim', resposta: resumoResposta(citadas.texto) })), null, [...time, get(`${TIME}/M1`, semId(citadas.texto))]);
const MISSAO = '/missoes/MS/mensagens';
const missao = [get('/missoes/MS', { creatorUid: B, participantIds: [A] })];
caso('F10 app: compartilhar publicação no chat da missão', 'ALLOW', op('create', A, `${MISSAO}/novo`, mensagem({ post: cartao('P1', postReal) })), null, [...missao, get('/posts/P1', postReal)]);
caso('F10 app: responder no chat da missão', 'ALLOW', op('create', A, `${MISSAO}/novo`, mensagem({ texto: 'sim', resposta: resumoResposta(citadas.foto) })), null, [...missao, get(`${MISSAO}/M3`, semId(citadas.foto))]);

caso('F10 ataque: "Bia publicou" um texto que ela não escreveu', 'DENY', enviar({ post: { ...cartao('P1', postReal), texto: 'Eu apoio queimar lixo no rio' } }), null, comPost('P1', postReal));
caso('F10 ataque: cartão de publicação que não existe', 'DENY', enviar({ post: cartao('FAKE', postReal) }), null, [...conversa, get('/posts/FAKE', null)]);
caso('F10 ataque: cartão com nome e foto de outra pessoa', 'DENY', enviar({ post: { ...cartao('P1', postReal), autorNome: 'Prefeitura', autorAvatarId: 'av-prefeitura' } }), null, comPost('P1', postReal));
caso('F10 ataque: cartão com outro autor (uid)', 'DENY', enviar({ post: { ...cartao('P1', postReal), autorUid: C } }), null, comPost('P1', postReal));
caso('F10 ataque: cartão cortado para mudar o sentido', 'DENY', enviar({ post: { ...cartao('P2', postLongo), texto: textoLongo.slice(0, 40) } }), null, comPost('P2', postLongo));
caso('F10 ataque: cartão com foto trocada', 'DENY', enviar({ post: { ...cartao('P1', postReal), imagemId: 'outra' } }), null, comPost('P1', postReal));
caso('F10 ataque: cartão com campo extra (selo falso)', 'DENY', enviar({ post: { ...cartao('P1', postReal), verificado: true } }), null, comPost('P1', postReal));
caso('F10 ataque: citação com texto inventado', 'DENY', enviar({ texto: 'sério?', resposta: { ...resumoResposta(citadas.texto), texto: 'Eu odeio todo mundo daqui' } }), null, comCitada(citadas.texto));
caso('F10 ataque: citação de mensagem que não existe', 'DENY', enviar({ texto: 'sério?', resposta: { id: 'FAKE', autorNome: 'Bia', texto: 'Eu odeio todo mundo daqui', temImagem: false } }), null, [...conversa, get(`${CONVERSA}/FAKE`, null)]);
caso('F10 ataque: citação com autor trocado', 'DENY', enviar({ texto: 'sério?', resposta: { ...resumoResposta(citadas.texto), autorNome: 'Carlos' } }), null, comCitada(citadas.texto));
caso('F10 ataque: citação de foto com texto inventado', 'DENY', enviar({ texto: 'sério?', resposta: { ...resumoResposta(citadas.foto), texto: 'Topo vender o terreno' } }), null, comCitada(citadas.foto));
caso('F10 ataque: autor edita a mensagem e coloca um cartão falso', 'DENY', op('update', A, `${CONVERSA}/M9`, { ...enviada, post: { ...cartao('P1', postReal), texto: 'falso' } }), enviada);
caso('F10 ataque: autor edita a mensagem e troca a citação', 'DENY', op('update', A, `${CONVERSA}/M9`, { ...enviada, resposta: { ...enviada.resposta, texto: 'falso' } }), enviada);
caso('F10 ataque: cartão falso no chat do time', 'DENY', op('create', A, `${TIME}/novo`, mensagem({ post: { ...cartao('P1', postReal), texto: 'falso' } })), null, [...time, get('/posts/P1', postReal)]);
caso('F10 ataque: citação falsa no chat da missão', 'DENY', op('create', A, `${MISSAO}/novo`, mensagem({ texto: 'oi', resposta: { ...resumoResposta(citadas.texto), texto: 'falso' } })), null, [...missao, get(`${MISSAO}/M1`, semId(citadas.texto))]);

// ---------- F2: presença ----------
const presencaDe = (uid) => `/presenca/${uid}`;
const presenca = { online: true, visto: HORA, naoPerturbe: false };
caso('F2 app: ver a própria presença', 'ALLOW', op('get', A, presencaDe(A)), presenca);
caso('F2 app: amigo vê a bolinha online', 'ALLOW', op('get', A, presencaDe(B)), presenca, [get(`/amizades/${A}_${B}`, { status: 'aceita' })]);
caso('F2 app: amigo vê a bolinha (uid "maior" pedindo)', 'ALLOW', op('get', C, presencaDe(A)), presenca, [get(`/amizades/${A}_${C}`, { status: 'aceita' })]);
caso('F2 app: gravar a própria presença', 'ALLOW', op('update', A, presencaDe(A), { online: false, visto: HORA, naoPerturbe: false }), presenca);
caso('F2 ataque: quem não é amigo acompanha o "visto por último"', 'DENY', op('get', X, presencaDe(A)), presenca, [get(`/amizades/${A}_${X}`, null)]);
caso('F2 ataque: pedido de amizade ainda pendente', 'DENY', op('get', X, presencaDe(A)), presenca, [get(`/amizades/${A}_${X}`, { status: 'pendente' })]);
caso('F2 ataque: sem login', 'DENY', op('get', null, presencaDe(A)), presenca);

// ---------- F3: stories ----------
const story = (expiraEm, autorUid = B) => ({ autorUid, autorNome: 'Bia', texto: 'oi', vistoPor: [], criadoEm: 'antes', expiraEm });
const HORA_MS = 60 * 60 * 1000;
caso('F3 app: visitante vê story ativo (feed aberto)', 'ALLOW', op('list', null, '/stories/S1'), story(T + 5 * HORA_MS));
caso('F3 app: conta logada lista story ativo', 'ALLOW', op('list', A, '/stories/S1'), story(T + 1));
caso('F3 app: story que venceu há 30 min (folga para relógio atrasado)', 'ALLOW', op('list', A, '/stories/S1'), story(T - 30 * 60 * 1000));
caso('F3 app: autor abre o arquivo (story vencido há 10 dias)', 'ALLOW', op('list', B, '/stories/S1'), story(T - 240 * HORA_MS));
caso('F3 app: moderador lê story vencido', 'ALLOW', op('get', X, '/stories/S1'), story(T - 240 * HORA_MS), [exists(`/admins/${X}`, true)]);
caso('F3 app: autor publica story', 'ALLOW', op('create', A, '/stories/S2', story(T + 24 * HORA_MS, A)));
caso('F3 ataque: visitante lista stories vencidos', 'DENY', op('list', null, '/stories/S1'), story(T - 48 * HORA_MS));
caso('F3 ataque: outra conta lê story vencido', 'DENY', op('get', A, '/stories/S1'), story(T - 48 * HORA_MS), [exists(`/admins/${A}`, false)]);
caso('F3 ataque: story vencido há 2 horas (fora da folga)', 'DENY', op('list', A, '/stories/S1'), story(T - 2 * HORA_MS), [exists(`/admins/${A}`, false)]);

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
