// Testa no simulador de regras os stories com filtro, texto posicionado e música do Deezer.
// Uso (na raiz do projeto): node docs/security-audit/testar-stories.cjs firestore.rules <projeto>
const fs = require('fs');
const [, , arquivoRegras, projeto] = process.argv;
const token = require(process.env.USERPROFILE + '/.config/configstore/firebase-tools.json').tokens.access_token;
const regras = fs.readFileSync(arquivoRegras, 'utf8');

const D = '/databases/(default)/documents';
const A = 'uidA';
const HORA = '2026-12-11T12:00:00Z';
const T = Date.parse(HORA);
const casos = [];
const caso = (nome, esperado, request, resource = null, functionMocks = []) =>
  casos.push({ nome, esperado, tc: { expectation: esperado, request: { time: HORA, ...request }, ...(resource ? { resource: { data: resource } } : {}), functionMocks } });
const op = (metodo, uid, caminho, data) => ({ ...(uid ? { auth: { uid } } : {}), method: metodo, path: D + caminho, ...(data ? { resource: { data } } : {}) });

const musica = { id: 3128096, titulo: 'Yellow', artista: 'Coldplay', capa: 'https://cdn-images.dzcdn.net/images/cover/a1daba932b0a93ef42df76700e88dcbf/250x250-000000-80-0-0.jpg', duracao: 266 };
// Como o app antigo (APK sem atualizar) publica:
const antigo = { autorUid: A, autorNome: 'Ana', autorAnel: 'terra', autorAvatarId: null, imagemId: 'img1', texto: 'oi', fundo: 0, vistoPor: [], criadoEm: HORA, expiraEm: T + 24 * 3600 * 1000 };
// Como o app novo publica:
const novo = (extra = {}) => ({ ...antigo, textoEstilo: 0, textoCor: 2, textoPos: { x: 50, y: 78 }, musica, musicaPos: { x: 50, y: 30 }, ...extra });
const criar = (dados, uid = A) => op('create', uid, '/stories/S1', dados);

caso('app: story novo com foto, texto e música', 'ALLOW', criar(novo()));
caso('app: story só com música (sem foto nem texto)', 'ALLOW', criar(novo({ imagemId: null, texto: '' })));
caso('app: story novo sem música', 'ALLOW', criar(novo({ musica: null, musicaPos: null })));
caso('app: texto no canto (posição 0 e 100)', 'ALLOW', criar(novo({ textoPos: { x: 0, y: 100 } })));
caso('app antigo (APK sem atualizar) continua publicando', 'ALLOW', criar(antigo));
caso('ataque: capa da música de outro site', 'DENY', criar(novo({ musica: { ...musica, capa: 'https://evil.example/pixel.jpg' } })));
caso('ataque: link de áudio de fora na música', 'DENY', criar(novo({ musica: { ...musica, previa: 'https://evil.example/a.mp3' } })));
caso('ataque: posição fora da tela', 'DENY', criar(novo({ textoPos: { x: 50, y: 900 } })));
caso('ataque: posição com campo extra', 'DENY', criar(novo({ musicaPos: { x: 1, y: 1, link: 'x' } })));
caso('ataque: estilo de texto inexistente', 'DENY', criar(novo({ textoEstilo: 9 })));
caso('ataque: cor como texto (CSS injetado)', 'DENY', criar(novo({ textoCor: 'red;background:url(x)' })));
caso('ataque: campo estranho no story', 'DENY', criar(novo({ linkExterno: 'https://evil.example' })));
caso('ataque: já nasce com reações', 'DENY', criar(novo({ reacoes: { uidB: '❤️' } })));
caso('ataque: story em nome de outra pessoa', 'DENY', criar(novo({ autorUid: 'uidB' })));
caso('ataque: trocar a música depois de publicar', 'DENY', op('update', A, '/stories/S1', { ...novo(), musica: { ...musica, titulo: 'Outra' } }), novo());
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
