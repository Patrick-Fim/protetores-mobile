// Dados da auditoria de segurança (fonte única do relatório em PDF).
// Edite aqui e rode: node docs/security-audit/gerar-relatorio.mjs

export const meta = {
  projeto: 'Protetores da Terra (protetores-mobile)',
  data: '09/12/2026',
  commit: '499ac81',
  repositorio: 'github.com/Patrick-Fim/protetores-mobile (branch master)',
  site: 'protetoresdaterra.web.app e protetores-da-terra-c5f97.web.app',
};

export const SEVERIDADES = [
  { id: 'critica', rotulo: 'Crítica', cor: '#B91C1C' },
  { id: 'alta', rotulo: 'Alta', cor: '#EA580C' },
  { id: 'media', rotulo: 'Média', cor: '#D97706' },
  { id: 'baixa', rotulo: 'Baixa', cor: '#2563EB' },
  { id: 'info', rotulo: 'Informativa', cor: '#64748B' },
];
export const COR_FORTE = '#059669';

export const stack = [
  ['Linguagem', 'JavaScript/JSX (React 19); TypeScript só em configs e testes e2e'],
  ['Frontend', 'Ionic React 9 + React Router, Vite 8 (rolldown), Tailwind CSS 4'],
  ['Mobile', 'Capacitor 8 (Android): o mesmo build web empacotado no APK'],
  ['Backend', 'Nenhum servidor próprio: o navegador fala direto com o Firebase'],
  ['Banco / "ORM"', 'Cloud Firestore via SDK web (firebase/firestore) e um cliente REST próprio (src/lib/firestoreRest.js)'],
  ['Autenticação', 'Firebase Authentication (e-mail e senha)'],
  ['Autorização', 'Firestore Security Rules (firestore.rules): é o único "servidor" que decide o que cada pessoa lê e grava'],
  ['Deploy', 'Firebase Hosting (2 sites) via firebase.json; sem Docker, CI, Helm ou Terraform no repositório'],
];

export const CATEGORIAS = [
  {
    id: 1,
    nome: 'Banco sem tranca',
    mapeamento:
      'Sem Supabase/RLS nem API própria: o isolamento é feito pelas Firestore Security Rules, com filtro por dono (request.auth.uid == uid do caminho ou do campo autorUid/donoUid/creatorUid) e por vínculo (amizade aceita, membro da missão, anel do time). Auditado cada bloco match de firestore.rules quanto a leitura (get/list) e escrita na área de outra pessoa.',
  },
  {
    id: 2,
    nome: 'Permissão definida no navegador',
    mapeamento:
      'Cruzados os gates do front (useEhAdmin, "meu", regras de negócio em src/lib) com a regra equivalente. Como não há backend, toda validação feita só em JavaScript pode ser pulada chamando o Firestore direto (SDK ou REST) com o token da própria conta.',
  },
  {
    id: 3,
    nome: 'IDOR',
    mapeamento:
      'Não há rotas HTTP próprias: o equivalente são os documentos endereçados por id (posts/{id}, missoes/{id}, conversas/{par}/mensagens/{id}...). Verificado, para cada coleção, se get/update/delete por id exige posse, e se campos que apontam para objetos de terceiros (ids de post, mensagem, usuário) são conferidos.',
  },
  {
    id: 4,
    nome: 'Chaves expostas',
    mapeamento:
      'Busca por padrões de segredo (chaves Google/AWS/GitHub/OpenAI, chaves privadas, senhas, .env, keystores, service accounts) nos arquivos versionados, nos 75 commits do histórico git, no bundle publicado e nos testes e2e. Não há docker-compose, charts nem CI para checar defaults.',
  },
  {
    id: 5,
    nome: 'Inputs sem tratamento (XSS)',
    mapeamento:
      'Busca por innerHTML, dangerouslySetInnerHTML, insertAdjacentHTML, eval, new Function, HTML do Leaflet (bindTooltip/divIcon), markdown e URLs controladas por usuário em href/src. Não há backend, e-mails ou templates de servidor: essa parte não se aplica. Também conferida a política de segurança (CSP) do site.',
  },
];

