// Presença: quem está online agora.
// Cada pessoa grava em presenca/{uid} { online, visto, naoPerturbe } enquanto usa o app:
// um "sinal de vida" a cada minuto com o app aberto e online=false quando sai ou minimiza.
// Se o app fechar de repente (sem avisar), o sinal para e depois de ~2,5 min a pessoa aparece offline.
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { App as AppNativo } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { db } from './firebase';

const INTERVALO = 60 * 1000;
const LIMITE_SEM_SINAL = 150 * 1000;
const CHAVE_NAO_PERTURBE = 'nao-perturbe';

export const STATUS = {
  online: { rotulo: 'Online', cor: 'bg-green-500' },
  offline: { rotulo: 'Offline', cor: 'bg-slate-400 dark:bg-slate-500' },
  ocupado: { rotulo: 'Não perturbe', cor: 'bg-red-500' },
};

export const lerNaoPerturbe = () => localStorage.getItem(CHAVE_NAO_PERTURBE) === '1';

function gravar(uid, dados) {
  return setDoc(doc(db, 'presenca', uid), { ...dados, visto: serverTimestamp() }, { merge: true }).catch(() => {});
}

export const marcarOffline = (uid) => gravar(uid, { online: false });

// Liga o sinal de vida do usuário logado. Devolve a função que desliga (logout).
export function iniciarPresenca(uid) {
  let timer = null;
  let ativo = false;

  const ficarOnline = () => {
    if (ativo) return;
    ativo = true;
    gravar(uid, { online: true, naoPerturbe: lerNaoPerturbe() });
    timer = setInterval(() => gravar(uid, { online: true }), INTERVALO);
  };
  const ficarOffline = () => {
    if (!ativo) return;
    ativo = false;
    clearInterval(timer);
    gravar(uid, { online: false });
  };
  const aoMudarVisibilidade = () => (document.visibilityState === 'visible' ? ficarOnline() : ficarOffline());

  if (document.visibilityState === 'visible') ficarOnline();
  document.addEventListener('visibilitychange', aoMudarVisibilidade);
  window.addEventListener('pagehide', ficarOffline);

  let ouvinteNativo = null;
  if (Capacitor.isNativePlatform()) {
    AppNativo.addListener('appStateChange', ({ isActive }) => (isActive ? ficarOnline() : ficarOffline()))
      .then((h) => (ouvinteNativo = h))
      .catch(() => {});
  }

  return () => {
    ficarOffline();
    document.removeEventListener('visibilitychange', aoMudarVisibilidade);
    window.removeEventListener('pagehide', ficarOffline);
    ouvinteNativo?.remove();
  };
}

// Liga/desliga o "não perturbe" (fica salvo no aparelho e visível para os amigos).
export function definirNaoPerturbe(uid, valor) {
  localStorage.setItem(CHAVE_NAO_PERTURBE, valor ? '1' : '0');
  return gravar(uid, { naoPerturbe: valor, online: document.visibilityState === 'visible' });
}

// Escuta a presença de várias pessoas. aoMudar recebe { uid: dados }.
export function ouvirPresencas(uids, aoMudar) {
  const dados = {};
  const cancelar = [...new Set(uids)].filter(Boolean).map((uid) =>
    onSnapshot(
      doc(db, 'presenca', uid),
      (snap) => {
        dados[uid] = snap.exists() ? snap.data() : null;
        aoMudar({ ...dados });
      },
      () => {}
    )
  );
  return () => cancelar.forEach((c) => c());
}

// 'online', 'offline' ou 'ocupado' (não perturbe, só quando está com o app aberto).
export function statusPresenca(dados, agora = Date.now()) {
  if (!dados) return 'offline';
  const visto = dados.visto?.toMillis?.() ?? agora;
  const online = dados.online && agora - visto < LIMITE_SEM_SINAL;
  if (!online) return 'offline';
  return dados.naoPerturbe ? 'ocupado' : 'online';
}
