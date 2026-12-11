// Testa no simulador de regras o painel de novidades do Início: qualquer um lê as novidades
// (inclusive sem login), a lista precisa de limite e ninguém grava pelo app, nem moderador.
// Uso (na raiz do projeto): node docs/security-audit/testar-novidades.cjs firestore.rules <projeto>
const fs = require('fs');
const [, , arquivoRegras, projeto] = process.argv;
const token = require(process.env.USERPROFILE + '/.config/configstore/firebase-tools.json').tokens.access_token;
const regras = fs.readFileSync(arquivoRegras, 'utf8');

const D = '/databases/(default)/documents';
const A = 'uidA', ADM = 'uidAdmin';
const HORA = '2026-12-11T12:00:00Z';
const casos = [];
const caso = (nome, esperado, request, resource = null, functionMocks = []) =>
  casos.push({ nome, esperado, tc: { expectation: esperado, request: { time: HORA, ...request }, ...(resource ? { resource: { data: resource } } : {}), functionMocks } });
const op = (metodo, uid, caminho, data, extra = {}) => ({ ...(uid ? { auth: { uid } } : {}), method: metodo, path: D + caminho, ...(data ? { resource: { data } } : {}), ...extra });
const ehAdmin = (uid) => ({ function: 'exists', args: [{ exactValue: `${D}/admins/${uid}` }], result: { value: true } });

const novidade = { versao: '1.6.0', titulo: 'Painel de novidades', data: '2026-12-11T12:30:00Z', itens: [{ emoji: '📰', texto: 'Painel de novidades.' }] };

caso('app: visitante sem login abre uma novidade', 'ALLOW', op('get', null, '/novidades/1.6.0'), novidade);
caso('app: protetor logado abre uma novidade', 'ALLOW', op('get', A, '/novidades/1.6.0'), novidade);
caso('app: lista do painel (limite 20) sem login', 'ALLOW', op('list', null, '/novidades/1.6.0', null, { query: { limit: 20 } }), novidade);
caso('app: lista do painel (limite 20) logado', 'ALLOW', op('list', A, '/novidades/1.6.0', null, { query: { limit: 20 } }), novidade);
caso('ataque: baixar a coleção inteira sem limite', 'DENY', op('list', null, '/novidades/1.6.0'), novidade);
caso('ataque: lista com limite enorme', 'DENY', op('list', A, '/novidades/1.6.0', null, { query: { limit: 5000 } }), novidade);
caso('ataque: protetor cria novidade falsa', 'DENY', op('create', A, '/novidades/9.9.9', { ...novidade, versao: '9.9.9', titulo: 'Ganhe XP grátis' }));
caso('ataque: visitante cria novidade', 'DENY', op('create', null, '/novidades/9.9.9', { ...novidade, versao: '9.9.9' }));
caso('ataque: protetor edita novidade publicada', 'DENY', op('update', A, '/novidades/1.6.0', { ...novidade, titulo: 'Clique neste link' }), novidade);
caso('ataque: protetor apaga novidade', 'DENY', op('delete', A, '/novidades/1.6.0'), novidade);
caso('moderador também não grava pelo app (só o script da equipe)', 'DENY', op('create', ADM, '/novidades/9.9.9', { ...novidade, versao: '9.9.9' }), null, [ehAdmin(ADM)]);
caso('moderador não apaga pelo app', 'DENY', op('delete', ADM, '/novidades/1.6.0'), novidade, [ehAdmin(ADM)]);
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