// Cada achado foi confirmado no código e, quando envolve as regras, no simulador oficial
// de regras do Firebase (script confirmar-achados.cjs, ids iguais).
export const achados = [
  {
    id: 'F1', cat: 1, sev: 'media',
    correcao: {
      local: 'firestore.rules:623-733 · src/lib/notificacoes.js:35-61 · src/lib/feed.js:36-40 · 333-339',
      texto: 'Cada aviso agora tem id fixo (um por ação) e só nasce de uma ação real, conferida no banco: a curtida está no post, o comentário existe e é de quem avisa, o pedido de amizade está pendente, quem aprova é o líder da missão etc. (avisoDeAcaoReal). O texto tem de ser o do próprio conteúdo e campos extras são recusados. Validado no simulador: 13 fluxos do app passam e 13 ataques são barrados.',
    },
    titulo: 'Qualquer conta grava notificações na caixa de qualquer pessoa, sem limite e com conteúdo inventado',
    local: 'firestore.rules:316-321',
    trecho: `allow create: if logado() && request.auth.uid != uid
  && !bloqueadoPor(uid)
  && request.resource.data.deUid == request.auth.uid
  && request.resource.data.tipo in ['curtida', 'comentario', 'pedido', 'aceito', 'voto', 'story',
       'pedidoMissao', 'missaoAprovada', 'mencao', 'resposta', 'curtidaComentario', 'reacaoStory']
  && request.resource.data.lida == false
  && request.resource.data.get('texto', '').size() <= 120;`,
    porque:
      'A regra não amarra a notificação a uma ação real: qualquer conta logada escolhe o tipo (ex.: "missaoAprovada", "aceito"), o texto e o postId/missaoId, e pode criar documentos sem parar (o id é livre). Um script envia milhares de avisos falsos para uma vítima ou para todos os perfis (a lista de perfis é pública).',
    condicoes: 'Basta uma conta (o cadastro é aberto). Só para depois que a vítima bloqueia o atacante.',
  },
  {
    id: 'F2', cat: 1, sev: 'baixa',
    titulo: 'Presença e "visto por último" legíveis por qualquer conta, não só por amigos',
    local: 'firestore.rules:617-618 · src/lib/presenca.js:66',
    trecho: `// firestore.rules
match /presenca/{uid} {
  allow read: if logado();
// src/lib/presenca.js:66
// Liga/desliga o "não perturbe" (fica salvo no aparelho e visível para os amigos).`,
    porque:
      'O app descreve a presença como visível para os amigos, mas a regra libera para qualquer conta. Lendo presenca/{uid} de alguém (os uids estão nos perfis públicos), dá para acompanhar quando a pessoa entra e sai do app (campo visto) e montar a rotina dela.',
    condicoes: 'Precisa de uma conta qualquer.',
  },
  {
    id: 'F3', cat: 1, sev: 'baixa',
    titulo: 'Stories "que somem em 24 h" continuam públicos depois de vencer, inclusive sem login',
    local: 'firestore.rules:736-738 · src/lib/stories.js:43',
    trecho: `// firestore.rules
// ---------- Stories (somem em 24 horas) ----------
match /stories/{story} {
  allow read: if true;
// src/lib/stories.js:43 (o filtro de validade existe só no app)
const consulta = query(collection(db, 'stories'), where('expiraEm', '>', Date.now()));`,
    porque:
      'Os stories não são apagados ao vencer e a regra permite listar a coleção inteira sem login. O "some em 24 horas" é só um filtro do app: uma consulta direta devolve todos os stories antigos (texto, foto e quem viu).',
    condicoes: 'Nenhuma: funciona sem conta.',
  },
  {
    id: 'F4', cat: 1, sev: 'info',
    titulo: 'Todos os perfis podem ser listados sem login',
    local: 'firestore.rules:142-144',
    trecho: `match /usuarios/{uid} {
  // Perfis são públicos (ranking, membros). Não guardamos e-mail aqui.
  allow read: if true;`,
    porque:
      'É uma escolha de produto (ranking público) e o e-mail não fica no perfil (create/update recusam o campo email, linhas 151 e 164). Ainda assim, qualquer pessoa baixa a base inteira de perfis com nome, cidade, último acesso e histórico de missões, o que facilita F1 e F2.',
    condicoes: 'Nenhuma.',
  },
  {
    id: 'F5', cat: 1, sev: 'info',
    titulo: 'Vídeos e fotos de conversas privadas abrem para qualquer um que tenha o id',
    local: 'firestore.rules:782 · 795-797 · 815-816',
    trecho: `match /imagens/{imagem} {
  allow get: if true;
match /midias/{midia} {
  allow get: if true;
  match /partes/{parte} {
    allow read: if true;`,
    porque:
      'A listagem foi fechada em 08/12 (não dá mais para baixar todas). Mas quem obtiver o id de um vídeo enviado num chat privado (por exemplo, alguém da conversa que repassa o id) consegue baixá-lo sem login. Os ids são aleatórios de 20 caracteres, então não dá para adivinhar.',
    condicoes: 'Depende de o id vazar; não há como enumerar.',
  },
  {
    id: 'F6', cat: 2, sev: 'media',
    correcao: {
      local: 'firestore.rules:62-120 · 142-353 · 843 · 852-858 · src/lib/servicos.js:110-161 · 192-307 · 477 · 527 · 548 · src/lib/feed.js:181-201 · 252',
      texto: 'Sem servidor (plano gratuito), cada ganho de XP agora precisa da ação real gravada na mesma operação: o acesso do dia só vale com a data de hoje (Brasília) e a sequência certa; entrar e concluir missão, com o próprio uid entrando na lista; registrar e encerrar, com a marca da missão passando de "pendente" para "creditado" (cada missão rende uma vez); publicar, com o post criado junto. Excluir missão ou post exige devolver o XP no mesmo lote. Conquistas só sobem com a ação correspondente, e a loja confere nas regras o preço exato, o saldo e o nível mínimo (tabela igual à do app, conferida pelo script testar-correcoes-p2.cjs). Validado no simulador: 85 testes, com 34 fluxos do app passando e 51 ataques barrados (47 deles passavam nas regras antigas).',
    },
    titulo: 'XP, ranking, conquistas e loja são calculados no navegador e o banco aceita valores forjados',
    local: 'firestore.rules:102-115 · src/lib/servicos.js:81-86 · src/lib/loja.js:54-60',
    trecho: `// firestore.rules:102-104
// O XP só pode mudar aos poucos (no máximo +50 por vez), dificultando trapaça.
allow update: if logado() && request.auth.uid == uid
  && request.resource.data.get('xp', 0) - resource.data.get('xp', 0) <= 50
// src/lib/loja.js:54-58 (preço e nível conferidos só no app)
if (item.nivel && nivelAtual < item.nivel) throw new Error(...);
if (saldoLoja(dados) < item.preco) throw new Error('Saldo insuficiente...');
const mudancas = { itens: [...itens, item.id], xpGasto: (dados.xpGasto || 0) + item.preco, ... };`,
    porque:
      'A regra limita só o tamanho de cada gravação (+50), não a frequência: um laço de gravações leva qualquer conta ao topo do ranking geral, semanal e mensal. Os campos de conquista (concluidas, aneisConcluidos, missoesCriadas, missoesLideradas, sequencia...) aceitam qualquer valor, e itens da loja entram sem aumentar xpGasto, porque preço e nível só são conferidos no app.',
    condicoes: 'Precisa de uma conta e de um script simples (SDK ou REST com o próprio token).',
  },
  {
    id: 'F7', cat: 2, sev: 'media',
    correcao: {
      local: 'firestore.rules:24-33 · 906 · 931',
      texto: 'soMinhaDenuncia(tipo, alvoId) exige o documento denunciasConteudo/{tipo}_{id}_{uid}: a marca só vale junto com o registro que aparece na fila da moderação. O app já gravava o registro antes da marca, então nada mudou para quem denuncia de verdade.',
    },
    titulo: 'Três contas escondem qualquer post ou comentário sem passar pela fila da moderação',
    local: 'firestore.rules:24-30 · src/lib/moderacao.js:25 · 35 · 44-73',
    trecho: `// firestore.rules:25-30: só confere que o próprio uid entrou em denunciadoPor
function soMinhaDenuncia() {
  return request.resource.data.diff(resource.data).affectedKeys().hasOnly(['denunciadoPor'])
    && !(request.auth.uid in resource.data.get('denunciadoPor', []))
    && ...
// src/lib/moderacao.js
export const LIMITE_OCULTAR = 3;                                        // :25
export const ocultoPorDenuncias = (item) =>                             // :35
  (item?.denunciadoPor || []).length >= LIMITE_OCULTAR;
await setDoc(doc(db, 'denunciasConteudo', id), {...});                  // :50 registro p/ moderação
if (ref) await updateDoc(ref, { denunciadoPor: arrayUnion(usuario.uid) }); // :73 marca no conteúdo`,
    porque:
      'O app faz duas gravações (o registro em denunciasConteudo, que alimenta a fila da moderação, e a marca no conteúdo), mas a regra aceita a marca sozinha. Com 3 contas descartáveis, qualquer publicação ou comentário fica oculto para todos, e a moderação não vê nada na fila para revisar.',
    condicoes: 'Precisa de 3 contas (cadastro aberto, sem verificação de e-mail exigida pelas regras).',
  },
  {
    id: 'F8', cat: 2, sev: 'baixa',
    correcao: {
      local: 'firestore.rules:375-434 · 436-490',
      texto: 'Entrar só em missão aberta (não encerrada e dentro do prazo) e nunca na própria; concluir exige estar inscrito e uma foto de comprovação enviada pela própria pessoa; o dono edita, encerra e responde pedidos, mas não mexe em quem entrou ou concluiu. O app já seguia essas regras, então nada muda para quem usa normalmente.',
    },
    titulo: 'Regras de missão (encerrada, criador, foto de comprovação) existem só no app',
    local: 'src/lib/servicos.js:453 · 465 · 473 · src/lib/missoes.js:17 · firestore.rules:130-180',
    trecho: `// src/lib/servicos.js (só no navegador)
// :453
if (acao === 'concluir' && !foto) throw new Error('Envie uma foto mostrando a missão feita.');
// :465
if (missao.creatorUid === uid) throw new Error('Você registrou esta missão; ela é para outros...');
// :473
if (!aceitaProtetores(missao)) throw new Error('Esta missão não aceita mais novos protetores.');
// firestore.rules:177-179: a foto só é conferida SE o campo comprovacoes mudar
return !('comprovacoes' in request.resource.data.diff(resource.data).affectedKeys()) || ...`,
    porque:
      'Gravando direto no banco, uma conta entra em missão já encerrada ou vencida, o criador entra na própria missão, e qualquer participante se marca como concluído sem foto. Somado a F6, infla estatísticas e conquistas.',
    condicoes: 'Precisa de uma conta e de um script.',
  },
  {
    id: 'F9', cat: 3, sev: 'baixa',
    correcao: {
      local: 'firestore.rules:362-371',
      texto: 'A missão nasce vazia: status "Análise", sem inscritos, aprovados, concluídos, pedidos ou comprovações, e com o XP do registro "pendente". Só a própria pessoa se inscreve (ou pede para entrar).',
    },
    titulo: 'Missão pode nascer com outras pessoas já inscritas, aprovadas ou concluídas',
    local: 'firestore.rules:122-123',
    trecho: `// Quem cria vira o dono.
allow create: if logado() && request.resource.data.creatorUid == request.auth.uid;`,
    porque:
      'A criação só confere o dono. O criador pode gravar participantIds, aprovados e concluidoPor com uids de terceiros, colocando pessoas como membros (e com acesso ao chat) de uma missão em que nunca entraram, e exibindo-as como participantes.',
    condicoes: 'Precisa de uma conta.',
  },
  {
    id: 'F10', cat: 3, sev: 'baixa',
    titulo: 'Mensagens aceitam "publicação compartilhada" e citação forjadas em nome de outra pessoa',
    local: 'firestore.rules:568-573 · src/lib/servicos.js:696-698 · src/components/BolhaMensagem.jsx:180-200',
    trecho: `// firestore.rules:568-573: post e resposta não são conferidos
allow create: if saoAmigos() && ... && request.resource.data.autorUid == request.auth.uid
  && request.resource.data.texto is string && ... && anexosOk(request.resource.data);
// src/components/BolhaMensagem.jsx: o cartão usa os dados gravados na própria mensagem
<Avatar nome={mensagem.post.autorNome} ... fotoId={mensagem.post.autorAvatarId} />   // :197
<span className="truncate">{mensagem.post.autorNome}</span>                           // :198
{mensagem.post.texto && <span ...>{mensagem.post.texto}</span>}                      // :200`,
    porque:
      'O cartão de "publicação compartilhada" e a citação de resposta são desenhados a partir de dados que o remetente escreve. Dá para mostrar "Fulano publicou X", com nome e foto de outra pessoa, sem esse post existir. O mesmo vale para os chats do time e das missões (regras nas linhas 525-529 e 583-587).',
    condicoes: 'Precisa ser amigo, membro do time ou membro da missão da vítima.',
  },
  {
    id: 'F11', cat: 5, sev: 'info',
    titulo: 'Id do post compartilhado entra no link sem encodeURIComponent',
    local: 'src/components/BolhaMensagem.jsx:182',
    trecho: 'to={`/post?id=${mensagem.post.id}`}',
    porque:
      'Não é explorável como XSS: o destino sempre começa com /post e o React Router não executa javascript:. Mas é o único link montado com dado de terceiro sem codificação (os demais usam encodeURIComponent, ex.: perfis.js:60 e TextoComTags.jsx:24). Um id com & ou # muda os parâmetros da tela.',
    condicoes: 'Depende de F10 (mensagem forjada).',
  },
  {
    id: 'F12', cat: 3, sev: 'baixa',
    correcao: {
      local: 'firestore.rules:860-875 · 885 · 910-918 · 937-939 · src/lib/feed.js:330 · 365 · src/lib/moderacao.js:151',
      texto: 'O contador só sobe 1 no mesmo lote em que o comentário (comentarioAlterado) é criado e só desce 1 no lote em que ele é apagado; criar ou apagar comentário também exige o contador acompanhando. Assim o número bate com os comentários reais e não dá para inflar apagando e recriando.',
    },
    titulo: 'Qualquer conta altera o contador de comentários de qualquer post',
    local: 'firestore.rules:451-454',
    trecho: `) || (
  request.resource.data.diff(resource.data).affectedKeys().hasOnly(['totalComentarios'])
  && (request.resource.data.totalComentarios - resource.data.totalComentarios) in [1, -1]
  && request.resource.data.totalComentarios >= 0`,
    porque:
      'A regra aceita +1/-1 sem exigir que um comentário tenha sido criado ou apagado no mesmo lote. Em laço, qualquer post mostra milhares de comentários (ou zero) e o ranking "Em alta", que usa esse número, é manipulado.',
    condicoes: 'Precisa de uma conta e de um script.',
  },
  {
    id: 'F13', cat: 4, sev: 'info',
    titulo: 'Chave web do Firebase no código e no bundle, sem App Check',
    local: 'src/lib/firebase.js:10-17',
    trecho: `export const firebaseConfig = {
  apiKey: "AIzaSyDJejQ_Ct66sntp7balwc4mPWCSAA8RfcM",
  authDomain: "protetores-da-terra-c5f97.firebaseapp.com",
  projectId: "protetores-da-terra-c5f97",
  ...`,
    porque:
      'A apiKey do Firebase Web não é segredo (ela identifica o projeto e vai para todo navegador). O risco vem de, sem App Check e sem restrição da chave, qualquer script usar o projeto como se fosse o app: foi isso que tornou práticos F1, F6, F7 e F12 (já fechados nas regras) e é o que ainda permite repetir ações reais com contas descartáveis. Não há initializeAppCheck no código.',
    condicoes: 'Informativo: a proteção real são as regras e o App Check.',
  },
  {
    id: 'F14', cat: 4, sev: 'info',
    titulo: 'Chave do GIPHY (quando configurada) vai para o bundle público',
    local: 'src/lib/gifs.js:7 · 28',
    trecho: `const CHAVE = import.meta.env.VITE_GIPHY_KEY || '';        // :7
const params = new URLSearchParams({ api_key: CHAVE, ... }); // :28`,
    porque:
      'Hoje a variável não está definida (o bundle no ar não tem a chave). Variáveis VITE_ são embutidas no JavaScript: ao configurar, a chave fica visível para todos. Para o GIPHY isso é o uso previsto (chave de cliente), mas ela pode ser usada por terceiros até o limite da conta.',
    condicoes: 'Só depois de configurar VITE_GIPHY_KEY.',
  },
];

