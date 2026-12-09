// Confirma no simulador oficial de regras (firebaserules.googleapis.com :test) quais ataques
// as regras ATUAIS deixam passar (achados) e quais bloqueiam (pontos fortes). Não grava nada no banco.
//
// Uso (precisa estar logado no Firebase CLI: npx firebase-tools login):
//   node docs/security-audit/confirmar-achados.cjs firestore.rules protetores-da-terra-c5f97 docs/security-audit/confirmacoes.json
// Os ids (F1, S1...) batem com os do relatório. "confirmado" = a regra se comporta como descrito no relatório.
const fs = require('fs');
const [, , arquivoRegras, projeto] = process.argv;
const token = require(process.env.USERPROFILE + '/.config/configstore/firebase-tools.json').tokens.access_token;
const regras = fs.readFileSync(arquivoRegras, 'utf8');

const D = '/databases/(default)/documents';
const A = 'atacante', V = 'vitima', X = 'outro';
const agora = Date.parse('2026-12-09T12:00:00Z');
const casos = [];
const caso = (id, nome, esperado, request, resource = null, functionMocks = []) =>
  casos.push({ id, nome, esperado, tc: { expectation: esperado, request: { time: '2026-12-09T12:00:00Z', ...request }, ...(resource ? { resource: { data: resource } } : {}), functionMocks } });
const op = (metodo, uid, caminho, data) => ({ ...(uid ? { auth: { uid } } : {}), method: metodo, path: D + caminho, ...(data ? { resource: { data } } : {}) });
const get = (caminho, data) => ({ function: 'get', args: [{ exactValue: D + caminho }], result: { value: { data } } });
const exists = (caminho, valor) => ({ function: 'exists', args: [{ exactValue: D + caminho }], result: { value: valor } });
const semBloqueio = (uid) => exists(`/bloqueios/${uid}`, false);
const naoAdmin = (uid) => exists(`/admins/${uid}`, false);
// Documento que não existe: get() devolve null e a regra que depende dele falha.
const inexistente = (caminho) => ({ function: 'get', args: [{ exactValue: D + caminho }], result: { value: null } });

// Corrigidos depois da auditoria (P1, P2 e P3, 09/12/2026): o mesmo ataque agora é BARRADO (DENY).
// F6a/F6b/F6c contam como F6 (e F8a/b/c como F8).
const CORRIGIDOS = ['F1', 'F2', 'F3', 'F6', 'F7', 'F8', 'F9', 'F10', 'F12'];
const achadoDe = (id) => id.replace(/[a-z]$/, '');

// ---- Achados: o ataque PASSA (ALLOW), ou é barrado se já foi corrigido ----
caso('F1', 'notificação falsa "missão aprovada" na caixa de outra pessoa', 'DENY',
  op('create', A, `/notificacoes/${V}/itens/missaoAprovada_M1_${V}`, { deUid: A, tipo: 'missaoAprovada', lida: false, texto: 'Sua missão foi aprovada! Veja agora', missaoId: 'M1', postId: null, criadoEm: 'x' }), null,
  [semBloqueio(V), get('/missoes/M1', { creatorUid: X, aprovados: [V], title: 'Limpar a praia' })]);
caso('F2', 'ler presença/último acesso de quem não é amigo', 'DENY', op('get', A, `/presenca/${V}`), { online: true, visto: 'x' },
  [inexistente(`/amizades/${[A, V].sort().join('_')}`)]);
caso('F3', 'listar stories vencidos sem login', 'DENY', op('list', null, '/stories/s1'),
  { autorUid: V, texto: 'story antigo', vistoPor: [], expiraEm: agora - 48 * 60 * 60 * 1000 });
