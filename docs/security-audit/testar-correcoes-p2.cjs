// Testa no simulador oficial de regras as correções da P2 (F6 XP/conquistas/loja,
// F8 regras de missão, F9 missão nascendo vazia): os fluxos do app têm de passar e os
// ataques, não. Também confere se preços, XP e níveis das regras batem com os do app.
// Uso (na raiz do projeto): node docs/security-audit/testar-correcoes-p2.cjs firestore.rules <projeto>
const fs = require('fs');
const path = require('path');
const [, , arquivoRegras, projeto] = process.argv;
const token = require(process.env.USERPROFILE + '/.config/configstore/firebase-tools.json').tokens.access_token;
const regras = fs.readFileSync(arquivoRegras, 'utf8');
// loja.js e gamificacao.js vêm do projeto em que o comando roda (a raiz do repositório).
const raiz = process.cwd();

// ---------- Tabelas das regras x tabelas do app ----------
const divergencias = [];
const mapaDasRegras = (nomeFuncao) => {
  const corpo = regras.slice(regras.indexOf(`function ${nomeFuncao}(`)).split('}.get(')[0];
  return Object.fromEntries([...corpo.matchAll(/'([a-z-]+)':\s*(\d+)/g)].map((m) => [m[1], Number(m[2])]));
};
const loja = fs.readFileSync(path.join(raiz, 'src/lib/loja.js'), 'utf8');
const gamificacao = fs.readFileSync(path.join(raiz, 'src/lib/gamificacao.js'), 'utf8');
const itensApp = [...loja.matchAll(/\{ id: '([^']+)', categoria: '[^']+', nome: '[^']+', preco: (\d+)(?:, nivel: (\d+))?/g)].map((m) => ({ id: m[1], preco: Number(m[2]), nivel: m[3] ? Number(m[3]) : null }));
const niveisApp = [...gamificacao.matchAll(/\{ min: (\d+), nome:/g)].map((m) => Number(m[1]));
const xpApp = Object.fromEntries([...gamificacao.split('export const XP = {')[1].split('};')[0].matchAll(/(\w+): (\d+)/g)].map((m) => [m[1], Number(m[2])]));
const precos = mapaDasRegras('precoItem');
const minimos = mapaDasRegras('xpMinimoItem');
const xpRegras = mapaDasRegras('xpDaAcao');
if (!itensApp.length) divergencias.push('não achei ITENS_LOJA em loja.js');
for (const item of itensApp) {
  if (precos[item.id] !== item.preco) divergencias.push(`preço de ${item.id}: app ${item.preco}, regras ${precos[item.id]}`);
  const minimo = item.nivel ? niveisApp[item.nivel - 1] : undefined;
  if (minimos[item.id] !== minimo) divergencias.push(`XP mínimo de ${item.id}: app ${minimo}, regras ${minimos[item.id]}`);
}
for (const id of Object.keys(precos)) if (!itensApp.some((i) => i.id === id)) divergencias.push(`item ${id} só existe nas regras`);
const nomesXp = { checkin: 'checkin', criar: 'criarMissao', engajar: 'engajar', concluir: 'concluir', encerrar: 'encerrarMissao', publicar: 'publicar' };
for (const [regra, app] of Object.entries(nomesXp)) {
  if (xpRegras[regra] !== xpApp[app]) divergencias.push(`XP de ${regra}: app ${xpApp[app]}, regras ${xpRegras[regra]}`);
}

// ---------- Casos no simulador ----------
const D = '/databases/(default)/documents';
const A = 'uidA', C = 'uidC', X = 'uidX';
const casos = [];
const caso = (nome, esperado, request, resource = null, functionMocks = []) =>
  casos.push({ nome, esperado, tc: { expectation: esperado, request: { time: '2026-12-09T19:00:00Z', ...request }, ...(resource ? { resource: { data: resource } } : {}), functionMocks } });
const op = (metodo, uid, caminho, data) => ({ ...(uid ? { auth: { uid } } : {}), method: metodo, path: D + caminho, ...(data ? { resource: { data } } : {}) });
const mock = (fn, caminho, value) => ({ function: fn, args: [{ exactValue: D + caminho }], result: { value } });
const get = (c, data) => mock('get', c, { data });
const getAfter = (c, data) => mock('getAfter', c, { data });
const exists = (c, v) => mock('exists', c, v);

// ---------- F6: XP, conquistas e loja ----------
// Perfil de A no dia 09/12/2026 (Brasília), antes do acesso do dia.
const P = {
  nome: 'A', bio: '', anel: 'terra', cidade: '', xp: 300, xpPorPeriodo: { s2026_50: 40, m2026_12: 90 },
  xpGasto: 0, itens: [], engajadas: ['M0'], concluidas: [], aneisConcluidos: [], missoesCriadas: 1, missoesLideradas: 0,
  sequencia: 2, melhorSequencia: 4, ultimoAcesso: '2026-12-08', criadoEm: '2026-11-01T10:00:00.000Z',
};
const per = (d) => ({ s2026_50: 40 + d, m2026_12: 90 + d });
const perfil = (mudancas, base = P) => op('update', A, `/usuarios/${A}`, { ...base, ...mudancas });
const eu = `/usuarios/${A}`;
const M1 = '/missoes/M1', M2 = '/missoes/M2';

caso('F6 app: acesso do dia (+5, foguinho +1)', 'ALLOW', perfil({ xp: 305, xpPorPeriodo: per(5), ultimoAcesso: '2026-12-09', sequencia: 3 }), P);
caso('F6 app: acesso do dia depois de dias sem entrar (foguinho volta a 1)', 'ALLOW', perfil({ xp: 305, xpPorPeriodo: per(5), ultimoAcesso: '2026-12-09', sequencia: 1 }), { ...P, ultimoAcesso: '2026-12-05' });
caso('F6 app: acesso do dia batendo o recorde', 'ALLOW', perfil({ xp: 305, xpPorPeriodo: per(5), ultimoAcesso: '2026-12-09', sequencia: 5, melhorSequencia: 5 }, { ...P, sequencia: 4 }), { ...P, sequencia: 4 });
caso('F6 app: entrar na missão (+10)', 'ALLOW', perfil({ xp: 310, xpPorPeriodo: per(10), engajadas: ['M0', 'M1'] }), P, [get(M1, { participantIds: [] }), getAfter(M1, { participantIds: [A] })]);
caso('F6 app: concluir missão (+50 e anel novo)', 'ALLOW', perfil({ xp: 350, xpPorPeriodo: per(50), concluidas: ['M1'], aneisConcluidos: ['agua'] }), P, [get(M1, { concluidoPor: [] }), getAfter(M1, { concluidoPor: [A], ring: 'agua' })]);
caso('F6 app: registrar missão (+20, marca pendente→creditado)', 'ALLOW', perfil({ xp: 320, xpPorPeriodo: per(20), missoesCriadas: 2, xpDe: 'criar_M2' }), P, [get(M2, { creatorUid: A, xpCriacao: 'pendente' }), getAfter(M2, { creatorUid: A, xpCriacao: 'creditado' })]);
caso('F6 app: encerrar como líder (+30)', 'ALLOW', perfil({ xp: 330, xpPorPeriodo: per(30), missoesLideradas: 1, xpDe: 'encerrar_M2' }), P, [get(M2, { creatorUid: A, xpLideranca: 'pendente' }), getAfter(M2, { creatorUid: A, xpLideranca: 'creditado' })]);
caso('F6 app: publicar no feed (+5, post criado junto)', 'ALLOW', perfil({ xp: 305, xpPorPeriodo: per(5), xpDe: 'publicar_P1' }), P, [exists('/posts/P1', false), getAfter('/posts/P1', { autorUid: A, xpPublicacao: 'creditado' })]);
caso('F6 app: devolver XP (apagar post)', 'ALLOW', perfil({ xp: 295, xpPorPeriodo: per(-5) }), P);
caso('F6 app: comprar item e já usar', 'ALLOW', perfil({ itens: ['moldura-folhas'], xpGasto: 50, molduraEquipada: 'moldura-folhas' }), P);
caso('F6 app: comprar item de nível 4 (com XP para isso)', 'ALLOW', perfil({ itens: ['moldura-ouro'], xpGasto: 600, molduraEquipada: 'moldura-ouro' }, { ...P, xp: 700 }), { ...P, xp: 700 });
caso('F6 app: usar enfeite que já tem', 'ALLOW', perfil({ corNomeEquipada: 'nome-verde' }, { ...P, itens: ['nome-verde'], xpGasto: 40 }), { ...P, itens: ['nome-verde'], xpGasto: 40 });
caso('F6 app: tirar enfeite', 'ALLOW', perfil({ molduraEquipada: null }, { ...P, itens: ['moldura-folhas'], xpGasto: 50 }), { ...P, itens: ['moldura-folhas'], xpGasto: 50, molduraEquipada: 'moldura-folhas' });
caso('F6 app: editar nome e bio', 'ALLOW', perfil({ nome: 'Ana', bio: 'oi', cidade: 'Recife', nomeProvisorio: false }), P);
const perfilNovo = { nome: 'A', nomeProvisorio: false, bio: '', cidade: '', anel: 'terra', avatarId: null, bannerId: null, xp: 5, xpPorPeriodo: { s2026_50: 5, m2026_12: 5 }, missoesCriadas: 0, missoesLideradas: 0, engajadas: [], concluidas: [], aneisConcluidos: [], sequencia: 1, melhorSequencia: 1, ultimoAcesso: '2026-12-09', criadoEm: '2026-12-09T18:59:00.000Z' };
caso('F6 app: criar perfil no 1º acesso (+5)', 'ALLOW', op('create', A, eu, perfilNovo));

caso('F6 ataque: +50 XP sem ação nenhuma (laço do ranking)', 'DENY', perfil({ xp: 350, xpPorPeriodo: per(50) }), P);
caso('F6 ataque: +10 dizendo que entrou, sem entrar na missão', 'DENY', perfil({ xp: 310, xpPorPeriodo: per(10), engajadas: ['M0', 'M1'] }), P, [get(M1, { participantIds: [] }), getAfter(M1, { participantIds: [] })]);
caso('F6 ataque: +10 por missão em que já estava', 'DENY', perfil({ xp: 310, xpPorPeriodo: per(10), engajadas: ['M0', 'M1'] }), P, [get(M1, { participantIds: [A] }), getAfter(M1, { participantIds: [A] })]);
caso('F6 ataque: +50 de conclusão sem concluir', 'DENY', perfil({ xp: 350, xpPorPeriodo: per(50), concluidas: ['M1'] }), P, [get(M1, { concluidoPor: [] }), getAfter(M1, { concluidoPor: [] })]);
caso('F6 ataque: acesso do dia repetido no mesmo dia', 'DENY', perfil({ xp: 310, xpPorPeriodo: per(10), ultimoAcesso: '2026-12-09', sequencia: 4 }, { ...P, xp: 305, ultimoAcesso: '2026-12-09', sequencia: 3 }), { ...P, xp: 305, ultimoAcesso: '2026-12-09', sequencia: 3 });
caso('F6 ataque: acesso com data futura', 'DENY', perfil({ xp: 305, xpPorPeriodo: per(5), ultimoAcesso: '2026-12-12', sequencia: 3 }), P);
caso('F6 ataque: acesso voltando a data para repetir', 'DENY', perfil({ xp: 305, xpPorPeriodo: per(5), ultimoAcesso: '2026-12-09', sequencia: 1 }, { ...P, ultimoAcesso: '2026-12-10' }), { ...P, ultimoAcesso: '2026-12-10' });
caso('F6 ataque: foguinho inflado (sequência 30)', 'DENY', perfil({ xp: 305, xpPorPeriodo: per(5), ultimoAcesso: '2026-12-09', sequencia: 30, melhorSequencia: 30 }), P);
caso('F6 ataque: conquista "Fogo Eterno" sem acessar (melhorSequencia 7)', 'DENY', perfil({ melhorSequencia: 7 }), P);
caso('F6 ataque: conquistas de missões concluídas forjadas', 'DENY', perfil({ concluidas: ['M1', 'M2', 'M3', 'M4', 'M5'] }), P);
caso('F6 ataque: conquista "Poderes Combinados" (5 anéis) forjada', 'DENY', perfil({ aneisConcluidos: ['terra', 'fogo', 'vento', 'agua', 'coracao'] }), P);
caso('F6 ataque: missões criadas +5 de uma vez', 'DENY', perfil({ missoesCriadas: 6 }), P);
caso('F6 ataque: "Líder Nato" sem encerrar (marca não muda)', 'DENY', perfil({ xp: 330, xpPorPeriodo: per(30), missoesLideradas: 1, xpDe: 'encerrar_M2' }), P, [get(M2, { creatorUid: A, xpLideranca: 'pendente' }), getAfter(M2, { creatorUid: A, xpLideranca: 'pendente' })]);
caso('F6 ataque: XP da criação duas vezes pela mesma missão', 'DENY', perfil({ xp: 320, xpPorPeriodo: per(20), missoesCriadas: 2, xpDe: 'criar_M2' }), P, [get(M2, { creatorUid: A, xpCriacao: 'creditado' }), getAfter(M2, { creatorUid: A, xpCriacao: 'creditado' })]);
caso('F6 ataque: XP de criação por missão de outra pessoa', 'DENY', perfil({ xp: 320, xpPorPeriodo: per(20), missoesCriadas: 2, xpDe: 'criar_M2' }), P, [get(M2, { creatorUid: X, xpCriacao: 'pendente' }), getAfter(M2, { creatorUid: X, xpCriacao: 'creditado' })]);
caso('F6 ataque: XP de publicação por post que já existia', 'DENY', perfil({ xp: 305, xpPorPeriodo: per(5), xpDe: 'publicar_P1' }), P, [exists('/posts/P1', true), getAfter('/posts/P1', { autorUid: A, xpPublicacao: 'creditado' })]);
caso('F6 ataque: XP de publicação com post sem a marca', 'DENY', perfil({ xp: 305, xpPorPeriodo: per(5), xpDe: 'publicar_P1' }), P, [exists('/posts/P1', false), getAfter('/posts/P1', { autorUid: A, xpPublicacao: 'sem' })]);
caso('F6 ataque: lista de missões com item repetido', 'DENY', perfil({ xp: 310, xpPorPeriodo: per(10), engajadas: ['M0', 'M1', 'M1'] }), P, [get(M1, { participantIds: [] }), getAfter(M1, { participantIds: [A] })]);
caso('F6 ataque: ranking semanal sem ganhar XP', 'DENY', perfil({ xpPorPeriodo: { s2026_50: 99999, m2026_12: 90 } }), P);
caso('F6 ataque: período sobe mais que a ação rendeu', 'DENY', perfil({ xp: 305, xpPorPeriodo: per(50), ultimoAcesso: '2026-12-09', sequencia: 3 }), P);
caso('F6 ataque: item da loja sem gastar XP', 'DENY', perfil({ itens: ['moldura-ouro'], molduraEquipada: 'moldura-ouro' }), P);
caso('F6 ataque: item da loja pagando menos', 'DENY', perfil({ itens: ['moldura-aurora'], xpGasto: 10 }), P);
caso('F6 ataque: item que não existe na loja', 'DENY', perfil({ itens: ['moldura-hack'], xpGasto: 1 }), P);
caso('F6 ataque: comprar sem saldo', 'DENY', perfil({ itens: ['moldura-ouro'], xpGasto: 600 }), P);
caso('F6 ataque: dois itens pelo preço de um', 'DENY', perfil({ itens: ['nome-verde', 'nome-azul'], xpGasto: 40 }), P);
caso('F6 ataque: devolver XP gasto (saldo de volta)', 'DENY', perfil({ xpGasto: 0 }, { ...P, itens: ['nome-verde'], xpGasto: 40 }), { ...P, itens: ['nome-verde'], xpGasto: 40 });
caso('F6 ataque: usar enfeite que não comprou', 'DENY', perfil({ bannerEquipado: 'banner-aurora' }), P);
caso('F6 ataque: mudar a data de cadastro (selo de verificado)', 'DENY', perfil({ criadoEm: '2020-01-01T00:00:00.000Z' }), P);
caso('F6 ataque: perfil já nascendo com XP e conquistas', 'DENY', op('create', A, eu, { ...perfilNovo, xp: 5000, concluidas: ['M1', 'M2', 'M3'] }));
caso('F6 ataque: perfil nascendo com cadastro antigo', 'DENY', op('create', A, eu, { ...perfilNovo, criadoEm: '2025-01-01T00:00:00.000Z' }));
caso('F6 ataque: perfil nascendo com item da loja', 'DENY', op('create', A, eu, { ...perfilNovo, itens: ['moldura-ouro'], molduraEquipada: 'moldura-ouro' }));

// ---------- F8/F9: missões ----------
const MB = { creatorUid: C, title: 'Limpar o rio', status: 'Análise', acesso: 'aberta', ring: 'agua', prazo: '2026-12-20', participantIds: [X], participants: 1, concluidoPor: [], comprovacoes: {}, pedidos: [], aprovados: [], xpCriacao: 'creditado' };
const missaoNova = { lat: null, lng: null, title: 'Limpar o rio', description: 'Lixo na margem', ring: 'agua', acesso: 'aberta', location: 'Recife', reporterName: 'A', prazo: '2026-12-20', capaId: null, creatorUid: A, creatorName: 'A', status: 'Análise', participants: 0, participantIds: [], concluidoPor: [], pedidos: [], aprovados: [], createdAt: '2026-12-09T18:00:00.000Z', xpCriacao: 'pendente' };
const mUp = (uid, mudancas, base = MB) => op('update', uid, M1, { ...base, ...mudancas });
const perfilC = { nome: 'C', xp: 100, missoesCriadas: 2, missoesLideradas: 1, xpPorPeriodo: { s2026_50: 60, m2026_12: 90 } };

caso('F9 app: registrar missão (nasce vazia, XP pendente)', 'ALLOW', op('create', A, '/missoes/M9', missaoNova));
caso('F8 app: entrar em missão aberta', 'ALLOW', mUp(A, { participantIds: [X, A], participants: 2 }), MB);
caso('F8 app: entrar no último dia do prazo', 'ALLOW', mUp(A, { participantIds: [X, A], participants: 2 }, { ...MB, prazo: '2026-12-09' }), { ...MB, prazo: '2026-12-09' });
caso('F8 app: entrar em missão sem prazo', 'ALLOW', mUp(A, { participantIds: [X, A], participants: 2 }, { ...MB, prazo: null }), { ...MB, prazo: null });
caso('F8 app: concluir com a própria foto', 'ALLOW', mUp(X, { concluidoPor: [X], comprovacoes: { [X]: { imagemId: 'img1', em: 'agora' } } }), MB, [get('/imagens/img1', { donoUid: X })]);
caso('F8 app: líder encerra (XP do líder pendente)', 'ALLOW', mUp(C, { status: 'Concluída', encerradaEm: 'agora', xpLideranca: 'pendente' }), MB);
caso('F8 app: líder encerra (app antigo, sem marca)', 'ALLOW', mUp(C, { status: 'Concluída', encerradaEm: 'agora' }), MB);
caso('F8 app: XP da criação vira "creditado"', 'ALLOW', mUp(C, { xpCriacao: 'creditado' }, { ...MB, xpCriacao: 'pendente' }), { ...MB, xpCriacao: 'pendente' });
caso('F8 app: devolver XP da criação antes de apagar', 'ALLOW', mUp(C, { xpCriacao: 'devolvido' }), MB, [get(`/usuarios/${C}`, perfilC), getAfter(`/usuarios/${C}`, { ...perfilC, xp: 80, missoesCriadas: 1, xpPorPeriodo: { s2026_50: 40, m2026_12: 70 } })]);
caso('F8 app: devolver criação e liderança juntas (-50)', 'ALLOW', mUp(C, { xpCriacao: 'devolvido', xpLideranca: 'devolvido' }, { ...MB, status: 'Concluída', xpLideranca: 'creditado' }), { ...MB, status: 'Concluída', xpLideranca: 'creditado' }, [get(`/usuarios/${C}`, perfilC), getAfter(`/usuarios/${C}`, { ...perfilC, xp: 50, missoesCriadas: 1, missoesLideradas: 0, xpPorPeriodo: { s2026_50: 10, m2026_12: 40 } })]);
caso('F8 app: líder aprova pedido', 'ALLOW', mUp(C, { pedidos: [], aprovados: [A] }, { ...MB, acesso: 'aprovacao', pedidos: [A] }), { ...MB, acesso: 'aprovacao', pedidos: [A] });
caso('F8 app: pedir para entrar', 'ALLOW', mUp(A, { pedidos: [A] }, { ...MB, acesso: 'aprovacao' }), { ...MB, acesso: 'aprovacao' });
caso('F8 app: líder edita o texto', 'ALLOW', mUp(C, { title: 'Novo título', description: 'novo', atualizadoEm: 'agora' }), MB);
caso('F8 app: apagar missão com XP já devolvido', 'ALLOW', op('delete', C, M1), { ...MB, xpCriacao: 'devolvido' });
caso('F8 app: apagar missão antiga (sem marcas)', 'ALLOW', op('delete', C, M1), { creatorUid: C, status: 'Concluída', participantIds: [] });

caso('F9 ataque: missão nascendo com outra pessoa inscrita', 'DENY', op('create', A, '/missoes/M9', { ...missaoNova, participantIds: [X], participants: 1 }));
caso('F9 ataque: missão nascendo com aprovados e concluídos', 'DENY', op('create', A, '/missoes/M9', { ...missaoNova, aprovados: [X], concluidoPor: [X] }));
caso('F9 ataque: missão nascendo já encerrada', 'DENY', op('create', A, '/missoes/M9', { ...missaoNova, status: 'Concluída' }));
caso('F9 ataque: missão nascendo com XP já creditado', 'DENY', op('create', A, '/missoes/M9', { ...missaoNova, xpCriacao: 'creditado' }));
caso('F9 ataque: dono coloca outra pessoa como membro depois', 'DENY', mUp(C, { participantIds: [X, A], participants: 2 }), MB);
caso('F8 ataque: entrar em missão encerrada', 'DENY', mUp(A, { participantIds: [X, A], participants: 2 }, { ...MB, status: 'Concluída' }), { ...MB, status: 'Concluída' });
caso('F8 ataque: entrar depois do prazo', 'DENY', mUp(A, { participantIds: [X, A], participants: 2 }, { ...MB, prazo: '2026-12-07' }), { ...MB, prazo: '2026-12-07' });
caso('F8 ataque: criador entra na própria missão', 'DENY', mUp(C, { participantIds: [X, C], participants: 2 }), MB);
caso('F8 ataque: concluir sem foto', 'DENY', mUp(X, { concluidoPor: [X] }), MB);
caso('F8 ataque: concluir com foto de outra pessoa', 'DENY', mUp(X, { concluidoPor: [X], comprovacoes: { [X]: { imagemId: 'img1', em: 'agora' } } }), MB, [get('/imagens/img1', { donoUid: C })]);
caso('F8 ataque: trocar a foto depois de concluir', 'DENY', mUp(X, { comprovacoes: { [X]: { imagemId: 'img2', em: 'agora' } } }, { ...MB, concluidoPor: [X], comprovacoes: { [X]: { imagemId: 'img1', em: 'x' } } }), { ...MB, concluidoPor: [X], comprovacoes: { [X]: { imagemId: 'img1', em: 'x' } } });
caso('F8 ataque: reabrir missão encerrada', 'DENY', mUp(C, { status: 'Análise' }, { ...MB, status: 'Concluída' }), { ...MB, status: 'Concluída' });
caso('F8 ataque: encerrar de novo para ganhar outra vez', 'DENY', mUp(C, { xpLideranca: 'pendente' }, { ...MB, status: 'Concluída', xpLideranca: 'creditado' }), { ...MB, status: 'Concluída', xpLideranca: 'creditado' });
caso('F8 ataque: marcar XP de líder sem encerrar', 'DENY', mUp(C, { xpLideranca: 'pendente' }), MB);
caso('F8 ataque: marcar "devolvido" sem descontar do perfil', 'DENY', mUp(C, { xpCriacao: 'devolvido' }), MB, [get(`/usuarios/${C}`, perfilC), getAfter(`/usuarios/${C}`, perfilC)]);
caso('F8 ataque: devolver só parte do XP (criação + liderança)', 'DENY', mUp(C, { xpCriacao: 'devolvido', xpLideranca: 'devolvido' }, { ...MB, status: 'Concluída', xpLideranca: 'creditado' }), { ...MB, status: 'Concluída', xpLideranca: 'creditado' }, [get(`/usuarios/${C}`, perfilC), getAfter(`/usuarios/${C}`, { ...perfilC, xp: 80, missoesCriadas: 1, missoesLideradas: 0, xpPorPeriodo: { s2026_50: 40, m2026_12: 70 } })]);
caso('F8 ataque: apagar missão sem devolver o XP (laço criar/apagar)', 'DENY', op('delete', C, M1), MB);
caso('F8 ataque: líder aprova quem não pediu', 'DENY', mUp(C, { aprovados: [A] }, { ...MB, acesso: 'aprovacao' }), { ...MB, acesso: 'aprovacao' });

// ---------- Posts: XP de publicação ----------
const postNovo = { autorUid: A, autorNome: 'A', texto: 'oi', hashtags: [], mencoes: [], imagemId: null, midias: [], midia: null, figurinha: null, gif: null, curtidas: [], totalCurtidas: 0, totalComentarios: 0, visualizadoPor: [], criadoEm: 'agora', xpPublicacao: 'creditado' };
caso('F6 app: criar post já marcado "creditado"', 'ALLOW', op('create', A, '/posts/P1', postNovo));
caso('F6 app: autor apaga post devolvendo o XP', 'ALLOW', op('delete', A, '/posts/P1'), postNovo, [get(eu, P), getAfter(eu, { ...P, xp: 295, xpPorPeriodo: per(-5) })]);
caso('F6 app: autor apaga post antigo (sem marca)', 'ALLOW', op('delete', A, '/posts/P1'), { ...postNovo, xpPublicacao: null });
caso('F6 app: moderador apaga post (sem mexer no XP do autor)', 'ALLOW', op('delete', X, '/posts/P1'), postNovo, [exists(`/admins/${X}`, true)]);
caso('F6 ataque: apagar post sem devolver o XP (laço publicar/apagar)', 'DENY', op('delete', A, '/posts/P1'), postNovo, [get(eu, P), getAfter(eu, P), exists(`/admins/${A}`, false)]);
caso('F6 ataque: post com marca de XP inválida', 'DENY', op('create', A, '/posts/P1', { ...postNovo, xpPublicacao: 'devolvido' }));

(async () => {
  if (divergencias.length) {
    console.log('TABELAS DIVERGENTES ENTRE REGRAS E APP:\n- ' + divergencias.join('\n- '));
  } else {
    console.log(`Tabelas conferidas: ${itensApp.length} itens da loja, ${Object.keys(nomesXp).length} valores de XP e os níveis batem com o app.\n`);
  }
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
  process.exit(falhas || divergencias.length ? 1 : 0);
})();