// Verificado e correto (com evidência). "S" = confirmado no simulador de regras.
export const pontosFortes = [
  { cat: 1, titulo: 'Conversas privadas isoladas por amizade aceita', evidencia: 'firestore.rules:561-567: saoAmigos() exige o uid no par e amizades/{par}.status == "aceita" (S1).' },
  { cat: 1, titulo: 'Notificações, bloqueios, salvos e figurinhas só para o dono', evidencia: 'firestore.rules:594-614 e 720-724: request.auth.uid == uid (S2, S10).' },
  { cat: 1, titulo: 'Chat de missão só para membros e e-mail do denunciante só para o dono', evidencia: 'firestore.rules:510-531: ehMembro(); 518-519: contatos só do creatorUid (S8, S11).' },
  { cat: 1, titulo: 'Fotos e vídeos não podem mais ser listados em massa', evidencia: 'firestore.rules:782 e 797: só get por id, sem list (S12). Corrigido no commit a92ea88.' },
  { cat: 2, titulo: 'Todos os gates de moderador do app têm a regra equivalente', evidencia: 'useEhAdmin (moderacao.js:92) ↔ ehAdmin() (rules:14-16): fila de denúncias (rules:775, S6), remoção de post/comentário/story/mídia (rules:854-858, 937-939, 746, 789, 813, 827, S3, S5), limpar denúncias (rules:35-39).' },
  { cat: 2, titulo: 'Ninguém vira moderador pelo app', evidencia: 'firestore.rules:762-765: admins/{uid} só tem leitura do próprio documento; nenhuma regra de escrita (S7).' },
  { cat: 2, titulo: 'Entrar e concluir missão: cada um só por si mesmo', evidencia: 'firestore.rules:456-490: soEuEntrei/soEuConclui (S14). Corrigido no commit a92ea88; prazo, criador e foto conferidos desde a P2.' },
  { cat: 3, titulo: 'Toda edição e exclusão por id exige posse', evidencia: 'posts (rules:854-858, 902-905, S3, S4), comentários (937-939, S5), mensagens (124-129, S16), stories (746), imagens (789), mídias (809-813, 827), perfis (160, S9), missões (375-385, 502-504), amizades (551-557, S13).' },
  { cat: 3, titulo: 'Curtidas, votos, visualizações e reações: só o próprio uid', evidencia: 'firestore.rules:880-884, 886-899, 131-134, 748-758 (diff restrito a request.auth.uid).' },
  { cat: 4, titulo: 'Nenhum segredo real no código nem no histórico', evidencia: 'Varredura dos arquivos versionados e dos 75 commits: só a apiKey web do Firebase. Nenhum .env, keystore, service account ou chave privada jamais commitado; .env no .gitignore (linha 16).' },
  { cat: 4, titulo: 'Bundle sem segredos e sem source maps', evidencia: 'Bundle no ar (index-TmFvhjc6.js): só a apiKey pública. dist/ sem arquivos .map (o .map responde o index.html do SPA).' },
  { cat: 5, titulo: 'Nenhum ponto de injeção de HTML ou código', evidencia: '0 ocorrências de innerHTML, dangerouslySetInnerHTML, insertAdjacentHTML, document.write, eval e new Function em src/. Não há markdown nem HTML de usuário.' },
  { cat: 5, titulo: 'Links e mapa montados com escape', evidencia: 'TextoComTags.jsx:24 e perfis.js:60 usam encodeURIComponent; MapaMissoes.jsx:22 e 91 escapam o HTML do Leaflet; Login.jsx:53-55 bloqueia redirecionamento externo.' },
  { cat: 5, titulo: 'GIFs e imagens validados no banco e na tela', evidencia: 'firestore.rules:45-60 e 788 (só GIPHY e data:image sem SVG); BolhaMensagem.jsx:46 e 51, PostCard.jsx:234, Post.jsx:215, servicos.js:403 (S15).' },
  { cat: 5, titulo: 'CSP e cabeçalhos de segurança no site', evidencia: "firebase.json:28-43: script-src 'self', object-src 'none', frame-ancestors 'none', nosniff, X-Frame-Options DENY; HSTS do Firebase Hosting." },
];

