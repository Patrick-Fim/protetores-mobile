'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from './AuthContext';
import {
  aceitarAmizade,
  carregarPerfisPublicos,
  enviarPedidoAmizade,
  idPar,
  removerAmizade,
} from '../lib/servicos';
import { bloquear, desbloquear, ouvirBloqueios } from '../lib/bloqueios';
import { definirNaoPerturbe, iniciarPresenca, lerNaoPerturbe, ouvirPresencas, statusPresenca } from '../lib/presenca';

const AmigosContext = createContext(null);

// Amizades do usuário logado (em tempo real) e o estado do balão de conversas privadas.
export function AmigosProvider({ children }) {
  const { usuario } = useAuth();
  const [amizades, setAmizades] = useState([]);
  const [perfis, setPerfis] = useState({});
  const [chatAberto, setChatAberto] = useState(false);
  const [conversaCom, setConversaCom] = useState(null);
  const [conversaTime, setConversaTime] = useState(false);
  const [presencas, setPresencas] = useState({});
  const [naoPerturbe, setNaoPerturbeLocal] = useState(lerNaoPerturbe);
  const [agora, setAgora] = useState(() => Date.now());
  const [bloqueados, setBloqueados] = useState([]);

  // Lista de quem o usuário bloqueou (o conteúdo dessas pessoas some do app para ele).
  useEffect(() => {
    if (!usuario) {
      setBloqueados([]);
      return undefined;
    }
    return ouvirBloqueios(usuario.uid, setBloqueados);
  }, [usuario]);

  // Sinal de vida do próprio usuário (online enquanto o app está aberto).
  useEffect(() => {
    if (!usuario) return undefined;
    return iniciarPresenca(usuario.uid);
  }, [usuario]);

  // Relógio para quem parou de mandar sinal passar a aparecer offline.
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 30 * 1000);
    return () => clearInterval(t);
  }, []);

  // Escuta as amizades em que o usuário aparece.
  useEffect(() => {
    if (!usuario) {
      setAmizades([]);
      return undefined;
    }
    const consulta = query(collection(db, 'amizades'), where('usuarios', 'array-contains', usuario.uid));
    return onSnapshot(
      consulta,
      (snap) => setAmizades(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      () => setAmizades([])
    );
  }, [usuario]);

  // Carrega nome, foto e anel de cada pessoa das amizades.
  useEffect(() => {
    if (!usuario || !amizades.length) return;
    const outros = amizades.map((a) => a.usuarios.find((uid) => uid !== usuario.uid));
    carregarPerfisPublicos(outros).then(setPerfis).catch(() => {});
  }, [amizades, usuario]);

  // Presença dos amigos, em tempo real (as regras só deixam ler a de quem tem amizade aceita).
  const chavePresenca = amizades
    .filter((a) => a.status === 'aceita')
    .map((a) => a.usuarios.find((uid) => uid !== usuario?.uid))
    .sort()
    .join(',');
  useEffect(() => {
    if (!usuario || !chavePresenca) {
      setPresencas({});
      return undefined;
    }
    return ouvirPresencas([...chavePresenca.split(',')], setPresencas);
  }, [usuario, chavePresenca]);

  // 'online', 'offline' ou 'ocupado' (não perturbe). O próprio usuário está sempre online aqui.
  const statusDe = useCallback(
    (uid) => {
      if (!uid) return undefined;
      if (uid === usuario?.uid) return naoPerturbe ? 'ocupado' : 'online';
      return statusPresenca(presencas[uid], agora);
    },
    [presencas, agora, naoPerturbe, usuario]
  );

  const alternarNaoPerturbe = useCallback(() => {
    if (!usuario) return;
    const novo = !naoPerturbe;
    setNaoPerturbeLocal(novo);
    definirNaoPerturbe(usuario.uid, novo);
  }, [naoPerturbe, usuario]);

  const outroDe = useCallback((amizade) => amizade.usuarios.find((uid) => uid !== usuario?.uid), [usuario]);

  const listas = useMemo(() => {
    const aceitas = amizades.filter((a) => a.status === 'aceita');
    const pendentes = amizades.filter((a) => a.status === 'pendente');
    return {
      amigos: aceitas.map((a) => ({ par: a.id, uid: outroDe(a), perfil: perfis[outroDe(a)] })),
      recebidos: pendentes.filter((a) => a.para === usuario?.uid).map((a) => ({ par: a.id, uid: a.de, perfil: perfis[a.de] })),
      enviados: pendentes.filter((a) => a.de === usuario?.uid).map((a) => ({ par: a.id, uid: a.para, perfil: perfis[a.para] })),
    };
  }, [amizades, perfis, usuario, outroDe]);

  // Situação da amizade com outra pessoa: 'nenhuma', 'enviado', 'recebido' ou 'amigos'.
  const estadoCom = useCallback(
    (uid) => {
      const amizade = amizades.find((a) => a.id === idPar(usuario?.uid || '', uid));
      if (!amizade) return 'nenhuma';
      if (amizade.status === 'aceita') return 'amigos';
      return amizade.de === usuario?.uid ? 'enviado' : 'recebido';
    },
    [amizades, usuario]
  );

  const abrirConversa = useCallback((uid) => {
    setConversaTime(false);
    setConversaCom(uid);
    setChatAberto(true);
  }, []);

  // Abre o chat do time (anel favorito) dentro do balão de conversas.
  const abrirTime = useCallback(() => {
    setConversaCom(null);
    setConversaTime(true);
    setChatAberto(true);
  }, []);

  const valor = {
    ...listas,
    perfis,
    estadoCom,
    enviarPedido: enviarPedidoAmizade,
    aceitar: aceitarAmizade,
    remover: removerAmizade,
    parCom: (uid) => idPar(usuario?.uid || '', uid),
    chatAberto,
    setChatAberto,
    conversaCom,
    setConversaCom,
    conversaTime,
    setConversaTime,
    abrirConversa,
    abrirTime,
    statusDe,
    naoPerturbe,
    alternarNaoPerturbe,
    bloqueados,
    bloqueou: (uid) => bloqueados.includes(uid),
    bloquear,
    desbloquear,
  };

  return <AmigosContext.Provider value={valor}>{children}</AmigosContext.Provider>;
}

export function useAmigos() {
  const contexto = useContext(AmigosContext);
  if (!contexto) throw new Error('useAmigos precisa estar dentro de <AmigosProvider>.');
  return contexto;
}
