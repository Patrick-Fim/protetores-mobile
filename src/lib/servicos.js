// Serviços de dados da ferramenta (rodam no navegador; o site é estático).
// - Missões: API REST do Firestore (GET, POST, PATCH, DELETE) — ver firestoreRest.js.
// - Perfil, XP, chat, ranking e imagens: SDK do Firebase.
// A segurança fica nas regras do Firestore (firestore.rules).
import {
    addDoc,
    arrayRemove,
    arrayUnion,
    collection,
    deleteDoc,
    doc,
    getCountFromServer,
    where,
    getDoc,
    getDocs,
    limit,
    orderBy,
    query,
    runTransaction,
    setDoc,
    updateDoc,
  } from 'firebase/firestore';
  import { db } from './firebase';
  import { auth } from './firebaseAuth';
  import * as rest from './firestoreRest';
  import { XP } from './gamificacao';
  import { hoje, diaAnterior, chaveSemana, chaveMes } from './datas';
  import { perfilNovo, perfilProprio, perfilPublico } from './perfis';
  import { validarCamposMissao, aceitaProtetores, CHAT, ANEIS_IDS, acessoDe, situacaoEntrada } from './missoes';
  import { RINGS } from './rings';
  import { FORMATOS_IMAGEM, FORMATO_DATA_URL } from './imagens';
  import { notificar } from './notificacoes';
  import { gifValido } from './gifs';
  import { geocodificar } from './geocodificacao';

  // Coordenadas do local da missão para o mapa (no máximo 4 s; sem elas, o mapa tenta depois).
  async function coordenadasDoLocal(local) {
    const limite = new Promise((resolver) => setTimeout(() => resolver(null), 4000));
    const coords = await Promise.race([geocodificar(local).catch(() => null), limite]);
    return coords ? { lat: coords.lat, lng: coords.lng } : { lat: null, lng: null };
  }
  
  const refUsuario = (uid) => doc(db, 'usuarios', uid);
  
  function usuarioAtual() {
    const usuario = auth.currentUser;
    if (!usuario) throw new Error('Faça login para continuar.');
    return usuario;
  }
  
  // Padroniza listas que podem faltar em missões antigas.
  const missaoComListas = (m) => ({
    ...m,
    participantIds: m.participantIds || [],
    concluidoPor: m.concluidoPor || [],
    pedidos: m.pedidos || [],
    aprovados: m.aprovados || [],
  });
  
  // Cache em memória dos perfis públicos (atualizado sempre que o usuário altera seu perfil).
  const cachePerfis = new Map();
  const promessasPerfis = new Map();
  const horaCache = new Map();
  // Depois deste tempo o perfil é buscado de novo (para ver foto/nome novos dos outros).
  const VALIDADE_CACHE = 5 * 60 * 1000;
  
  function atualizarCachePerfil(uid, dados) {
    if (uid && dados) {
      cachePerfis.set(uid, perfilPublico(uid, dados));
      horaCache.set(uid, Date.now());
    }
  }
  
  // Perfil já carregado (sem buscar no servidor).
  export const perfilEmCache = (uid) => cachePerfis.get(uid) || null;
  
  // ============================ XP ============================
  
  // Aplica um ganho (ou perda) de XP no total e nos períodos atuais (semana e mês),
  // usados pelo ranking semanal e mensal. Só guarda os períodos atuais.
  function aplicarXp(perfil, delta) {
    const atuais = [chaveSemana(), chaveMes()];
    const anterior = perfil.xpPorPeriodo || {};
    const xpPorPeriodo = Object.fromEntries(atuais.map((k) => [k, Math.max(0, (anterior[k] || 0) + delta)]));
    return { xp: Math.max(0, (perfil.xp || 0) + delta), xpPorPeriodo };
  }
  
  // Campo usado para ordenar cada ranking.
  export const PERIODOS_RANKING = [
    { id: 'semanal', rotulo: 'Semanal' },
    { id: 'mensal', rotulo: 'Mensal' },
    { id: 'geral', rotulo: 'Geral' },
  ];
  
  function campoDoPeriodo(periodo) {
    if (periodo === 'semanal') return `xpPorPeriodo.${chaveSemana()}`;
    if (periodo === 'mensal') return `xpPorPeriodo.${chaveMes()}`;
    return 'xp';
  }
  
  function xpDoPeriodo(dados, periodo) {
    if (periodo === 'semanal') return dados.xpPorPeriodo?.[chaveSemana()] || 0;
    if (periodo === 'mensal') return dados.xpPorPeriodo?.[chaveMes()] || 0;
    return dados.xp || 0;
  }
  
  // ============================ Perfil ============================
  
  // Acesso do dia: cria o perfil no 1º login, atualiza o foguinho e dá o XP diário.
  export async function checkin(nomeInformado = '') {
    const usuario = usuarioAtual();
    const nomeLimpo = String(nomeInformado || '').trim().slice(0, 60);

    let dados;
    try {
      dados = await registrarAcesso(usuario, nomeLimpo, true);
    } catch (erro) {
      // As regras só aceitam o XP do dia com a data de hoje (Brasília). Se o relógio do
      // aparelho estiver muito errado, entra sem o XP do dia em vez de travar o app.
      if (erro?.code !== 'permission-denied') throw erro;
      dados = await registrarAcesso(usuario, nomeLimpo, false);
    }

    atualizarCachePerfil(usuario.uid, dados);
    return perfilProprio(usuario.uid, dados);
  }

  async function registrarAcesso(usuario, nomeLimpo, comXpDoDia) {
    return runTransaction(db, async (transacao) => {
      const ref = refUsuario(usuario.uid);
      const snap = await transacao.get(ref);
      const existia = snap.exists();
      const perfil = existia
        ? { ...snap.data() }
        : perfilNovo({ nome: usuario.displayName || '', email: usuario.email || '' }, nomeLimpo);
      let mudou = !existia;
  
      // O e-mail não fica no perfil (perfis são públicos).
      if ('email' in perfil) {
        delete perfil.email;
        mudou = true;
      }
      if (perfil.nomeProvisorio && nomeLimpo) {
        perfil.nome = nomeLimpo;
        perfil.nomeProvisorio = false;
        mudou = true;
      }
  
      const dia = hoje();
      if (comXpDoDia && perfil.ultimoAcesso !== dia) {
        perfil.sequencia = perfil.ultimoAcesso === diaAnterior(dia) ? (perfil.sequencia || 0) + 1 : 1;
        perfil.melhorSequencia = Math.max(perfil.melhorSequencia || 0, perfil.sequencia);
        perfil.ultimoAcesso = dia;
        Object.assign(perfil, aplicarXp(perfil, XP.checkin));
        mudou = true;
      }

      if (mudou) transacao.set(ref, perfil);
      return perfil;
    });
  }

  // Edita nome, cidade, bio, anel, foto de perfil e banner.
  export async function editarPerfil(campos, perfilAtual) {
    const usuario = usuarioAtual();
    const nome = String(campos.nome || '').trim();
    const cidade = String(campos.cidade || '').trim();
    const bio = String(campos.bio || '').trim();
  
    if (nome.length < 3 || nome.length > 60) throw new Error('O nome deve ter entre 3 e 60 caracteres.');
    if (cidade.length > 60) throw new Error('A cidade deve ter no máximo 60 caracteres.');
    if (bio.length > 160) throw new Error('A bio deve ter no máximo 160 caracteres.');
    if (!ANEIS_IDS.includes(campos.anel)) throw new Error('Anel elemental inválido.');
  
    const [avatarId, bannerId] = await Promise.all([
      salvarImagemSeNova(campos.avatar, perfilAtual.avatarId, 'avatar'),
      salvarImagemSeNova(campos.banner, perfilAtual.bannerId, 'banner'),
    ]);
  
    const ref = refUsuario(usuario.uid);
    await updateDoc(ref, { nome, nomeProvisorio: false, cidade, bio, anel: campos.anel, avatarId, bannerId });
  
    // Apaga as imagens trocadas ou removidas.
    if (perfilAtual.avatarId && perfilAtual.avatarId !== avatarId) await apagarImagem(perfilAtual.avatarId);
    if (perfilAtual.bannerId && perfilAtual.bannerId !== bannerId) await apagarImagem(perfilAtual.bannerId);
  
    const atualizados = (await getDoc(ref)).data();
    atualizarCachePerfil(usuario.uid, atualizados);
    return perfilProprio(usuario.uid, atualizados);
  }
  
  // ----- XP com lastro (as regras conferem cada ganho; ver firestore.rules, usuarios/{uid}) -----
  // Missões guardam marcas do XP que renderam: xpCriacao (quem registrou) e xpLideranca
  // (quem encerrou como líder). "pendente" → "creditado" (somado no perfil, na mesma gravação)
  // → "devolvido" (descontado ao excluir a missão). Assim cada missão rende o XP uma vez só.
  const XP_DA_MISSAO = {
    criar: { marca: 'xpCriacao', contador: 'missoesCriadas', xp: XP.criarMissao },
    encerrar: { marca: 'xpLideranca', contador: 'missoesLideradas', xp: XP.encerrarMissao },
  };

  async function perfilAtual(uid) {
    const snap = await getDoc(refUsuario(uid)).catch(() => null);
    return snap?.exists() ? perfilProprio(uid, snap.data()) : null;
  }

  // Soma no perfil o XP de registrar ('criar') ou encerrar ('encerrar') a missão.
  // Se não der agora, a missão continua registrada/encerrada; só o XP fica de fora.
  async function creditarMissao(id, tipo) {
    const uid = usuarioAtual().uid;
    const { marca, contador, xp } = XP_DA_MISSAO[tipo];
    const refMissao = doc(db, 'missoes', id);
    const ref = refUsuario(uid);
    try {
      const dados = await runTransaction(db, async (transacao) => {
        const [snapMissao, snapPerfil] = await Promise.all([transacao.get(refMissao), transacao.get(ref)]);
        if (!snapPerfil.exists()) throw new Error('Perfil não encontrado.');
        const perfil = snapPerfil.data();
        if (snapMissao.data()?.[marca] !== 'pendente') return { perfil, xpGanho: 0 };
        const mudancas = { ...aplicarXp(perfil, xp), [contador]: (perfil[contador] || 0) + 1, xpDe: `${tipo}_${id}` };
        transacao.update(refMissao, { [marca]: 'creditado' });
        transacao.update(ref, mudancas);
        return { perfil: { ...perfil, ...mudancas }, xpGanho: xp };
      });
      atualizarCachePerfil(uid, dados.perfil);
      return { perfil: perfilProprio(uid, dados.perfil), xpGanho: dados.xpGanho };
    } catch {
      return { perfil: await perfilAtual(uid), xpGanho: 0 };
    }
  }

  // Antes de excluir a missão, devolve o XP que ela rendeu (as regras só deixam apagar
  // depois disso). Missões antigas, sem marcas, descontam como antes: registro e, se
  // encerrada, liderança.
  async function devolverXpDaMissao(id) {
    const uid = usuarioAtual().uid;
    const refMissao = doc(db, 'missoes', id);
    const ref = refUsuario(uid);
    const dados = await runTransaction(db, async (transacao) => {
      const [snapMissao, snapPerfil] = await Promise.all([transacao.get(refMissao), transacao.get(ref)]);
      if (!snapPerfil.exists()) return null;
      const perfil = snapPerfil.data();
      if (!snapMissao.exists()) return perfil;
      const missao = snapMissao.data();
      const devolve = {
        criar: missao.xpCriacao === 'creditado' || missao.xpCriacao === undefined,
        encerrar: missao.xpLideranca === 'creditado' || (missao.xpLideranca === undefined && missao.status === 'Concluída'),
      };
      const tipos = Object.keys(devolve).filter((t) => devolve[t]);
      if (!tipos.length) return perfil;

      const mudancas = aplicarXp(perfil, -tipos.reduce((total, t) => total + XP_DA_MISSAO[t].xp, 0));
      const marcas = {};
      for (const t of tipos) {
        const { marca, contador } = XP_DA_MISSAO[t];
        mudancas[contador] = Math.max(0, (perfil[contador] || 0) - 1);
        if (missao[marca] === 'creditado') marcas[marca] = 'devolvido';
      }
      if (Object.keys(marcas).length) transacao.update(refMissao, marcas);
      transacao.update(ref, mudancas);
      return { ...perfil, ...mudancas };
    });
    if (!dados) return null;
    atualizarCachePerfil(uid, dados);
    return perfilProprio(uid, dados);
  }

  // Publica o post e soma o XP na mesma gravação (o post fica marcado "creditado": é o
  // que as regras pedem para aceitar o XP). Sem perfil, ou se o XP for recusado, publica
  // sem XP (marca "sem"). Devolve o perfil atualizado, ou null.
  export async function publicarComXp(refPost, dados) {
    const uid = usuarioAtual().uid;
    const ref = refUsuario(uid);
    try {
      const perfil = await runTransaction(db, async (transacao) => {
        const snap = await transacao.get(ref);
        if (!snap.exists()) throw new Error('Perfil não encontrado.');
        const mudancas = { ...aplicarXp(snap.data(), XP.publicar), xpDe: `publicar_${refPost.id}` };
        transacao.set(refPost, { ...dados, xpPublicacao: 'creditado' });
        transacao.update(ref, mudancas);
        return { ...snap.data(), ...mudancas };
      });
      atualizarCachePerfil(uid, perfil);
      return perfilProprio(uid, perfil);
    } catch {
      await setDoc(refPost, { ...dados, xpPublicacao: 'sem' });
      return null;
    }
  }

  // Apaga o post do próprio autor devolvendo, na mesma gravação, o XP que ele rendeu
  // (posts antigos, sem marca, também descontam, como antes). Devolve o perfil ou null.
  export async function apagarPostComXp(refPost) {
    const uid = usuarioAtual().uid;
    const ref = refUsuario(uid);
    const dados = await runTransaction(db, async (transacao) => {
      const [snapPost, snapPerfil] = await Promise.all([transacao.get(refPost), transacao.get(ref)]);
      if (!snapPost.exists()) return null;
      transacao.delete(refPost);
      if (!snapPerfil.exists() || snapPost.data().xpPublicacao === 'sem') return null;
      const mudancas = aplicarXp(snapPerfil.data(), -XP.publicar);
      transacao.update(ref, mudancas);
      return { ...snapPerfil.data(), ...mudancas };
    });
    if (!dados) return null;
    atualizarCachePerfil(uid, dados);
    return perfilProprio(uid, dados);
  }

  // Os 20 protetores com mais XP no período: 'semanal', 'mensal' ou 'geral'.
  export async function ranking(periodo = 'geral') {
    const snap = await getDocs(
      query(collection(db, 'usuarios'), orderBy(campoDoPeriodo(periodo), 'desc'), limit(20))
    );
    return snap.docs
      .map((d) => ({ ...perfilPublico(d.id, d.data()), xpPeriodo: xpDoPeriodo(d.data(), periodo) }))
      .filter((p) => periodo === 'geral' || p.xpPeriodo > 0)
      .map((p, i) => ({ ...p, posicao: i + 1 }));
  }
  
  // Ranking dos times (anel favorito): XP somado e quantidade de protetores de cada elemento.
  // A soma é feita no navegador para não depender de índices do Firestore por período.
  export async function rankingElementos(periodo = 'geral') {
    const snap = await getDocs(query(collection(db, 'usuarios'), limit(1000)));
    const placar = Object.fromEntries(RINGS.map((ring) => [ring.id, { id: ring.id, xp: 0, protetores: 0 }]));
    snap.docs.forEach((d) => {
      const time = placar[d.data().anel] || placar.terra;
      time.xp += xpDoPeriodo(d.data(), periodo);
      time.protetores += 1;
    });
    return Object.values(placar)
      .sort((a, b) => b.xp - a.xp)
      .map((time, i) => ({ ...time, posicao: i + 1 }));
  }
  
  // Protetores de um time (anel), do maior para o menor XP.
  export async function membrosDoTime(anel) {
    const snap = await getDocs(query(collection(db, 'usuarios'), where('anel', '==', anel), limit(100)));
    return snap.docs.map((d) => perfilPublico(d.id, d.data())).sort((a, b) => b.xp - a.xp);
  }
  
  // Números reais da plataforma (página inicial).
  export async function estatisticas() {
    const [usuarios, missoes] = await Promise.all([
      getCountFromServer(collection(db, 'usuarios')),
      rest.listar('missoes'),
    ]);
    return {
      protetores: usuarios.data().count,
      missoes: missoes.length,
      concluidas: missoes.reduce((total, m) => total + (m.concluidoPor || []).length, 0),
      cidades: new Set(missoes.map((m) => (m.location || '').trim().toLowerCase()).filter(Boolean)).size,
    };
  }
  
  // ============================ Imagens ============================
  
  // Carrega uma imagem salva (com cache em memória, para não buscar duas vezes).
  const cacheImagens = new Map();
  
  // Envia uma imagem (data URL já comprimida) e devolve o id.
  export async function enviarImagem(dados, formato) {
    const usuario = usuarioAtual();
    const config = FORMATOS_IMAGEM[formato];
    if (!config || typeof dados !== 'string' || dados.length > config.limite || !FORMATO_DATA_URL.test(dados)) {
      throw new Error(`A ${config?.rotulo || 'imagem'} é inválida ou grande demais.`);
    }
    const ref = await addDoc(collection(db, 'imagens'), {
      dados,
      formato,
      donoUid: usuario.uid,
      criadoEm: new Date().toISOString(),
    });
    cacheImagens.set(ref.id, Promise.resolve(dados));
    return ref.id;
  }
  
  // Valor do formulário → id final: null = removida · data URL = nova · id = mantém.
  export async function salvarImagemSeNova(valor, idAtual, formato) {
    if (!valor) return null;
    if (!valor.startsWith('data:')) return idAtual || valor;
    return enviarImagem(valor, formato);
  }
  
  export async function apagarImagem(id) {
    if (!id) return;
    cacheImagens.delete(id);
    try {
      await deleteDoc(doc(db, 'imagens', id));
    } catch {
      // Se falhar, a imagem antiga só fica sem uso.
    }
  }
  
  export function carregarImagem(id) {
    if (!id) return Promise.resolve(null);
    if (!cacheImagens.has(id)) {
      cacheImagens.set(
        id,
        getDoc(doc(db, 'imagens', id))
          // Só imagem embutida (data:image/...): um link externo gravado por alguém nunca é carregado.
          .then((snap) => {
            const dados = snap.exists() ? snap.data().dados : null;
            return typeof dados === 'string' && dados.startsWith('data:image/') && !dados.startsWith('data:image/svg') ? dados : null;
          })
          .catch(() => {
            cacheImagens.delete(id);
            return null;
          })
      );
    }
    return cacheImagens.get(id);
  }
  
  // ============================ Missões (API REST) ============================
  
  // GET - todas as missões, mais recentes primeiro.
  export async function listarMissoes() {
    const missoes = (await rest.listar('missoes')).map(missaoComListas);
    return missoes.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }
  
  // GET - uma missão e seus membros (criador + participantes).
  export async function obterMissao(id) {
    const missao = await rest.obter('missoes', id);
    if (!missao) throw new Error('Missão ambiental não encontrada.');
  
    const uids = [...new Set([missao.creatorUid, ...(missao.participantIds || [])].filter(Boolean))];
    // Quem pediu para entrar (só o líder vê a lista na tela).
    const uidsPedidos = (missao.pedidos || []).filter((uid) => !uids.includes(uid));
    const perfis = await Promise.all(uids.map((uid) => getDoc(refUsuario(uid))));
    const perfisPedidos = await Promise.all(uidsPedidos.map((uid) => getDoc(refUsuario(uid))));
    const pendentes = perfisPedidos.filter((p) => p.exists()).map((p) => perfilPublico(p.id, p.data()));
    const membros = perfis
      .filter((p) => p.exists())
      .map((p) => {
        atualizarCachePerfil(p.id, p.data());
        return { ...perfilPublico(p.id, p.data()), papel: p.id === missao.creatorUid ? 'criador' : 'participante' };
      });
  
    return { missao: missaoComListas(missao), membros, pendentes };
  }
  
  // POST - registra uma denúncia (vira missão). Quem cria ganha XP.
  export async function criarMissao(formulario, capa, perfil) {
    const usuario = usuarioAtual();
    const prazo = formulario.prazo || null;
    const erros = validarCamposMissao({ ...formulario, prazo });
    if (Object.keys(erros).length) throw new Error(Object.values(erros)[0]);
  
    const reporterName = String(formulario.reporterName || perfil?.nome || usuario.displayName || 'Protetor').trim();
    const reporterEmail = String(formulario.reporterEmail || usuario.email || '').trim();
  
    const [capaId, coords] = await Promise.all([
      salvarImagemSeNova(capa, null, 'capa'),
      coordenadasDoLocal(formulario.location.trim()),
    ]);
    const missao = await rest.criar('missoes', {
      ...coords,
      title: formulario.title.trim(),
      description: formulario.description.trim(),
      ring: formulario.ring,
      acesso: acessoDe(formulario),
      location: formulario.location.trim(),
      reporterName,
      prazo,
      capaId,
      creatorUid: usuario.uid,
      creatorName: perfil?.nome || usuario.displayName || 'Protetor',
      status: 'Análise',
      participants: 0,
      participantIds: [],
      concluidoPor: [],
      pedidos: [],
      aprovados: [],
      createdAt: new Date().toISOString(),
      // O XP de registrar entra logo abaixo, junto com a troca desta marca (ver creditarMissao).
      xpCriacao: 'pendente',
    });
  
    // O e-mail de contato fica numa área que só o dono da missão lê.
    await setDoc(doc(db, 'missoes', missao.id, 'contatos', 'denunciante'), {
      reporterName,
      reporterEmail,
    });
  
    const { perfil: perfilAtualizado, xpGanho } = await creditarMissao(missao.id, 'criar');
    return {
      missao: missaoComListas({ ...missao, xpCriacao: xpGanho ? 'creditado' : missao.xpCriacao }),
      perfil: perfilAtualizado,
      xpGanho,
    };
  }
  
  // PATCH - o dono edita título, descrição, anel, local, prazo e capa.
  export async function editarMissao(id, campos, missaoAtual) {
    const usuario = usuarioAtual();
    if (missaoAtual.creatorUid !== usuario.uid) throw new Error('Só quem registrou a missão pode editá-la.');
  
    const prazo = campos.prazo || null;
    const erros = validarCamposMissao({ ...campos, prazo }, missaoAtual.prazo || null);
    if (Object.keys(erros).length) throw new Error(Object.values(erros)[0]);
  
    const capaId = await salvarImagemSeNova(campos.capa, missaoAtual.capaId, 'capa');
    const localMudou = campos.location.trim() !== (missaoAtual.location || '').trim();
    const coords = localMudou ? await coordenadasDoLocal(campos.location.trim()) : {};
    const missao = await rest.atualizar('missoes', id, {
      ...coords,
      title: campos.title.trim(),
      description: campos.description.trim(),
      ring: campos.ring,
      acesso: acessoDe(campos),
      location: campos.location.trim(),
      prazo,
      capaId,
      atualizadoEm: new Date().toISOString(),
    });
  
    if (missaoAtual.capaId && missaoAtual.capaId !== capaId) await apagarImagem(missaoAtual.capaId);
    return missaoComListas(missao);
  }
  
  // DELETE - o dono exclui a missão (antes devolve o XP recebido pela criação/encerramento).
  export async function excluirMissao(id, missaoAtual) {
    const usuario = usuarioAtual();
    if (missaoAtual.creatorUid !== usuario.uid) throw new Error('Só quem registrou a missão pode excluí-la.');

    const perfil = await devolverXpDaMissao(id);
    try {
      await deleteDoc(doc(db, 'missoes', id, 'contatos', 'denunciante'));
    } catch {
      // Missões antigas não têm contato separado.
    }
    await rest.excluir('missoes', id);
    await apagarImagem(missaoAtual.capaId);
    return { perfil };
  }
  
  // PATCH - o líder (criador) encerra a missão: ela vai para a lista de concluídas.
  export async function encerrarMissao(id, missaoAtual) {
    const usuario = usuarioAtual();
    if (missaoAtual.creatorUid !== usuario.uid) throw new Error('Só o líder da missão pode encerrá-la.');
    if (missaoAtual.status === 'Concluída') throw new Error('Esta missão já foi encerrada.');
  
    const missao = await rest.atualizar('missoes', id, {
      status: 'Concluída',
      encerradaEm: new Date().toISOString(),
      // O XP do líder entra logo abaixo, junto com a troca desta marca (ver creditarMissao).
      xpLideranca: 'pendente',
    });
    const { perfil, xpGanho } = await creditarMissao(id, 'encerrar');
    return {
      missao: missaoComListas({ ...missao, xpLideranca: xpGanho ? 'creditado' : missao.xpLideranca }),
      perfil,
      xpGanho,
    };
  }
  
  // Entrar (engajar) ou concluir uma missão, com o XP correspondente.
  // Concluir pede uma foto de comprovação (data URL), que fica na galeria da missão.
  export async function acaoMissao(id, acao, { foto = null } = {}) {
    if (acao !== 'engajar' && acao !== 'concluir') throw new Error('Ação inválida para esta missão.');
    const usuario = usuarioAtual();
    const uid = usuario.uid;
    if (acao === 'concluir' && !foto) throw new Error('Envie uma foto mostrando a missão feita.');
    const fotoId = acao === 'concluir' ? await enviarImagem(foto, 'chat') : null;
  
    const resultado = await runTransaction(db, async (transacao) => {
      const refMissao = doc(db, 'missoes', id);
      const refPerfil = refUsuario(uid);
      const [snapMissao, snapPerfil] = await Promise.all([transacao.get(refMissao), transacao.get(refPerfil)]);
      if (!snapMissao.exists()) throw new Error('Missão ambiental não encontrada.');
      if (!snapPerfil.exists()) throw new Error('Perfil não encontrado. Recarregue a página e tente novamente.');
  
      const missao = missaoComListas(snapMissao.data());
      const perfil = { ...snapPerfil.data() };
      if (missao.creatorUid === uid) throw new Error('Você registrou esta missão; ela é para outros protetores.');
  
      let xpGanho;
      let mudancaMissao;
      let mudancaPerfil;
  
      if (acao === 'engajar') {
        if (missao.participantIds.includes(uid)) throw new Error('Você já está engajado nesta missão.');
        if (!aceitaProtetores(missao)) throw new Error('Esta missão não aceita mais novos protetores.');
        const situacao = situacaoEntrada(missao, uid, perfil.anel);
        if (situacao === 'outroAnel') throw new Error('Esta missão é só para protetores do anel dela.');
        if (situacao === 'pedir' || situacao === 'aguardando') throw new Error('Peça para entrar e espere o líder aprovar.');
        const novosParticipantes = [...missao.participantIds, uid];
        mudancaMissao = { participantIds: novosParticipantes, participants: novosParticipantes.length };
        xpGanho = XP.engajar;
        mudancaPerfil = { engajadas: [...new Set([...(perfil.engajadas || []), id])] };
      } else {
        if (!missao.participantIds.includes(uid)) throw new Error('Engaje-se na missão antes de concluí-la.');
        if (missao.concluidoPor.includes(uid)) throw new Error('Você já concluiu esta missão.');
        mudancaMissao = {
          concluidoPor: [...missao.concluidoPor, uid],
          comprovacoes: { ...(missao.comprovacoes || {}), [uid]: { imagemId: fotoId, em: new Date().toISOString() } },
        };
        xpGanho = XP.concluir;
        const aneis = perfil.aneisConcluidos || [];
        mudancaPerfil = {
          concluidas: [...new Set([...(perfil.concluidas || []), id])],
          aneisConcluidos: missao.ring && !aneis.includes(missao.ring) ? [...aneis, missao.ring] : aneis,
        };
      }
      Object.assign(mudancaPerfil, aplicarXp(perfil, xpGanho));
  
      transacao.update(refMissao, mudancaMissao);
      transacao.update(refPerfil, mudancaPerfil);
      const perfilFinal = { ...perfil, ...mudancaPerfil };
      return {
        missao: { id, ...missao, ...mudancaMissao },
        perfil: perfilProprio(uid, perfilFinal),
        perfilDados: perfilFinal,
        xpGanho,
      };
    }).catch(async (erro) => {
      if (fotoId) await apagarImagem(fotoId).catch(() => {});
      throw erro;
    });
  
    atualizarCachePerfil(uid, resultado.perfilDados);
    return { missao: resultado.missao, perfil: resultado.perfil, xpGanho: resultado.xpGanho };
  }
  
  // ---------- Missões com aprovação ----------
  // O protetor pede para entrar (ou desiste do pedido). Só mexe no próprio uid em "pedidos".
  export async function pedirEntrada(id, missao, querEntrar = true) {
    const usuario = usuarioAtual();
    await updateDoc(doc(db, 'missoes', id), {
      pedidos: querEntrar ? arrayUnion(usuario.uid) : arrayRemove(usuario.uid),
    });
    if (querEntrar) {
      notificar(missao.creatorUid, 'pedidoMissao', {
        missaoId: id,
        texto: missao.title,
        idFixo: `pedidoMissao_${id}_${usuario.uid}`,
      });
    }
  }

  // O líder aceita (o protetor fica liberado para entrar) ou recusa o pedido.
  export async function responderPedido(id, missao, uidPedido, aceitar) {
    const usuario = usuarioAtual();
    if (missao.creatorUid !== usuario.uid) throw new Error('Só o líder da missão responde os pedidos.');
    await updateDoc(doc(db, 'missoes', id), {
      pedidos: arrayRemove(uidPedido),
      ...(aceitar ? { aprovados: arrayUnion(uidPedido) } : {}),
    });
    if (aceitar) {
      notificar(uidPedido, 'missaoAprovada', {
        missaoId: id,
        texto: missao.title,
        idFixo: `missaoAprovada_${id}_${uidPedido}`,
      });
    }
  }

  // ============================ Chat ============================
  
  // Envia uma mensagem (texto e/ou imagem) em qualquer conversa.
  // caminho: onde ficam as mensagens, ex.: ['missoes', id, 'mensagens'], ['times', 'fogo', 'mensagens'].
  // extras: { resposta: {id, autorNome, texto, temImagem}, encaminhada: true } (ver lib/chat.js).
  // post: resumo de uma publicação do Feed compartilhada na conversa (ver resumoPost em feed.js).
  // midia: vídeo/GIF já enviado ({ id, tipo, ... }, ver midias.js).
  // figurinha: { imagemId } · gif: GIF do GIPHY { id, url, largura, altura } (ver figurinhas.js e gifs.js).
  export async function enviarMensagem(
    caminho,
    { texto, imagem, midia = null, midias = null, figurinha = null, gif = null, resposta = null, encaminhada = false, post = null },
    perfil
  ) {
    const usuario = usuarioAtual();
    const conteudo = String(texto || '').trim();
    const listaMidias = (midias?.length ? midias : midia ? [midia] : []).slice(0, 4);
    if (!conteudo && !imagem && !listaMidias.length && !figurinha && !gif && !post) throw new Error('Escreva uma mensagem ou envie uma imagem.');
    if (figurinha && typeof figurinha.imagemId !== 'string') throw new Error('Figurinha inválida.');
    if (gif && !gifValido(gif)) throw new Error('GIF inválido.');
    if (conteudo.length > CHAT.limiteTexto) throw new Error(`A mensagem deve ter no máximo ${CHAT.limiteTexto} caracteres.`);
    if (imagem && (imagem.length > CHAT.limiteImagem || !FORMATO_DATA_URL.test(imagem))) {
      throw new Error('Imagem inválida ou grande demais.');
    }
  
    await addDoc(collection(db, ...caminho), {
      autorUid: usuario.uid,
      autorNome: perfil?.nome || usuario.displayName || 'Protetor',
      autorAnel: perfil?.anel || 'terra',
      autorAvatarId: perfil?.avatarId || null,
      texto: conteudo,
      imagem: imagem || null,
      // midias: lista (até 4). midia = a primeira, para versões antigas do app.
      midias: listaMidias,
      midia: listaMidias[0] || null,
      figurinha: figurinha ? { imagemId: figurinha.imagemId } : null,
      gif: gif ? { id: gif.id || null, url: gif.url, largura: gif.largura || null, altura: gif.altura || null } : null,
      apagada: false,
      resposta: resposta || null,
      encaminhada: Boolean(encaminhada),
      post: post || null,
      criadoEm: new Date().toISOString(),
    });
  }
  
  // Apaga a própria mensagem (fica como "Mensagem apagada").
  export async function apagarMensagem(caminho, mensagemId) {
    usuarioAtual();
    await updateDoc(doc(db, ...caminho, mensagemId), { apagada: true, texto: '', imagem: null, midia: null, midias: [], figurinha: null, gif: null });
  }
  
  // ============================ Amigos ============================
  
  // Id da amizade (e da conversa privada) entre duas pessoas: os dois uids em ordem.
  export const idPar = (a, b) => [a, b].sort().join('_');
  
  // Envia um pedido de amizade (sem sobrescrever uma amizade já aceita ou pendente).
  export async function enviarPedidoAmizade(outroUid) {
    const usuario = usuarioAtual();
    if (outroUid === usuario.uid) throw new Error('Você não pode adicionar a si mesmo.');
  
    const ref = doc(db, 'amizades', idPar(usuario.uid, outroUid));
    try {
      const existente = await getDoc(ref);
      if (existente.exists()) {
        const dados = existente.data();
        if (dados.status === 'aceita') throw new Error('Vocês já são amigos.');
        if (dados.de === usuario.uid) throw new Error('Pedido de amizade já enviado.');
        throw new Error('Esta pessoa já te enviou um pedido de amizade.');
      }
    } catch (erro) {
      // Regras do Firestore podem retornar permission-denied ao ler um documento inexistente.
      if (erro?.code !== 'permission-denied') throw erro;
    }
  
    const usuarios = [usuario.uid, outroUid].sort();
    await setDoc(ref, {
      usuarios,
      de: usuario.uid,
      para: outroUid,
      status: 'pendente',
      criadoEm: new Date().toISOString(),
    });
    notificar(outroUid, 'pedido', { idFixo: `pedido_${usuario.uid}` });
  }
  
  // Aceita um pedido recebido.
  export async function aceitarAmizade(par) {
    const usuario = usuarioAtual();
    await updateDoc(doc(db, 'amizades', par), { status: 'aceita', aceitaEm: new Date().toISOString() });
    notificar(par.split('_').find((uid) => uid !== usuario.uid), 'aceito', { idFixo: `aceito_${usuario.uid}` });
  }
  
  // Recusa, cancela ou desfaz uma amizade.
  export async function removerAmizade(par) {
    usuarioAtual();
    await deleteDoc(doc(db, 'amizades', par));
  }
  
  // Perfis públicos por uid (com cache em memória e deduplicação de requisições).
  export async function carregarPerfisPublicos(uids) {
    const unicos = [...new Set(uids)].filter(Boolean);
    await Promise.all(
      unicos.map(async (uid) => {
        if (cachePerfis.has(uid) && Date.now() - (horaCache.get(uid) || 0) < VALIDADE_CACHE) return;
        if (!promessasPerfis.has(uid)) {
          const promessa = getDoc(refUsuario(uid))
            .then((snap) => {
              if (snap.exists()) atualizarCachePerfil(uid, snap.data());
            })
            .finally(() => {
              promessasPerfis.delete(uid);
            });
          promessasPerfis.set(uid, promessa);
        }
        await promessasPerfis.get(uid);
      })
    );
    return Object.fromEntries(unicos.filter((uid) => cachePerfis.has(uid)).map((uid) => [uid, cachePerfis.get(uid)]));
  }
  

  // Perfil de outro protetor (tela /protetor): dados públicos e as listas usadas
  // nas conquistas e nas missões. Devolve null se a pessoa não existir.
  export async function carregarPerfilVisitado(uid) {
    const snap = await getDoc(refUsuario(uid));
    if (!snap.exists()) return null;
    const dados = snap.data();
    atualizarCachePerfil(uid, dados);
    return {
      ...perfilPublico(uid, dados),
      bio: dados.bio || '',
      engajadas: dados.engajadas || [],
      concluidas: dados.concluidas || [],
      aneisConcluidos: dados.aneisConcluidos || [],
      melhorSequencia: dados.melhorSequencia || 0,
    };
  }

  // Procura protetores pelo nome (busca simples entre os perfis cadastrados).
  export async function buscarProtetores(termo) {
    const busca = String(termo || '').trim().toLowerCase();
    const snap = await getDocs(query(collection(db, 'usuarios'), orderBy('xp', 'desc'), limit(200)));
    return snap.docs
      .map((d) => perfilPublico(d.id, d.data()))
      .filter((p) => !busca || (p.nome || '').toLowerCase().includes(busca))
      .slice(0, 30);
  }