export const fracos = [
  {
    titulo: 'Regras do jogo sem servidor',
    texto: 'Desde a P2, XP, conquistas, loja e missões são conferidos nas regras do banco (cada ganho de XP precisa da ação real gravada junto). Sem backend, porém, a mesma lógica vive no app e nas regras, e os dois precisam mudar juntos (testar-correcoes-p2.cjs confere as tabelas de preço e XP). Perfis inflados antes da correção não foram zerados.',
  },
  {
    titulo: 'Automação por script sem barreira extra',
    texto: 'Sem App Check (F13) e com cadastro aberto, qualquer pessoa usa o banco como se fosse o app; as regras são a única barreira e não limitam frequência. Notificações, denúncias, contador de comentários, XP e missões já foram fechados nas P1 e P2; o que sobra é repetir ações reais (entrar e concluir missões, publicar) com contas descartáveis para somar XP.',
  },
  {
    titulo: 'Metadados mais expostos do que o app promete',
    texto: 'Presença (F2), stories vencidos (F3) e a base de perfis (F4) estão abertos além do que a interface sugere ("visível para os amigos", "somem em 24 horas").',
  },
];

export const recomendacoes = [
  {
    p: 'P1', prazo: 'Concluída em 09/12/2026',
    concluida: true,
    titulo: 'Fechar abuso de moderação e de notificações',
    itens: [
      'F7 (feito): soMinhaDenuncia exige exists(/denunciasConteudo/{tipo}_{id}_{uid}); a marca só vale com o registro que vai para a moderação.',
      'F1 (feito): id fixo por ação, campos fechados e cada tipo de aviso conferido contra o documento da ação real (avisoDeAcaoReal), com o texto do próprio conteúdo.',
      'F12 (feito): +1/-1 em totalComentarios só no mesmo lote em que o comentário é criado/apagado (existsAfter), e o comentário só nasce ou some com o contador acompanhando.',
    ],
  },
  {
    p: 'P2', prazo: 'Concluída em 09/12/2026',
    concluida: true,
    titulo: 'Levar as regras de negócio para as regras do banco',
    itens: [
      'F6 (feito): cada ganho de XP vem junto com a ação real que o justifica, na mesma gravação (acesso do dia, entrar, concluir, registrar e encerrar missão, publicar), e excluir devolve o XP. Conquistas só sobem com a ação correspondente; a loja confere preço, saldo e nível. Tudo no plano gratuito, sem Cloud Functions.',
      'F8 (feito): entrar só em missão aberta e no prazo, nunca na própria; concluir exige foto enviada pela própria pessoa; o dono não mexe em quem entrou ou concluiu.',
      'F9 (feito): a missão nasce vazia (participantIds, aprovados, concluidoPor, pedidos e comprovacoes vazios, status "Análise").',
    ],
  },
  {
    p: 'P3', prazo: 'Médio prazo',
    titulo: 'Reduzir exposição de dados e conteúdo forjável',
    itens: [
      'F10/F11: guardar só o id do post e da mensagem citada e desenhar o cartão a partir do documento real (ou validar com get() nas regras); usar encodeURIComponent no link.',
      'F2: liberar presenca/{uid} só para o próprio dono e para quem tem amizade aceita (o id do par pode ser montado nas regras).',
      'F3: apagar stories vencidos (política de TTL do Firestore ou limpeza periódica) e restringir a listagem a expiraEm > request.time.',
      'F4: separar dados públicos (nome, anel, XP) de dados pessoais (cidade, último acesso) em documentos com regras diferentes.',
    ],
  },
  {
    p: 'P4', prazo: 'Configuração no console',
    titulo: 'Endurecer o projeto Firebase',
    itens: [
      'F13: ativar App Check (reCAPTCHA Enterprise no web, Play Integrity no Android) e restringir a apiKey no Google Cloud aos domínios do site e ao app Android.',
      'F14: ao configurar o GIPHY, usar chave de cliente com limite e domínio restritos.',
      'Authentication: ativar a proteção contra enumeração de e-mail e uma política de senha mais forte (não é visível pelo código).',
      'Android (fora das 5 categorias): android:allowBackup="true" (AndroidManifest.xml:4). Avaliar false para não levar a sessão em backups.',
    ],
  },
];