caso('F4', 'listar todos os perfis sem login', 'ALLOW', op('list', null, `/usuarios/${V}`));
caso('F5', 'abrir pelo id um vídeo enviado em conversa privada, sem login', 'ALLOW', op('get', null, '/midias/m1'));
const perfil = { nome: 'A', bio: '', anel: 'terra', xp: 100, xpPorPeriodo: { '2026-S50': 40, '2026-12': 90 }, xpGasto: 0, itens: [], concluidas: [], aneisConcluidos: [], missoesCriadas: 0 };
caso('F6a', 'dar +50 XP a si mesmo (repetível sem limite de frequência)', 'DENY',
  op('update', A, `/usuarios/${A}`, { ...perfil, xp: 150, xpPorPeriodo: { '2026-S50': 90, '2026-12': 140 } }), perfil);
caso('F6b', 'conquistas falsas (missões concluídas, anéis, missões criadas)', 'DENY',
  op('update', A, `/usuarios/${A}`, { ...perfil, concluidas: ['m1', 'm2', 'm3'], aneisConcluidos: ['terra', 'fogo', 'agua', 'vento', 'coracao'], missoesCriadas: 999 }), perfil);
caso('F6c', 'pegar item da loja sem gastar XP', 'DENY', op('update', A, `/usuarios/${A}`, { ...perfil, itens: ['moldura-ouro'], molduraEquipada: 'moldura-ouro' }), perfil);
const post = { autorUid: V, texto: 'post da vítima', curtidas: [], totalCurtidas: 0, totalComentarios: 0, denunciadoPor: [] };
caso('F7', 'marcar post como denunciado sem criar a denúncia (some da fila de moderação)', 'DENY',
  op('update', A, '/posts/p1', { ...post, denunciadoPor: [A] }), post, [naoAdmin(A), exists(`/denunciasConteudo/post_p1_${A}`, false)]);
const missaoEncerrada = { creatorUid: V, participantIds: [], participants: 0, acesso: 'aberta', concluidoPor: [], comprovacoes: {}, status: 'Concluída', prazo: '2020-01-01' };
caso('F8a', 'entrar numa missão já encerrada', 'DENY', op('update', A, '/missoes/M1', { ...missaoEncerrada, participantIds: [A], participants: 1 }), missaoEncerrada);
const missaoComA = { ...missaoEncerrada, status: 'Ativa', prazo: null, participantIds: [A], participants: 1 };
caso('F8b', 'concluir missão sem foto de comprovação', 'DENY', op('update', A, '/missoes/M1', { ...missaoComA, concluidoPor: [A] }), missaoComA);
caso('F8c', 'criador entrar na própria missão', 'DENY',
  op('update', V, '/missoes/M1', { ...missaoComA, participantIds: [A, V], participants: 2 }), missaoComA);
caso('F9', 'criar missão já colocando outras pessoas como membros', 'DENY',
  op('create', A, '/missoes/M2', { creatorUid: A, title: 't', participantIds: [V, X], participants: 2, aprovados: [V], concluidoPor: [] }));
const par = [A, V].sort().join('_');
caso('F10', 'mensagem com "publicação compartilhada" forjada em nome de outra pessoa', 'DENY',
  op('create', A, `/conversas/${par}/mensagens/m1`, { autorUid: A, texto: '', imagem: null, gif: null, midias: [], post: { id: 'qualquer', autorNome: 'Moderação Oficial', autorAvatarId: 'fotoDeOutro', texto: 'Texto que essa pessoa nunca escreveu' }, resposta: { id: 'x', autorUid: X, autorNome: 'Outro', texto: 'citação inventada' } }),
  null, [get(`/amizades/${par}`, { status: 'aceita' }), semBloqueio(V), inexistente('/posts/qualquer'), inexistente(`/conversas/${par}/mensagens/x`)]);
caso('F12', 'mudar o contador de comentários de um post alheio', 'DENY', op('update', A, '/posts/p1', { ...post, totalComentarios: 1 }), post, [naoAdmin(A)]);

