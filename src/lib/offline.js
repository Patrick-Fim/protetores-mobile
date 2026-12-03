// Modo offline: saber se há internet e guardar denúncias para enviar depois.
import { useEffect, useState } from 'react';

const CHAVE_FILA = 'fila-denuncias';
const EVENTO_FILA = 'fila-denuncias-mudou';

export function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const ligar = () => setOnline(true);
    const desligar = () => setOnline(false);
    window.addEventListener('online', ligar);
    window.addEventListener('offline', desligar);
    return () => {
      window.removeEventListener('online', ligar);
      window.removeEventListener('offline', desligar);
    };
  }, []);
  return online;
}

// Falha por falta de conexão (e não por erro de validação ou permissão)?
export const ehErroDeConexao = (erro) =>
  !navigator.onLine ||
  erro instanceof TypeError ||
  /network|failed to fetch|offline|unavailable|internet|conex/i.test(String(erro?.message || erro?.code || ''));

export function lerFila() {
  try {
    return JSON.parse(localStorage.getItem(CHAVE_FILA) || '[]');
  } catch {
    return [];
  }
}

function gravarFila(fila) {
  try {
    localStorage.setItem(CHAVE_FILA, JSON.stringify(fila));
  } catch {
    // Memória do aparelho cheia (foto grande): guarda sem a foto.
    localStorage.setItem(CHAVE_FILA, JSON.stringify(fila.map((item) => ({ ...item, capa: null, semFoto: true }))));
  }
  window.dispatchEvent(new Event(EVENTO_FILA));
}

export function guardarDenuncia(formulario, capa, uid) {
  const fila = lerFila();
  fila.push({ id: `${Date.now()}`, uid, formulario, capa: capa || null, criadoEm: new Date().toISOString() });
  gravarFila(fila);
}

export function removerDaFila(id) {
  gravarFila(lerFila().filter((item) => item.id !== id));
}

export function useFila(uid) {
  const [fila, setFila] = useState(() => lerFila());
  useEffect(() => {
    const atualizar = () => setFila(lerFila());
    window.addEventListener(EVENTO_FILA, atualizar);
    window.addEventListener('storage', atualizar);
    return () => {
      window.removeEventListener(EVENTO_FILA, atualizar);
      window.removeEventListener('storage', atualizar);
    };
  }, []);
  return uid ? fila.filter((item) => item.uid === uid) : fila;
}