const RODAPE_ISSUE = '_Achado da auditoria de segurança de 09/12/2026 (relatório em docs/security-audit/). Confirmado no simulador de regras do Firebase: node docs/security-audit/confirmar-achados.cjs firestore.rules protetores-da-terra-c5f97_';

export const issues = [
  {
    titulo: '[Segurança] Mensagens aceitam "publicação compartilhada" e citação forjadas em nome de outra pessoa',
    labels: ['security', 'severity: low'],
    achados: ['F10', 'F11'],
    corpo: `## Descrição
O cartão de "publicação compartilhada" (\`post\`) e a citação de resposta (\`resposta\`) de uma mensagem são desenhados com dados escritos pelo próprio remetente. Dá para mostrar "Fulano publicou X", com nome e foto de outra pessoa, sem esse post existir. O id do post também entra no link sem \`encodeURIComponent\`.

**Por que é explorável:** as regras de mensagem (conversa, time e missão) não validam \`post\` nem \`resposta\`.

## Evidência
- \`firestore.rules:568-573\` (conversas), \`525-529\` (missão) e \`583-587\` (time): \`post\`/\`resposta\` sem validação.
- \`src/components/BolhaMensagem.jsx:182\`:
~~~
to={\`/post?id=\${mensagem.post.id}\`}
~~~
- \`src/components/BolhaMensagem.jsx:197-200\`: nome, foto e texto vêm da mensagem.

## Impacto
Desinformação e falsificação de autoria dentro dos chats.

## Sugestão de correção
- Guardar só \`post.id\` e \`resposta.id\` e desenhar o cartão a partir do documento real. Ou validar nas regras com \`get(/posts/$(post.id))\` que \`autorUid\` e \`texto\` batem.
- \`encodeURIComponent(mensagem.post.id)\` no link.

## Critérios de aceite
- [ ] Mensagem com \`post\` de um post inexistente (ou com autor diferente) é recusada ou não é exibida como publicação.
- [ ] Link do cartão usa o id codificado.

${RODAPE_ISSUE}`,
  },
  {
    titulo: '[Segurança] Presença, stories vencidos e perfis expostos além do que o app promete',
    labels: ['security', 'severity: low'],
    achados: ['F2', 'F3', 'F4'],
    corpo: `## Descrição
- \`presenca/{uid}\` (online, visto por último, não perturbe) é legível por qualquer conta. O app diz que é "visível para os amigos".
- Stories vencidos não são apagados e a coleção pode ser listada sem login. O "some em 24 h" é só um filtro do app.
- A base inteira de perfis (cidade, último acesso, histórico) pode ser baixada sem login.

**Por que é explorável:** as regras usam \`allow read: if logado()\` e \`allow read: if true\` sem restringir a listagem.

## Evidência
- \`firestore.rules:617-618\` e \`src/lib/presenca.js:66\`
- \`firestore.rules:736-738\` e \`src/lib/stories.js:43\`
- \`firestore.rules:142-144\`

## Impacto
Acompanhamento da rotina de qualquer pessoa, recuperação de stories que deveriam ter sumido e coleta em massa de perfis.

## Sugestão de correção
- Presença: \`allow read: if request.auth.uid == uid || get(/amizades/$(par)).data.status == 'aceita'\`, montando o par ordenado nas regras.
- Stories: política de TTL (ou limpeza periódica) e listagem só com \`resource.data.expiraEm > request.time.toMillis()\`.
- Perfis: mover cidade e último acesso para um documento com leitura restrita.

## Critérios de aceite
- [ ] Quem não é amigo não lê \`presenca/{uid}\`.
- [ ] Stories vencidos não aparecem em consulta direta.
- [ ] Ranking e perfis públicos continuam funcionando.

${RODAPE_ISSUE}`,
  },
  {
    titulo: '[Segurança] Ativar App Check e restringir chaves de cliente (Firebase e GIPHY)',
    labels: ['security', 'severity: info'],
    achados: ['F13', 'F14', 'F5'],
    corpo: `## Descrição
A apiKey web do Firebase está no código e no bundle. Isso é esperado, porque ela não é segredo, mas **não há App Check**: qualquer script usa o projeto como se fosse o app, o que torna práticos os abusos das outras issues. A futura \`VITE_GIPHY_KEY\` também irá para o bundle. Mídias de conversas privadas abrem por id sem login.

**Por que importa:** sem App Check, as regras são a única barreira contra automação, e não existe limite de volume.

## Evidência
- \`src/lib/firebase.js:10-17\` (\`firebaseConfig\`); nenhum \`initializeAppCheck\` em \`src/\`
- \`src/lib/gifs.js:7\` e \`:28\`
- \`firestore.rules:782\`, \`795-797\` e \`815-816\` (\`allow get: if true\`)

## Impacto
Automação de spam e trapaça. Uso da chave do GIPHY por terceiros. Vazamento de mídia privada se o id for repassado.

## Sugestão de correção
- Ativar App Check: reCAPTCHA Enterprise no web, Play Integrity no Android (\`@capacitor-firebase/app-check\` ou equivalente) e "enforce" no Firestore.
- Restringir a apiKey no Google Cloud Console (referenciadores HTTP dos 2 domínios + app Android).
- Chave do GIPHY com domínio restrito.
- Avaliar exigir login para \`get\` em \`midias\`.

## Critérios de aceite
- [ ] App Check em modo enforce no Firestore, com web e Android funcionando.
- [ ] apiKey restrita aos domínios e ao app.
- [ ] Requisição ao Firestore sem token do App Check é recusada.

${RODAPE_ISSUE}`,
  },
];