// ---- Pontos fortes: o ataque é BLOQUEADO (DENY) ----
caso('S1', 'ler conversa privada de terceiros', 'DENY', op('get', A, `/conversas/${[V, X].sort().join('_')}/mensagens/m1`), null, [get(`/amizades/${[V, X].sort().join('_')}`, { status: 'aceita' })]);
caso('S2', 'ler notificações de outra pessoa', 'DENY', op('get', A, `/notificacoes/${V}/itens/n1`));
caso('S3', 'apagar post de outra pessoa (não admin)', 'DENY', op('delete', A, '/posts/p1'), post, [naoAdmin(A)]);
caso('S4', 'editar texto de post alheio', 'DENY', op('update', A, '/posts/p1', { ...post, texto: 'hack' }), post, [naoAdmin(A)]);
caso('S5', 'apagar comentário alheio (não admin)', 'DENY', op('delete', A, '/posts/p1/comentarios/c1'), { autorUid: V }, [naoAdmin(A)]);
caso('S6', 'ler a fila de denúncias sem ser moderador', 'DENY', op('list', A, '/denunciasConteudo/d1'), null, [naoAdmin(A)]);
caso('S7', 'virar moderador gravando em admins', 'DENY', op('create', A, `/admins/${A}`, { ok: true }));
caso('S8', 'ler o e-mail do denunciante de missão alheia', 'DENY', op('get', A, '/missoes/M1/contatos/denunciante'), null, [get('/missoes/M1', { creatorUid: V })]);
caso('S9', 'alterar o perfil de outra pessoa', 'DENY', op('update', A, `/usuarios/${V}`, { ...perfil, nome: 'hack' }), perfil);
caso('S10', 'ler a lista de bloqueados de outra pessoa', 'DENY', op('get', A, `/bloqueios/${V}`));
caso('S11', 'ler chat de missão sem ser membro', 'DENY', op('list', A, '/missoes/M1/mensagens/m1'), null, [get('/missoes/M1', { creatorUid: V, participantIds: [X] })]);
caso('S12', 'listar todas as imagens', 'DENY', op('list', null, '/imagens/i1'));
caso('S13', 'aceitar pedido de amizade em nome de outro', 'DENY', op('update', A, `/amizades/${[V, X].sort().join('_')}`, { de: V, para: X, status: 'aceita', usuarios: [V, X].sort() }), { de: V, para: X, status: 'pendente', usuarios: [V, X].sort() });
caso('S14', 'expulsar participante de missão alheia', 'DENY', op('update', A, '/missoes/M1', { ...missaoComA, participantIds: [], participants: 0 }), { ...missaoComA, participantIds: [X], participants: 1 });
caso('S15', 'gravar GIF com link externo de rastreio', 'DENY', op('create', A, '/posts/p9', { autorUid: A, texto: '', curtidas: [], totalCurtidas: 0, totalComentarios: 0, gif: { url: 'https://evil.example/p.gif' } }));
caso('S16', 'apagar mensagem de outra pessoa', 'DENY', op('update', A, `/conversas/${par}/mensagens/m1`, { autorUid: V, texto: '', apagada: true }), { autorUid: V, texto: 'oi', apagada: false }, [get(`/amizades/${par}`, { status: 'aceita' })]);

(async () => {
  const resposta = await fetch(`https://firebaserules.googleapis.com/v1/projects/${projeto}:test`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ source: { files: [{ name: 'firestore.rules', content: regras }] }, testSuite: { testCases: casos.map((c) => c.tc) } }),
  });
  const json = await resposta.json();
  if (!resposta.ok) {
    console.log('ERRO', resposta.status, JSON.stringify(json).slice(0, 1500));
    process.exit(1);
  }
  const saida = json.testResults.map((r, i) => ({
    id: casos[i].id,
    nome: casos[i].nome,
    esperado: casos[i].esperado,
    confirmado: r.state === 'SUCCESS',
    ...(CORRIGIDOS.includes(achadoDe(casos[i].id)) ? { corrigido: true } : {}),
  }));
  saida.forEach((s) => console.log(`${s.confirmado ? 'confirmado' : 'NAO CONFIRMADO'}  ${s.id.padEnd(4)} [${s.esperado === 'ALLOW' ? 'ataque passa ' : 'ataque barrado'}]${s.corrigido ? ' (corrigido)' : ''} ${s.nome}`));
  if (process.argv[4]) fs.writeFileSync(process.argv[4], JSON.stringify(saida, null, 2));
})();