// Cobertura: cada bloco match de firestore.rules (o equivalente a "cada rota" do backend).
// ok: protegido; parcial: protegido com ressalva (achado); aberto: leitura pública por decisão de produto.
export const cobertura = [
  ['usuarios/{uid}', 'pública (get e list)', 'só o dono; XP só com ação real; loja com preço, saldo e nível conferidos (S9)', 'parcial', 'F4; F6 (corrigido)'],
  ['missoes/{id}', 'pública', 'nasce vazia; dono edita, encerra e apaga sem mexer em membros; outros entram em missão aberta e concluem com foto, só por si (S14)', 'ok', 'F8, F9 (corrigidos)'],
  ['missoes/{id}/contatos', 'só o dono da missão (S8)', 'só o dono', 'ok', '-'],
  ['missoes/{id}/mensagens', 'só membros (S11)', 'membros; autor edita', 'parcial', 'F10'],
  ['amizades/{par}', 'só os dois', 'pedido pendente; aceite só do destinatário (S13)', 'ok', '-'],
  ['conversas/{par}/mensagens', 'só amigos (S1)', 'amigos; autor edita/apaga (S16)', 'parcial', 'F10'],
  ['times/{anel}/mensagens', 'quem está no anel', 'quem está no anel; autor edita', 'parcial', 'F10'],
  ['figurinhas, salvos, bloqueios', 'só o dono (S10)', 'só o dono, com limite de tamanho', 'ok', '-'],
  ['presenca/{uid}', 'qualquer conta logada', 'só o dono', 'parcial', 'F2'],
  ['notificacoes/{uid}/itens', 'só o dono (S2)', 'só de uma ação real, um aviso por ação', 'ok', 'F1 (corrigido)'],
  ['stories/{id}', 'pública, inclusive vencidos', 'dono cria/apaga; vistos e reações só do próprio', 'parcial', 'F3'],
  ['admins/{uid}', 'só o próprio', 'ninguém (S7)', 'ok', '-'],
  ['denunciasConteudo/{id}', 'só moderador (S6)', 'cria em nome próprio; moderador apaga', 'ok', '-'],
  ['imagens/{id}', 'get por id, sem list (S12)', 'dono, só data:image', 'ok', 'F5'],
  ['midias/{id} + partes', 'get por id', 'dono, pedaços numerados', 'ok', 'F5'],
  ['posts/{id}', 'pública', 'curtida/voto/visto só do próprio; contador só com comentário real; autor edita; autor (devolvendo o XP) ou moderador apaga (S3, S4)', 'ok', 'F7, F12 (corrigidos)'],
  ['posts/{id}/comentarios', 'pública', 'autor cria; autor/moderador apaga, sempre com o contador (S5)', 'ok', 'F7 (corrigido)'],
];
