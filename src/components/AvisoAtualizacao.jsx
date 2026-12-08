import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Capacitor } from '@capacitor/core';
import { FaRotateRight } from 'react-icons/fa6';
import { raizPortal } from '../lib/portal';

const INTERVALO = 5 * 60 * 1000;

// Arquivo principal do app que está rodando agora (ex.: /assets/index-abc123.js).
const scriptAtual = () =>
  [...document.querySelectorAll('script[type="module"][src]')].map((s) => new URL(s.src).pathname).find((p) => /\/assets\/index-.*\.js$/.test(p)) || null;

// Pergunta ao servidor qual é o arquivo principal da versão publicada.
async function scriptPublicado() {
  const resposta = await fetch(`/index.html?v=${Date.now()}`, { cache: 'no-store' });
  if (!resposta.ok) return null;
  return (await resposta.text()).match(/\/assets\/index-[^"']+\.js/)?.[0] || null;
}

// Faixa "Nova versão disponível" na versão web (iPhone/navegador).
// Confere ao voltar para o app e a cada 5 minutos; tocar recarrega na versão nova.
// No APK não aparece: lá o app vem dentro do próprio instalador.
export default function AvisoAtualizacao() {
  const [novaVersao, setNovaVersao] = useState(false);

  useEffect(() => {
    if (Capacitor.isNativePlatform() || import.meta.env.DEV) return undefined;
    const atual = scriptAtual();
    if (!atual) return undefined;

    const conferir = async () => {
      if (document.visibilityState !== 'visible' || !navigator.onLine) return;
      try {
        const publicado = await scriptPublicado();
        if (publicado && publicado !== atual) setNovaVersao(true);
      } catch {
        // Sem internet agora: confere na próxima vez.
      }
    };

    conferir();
    const timer = setInterval(conferir, INTERVALO);
    document.addEventListener('visibilitychange', conferir);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', conferir);
    };
  }, []);

  if (!novaVersao) return null;

  return createPortal(
    <div className="pointer-events-none fixed inset-x-0 top-[calc(var(--ion-safe-area-top)+0.5rem)] z-[200] flex justify-center px-4">
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="pointer-events-auto flex cursor-pointer items-center gap-2 rounded-full bg-primary-dark px-4 py-2.5 text-sm font-bold text-white shadow-xl animate-fadeIn dark:text-slate-950"
      >
        <FaRotateRight aria-hidden="true" /> Nova versão disponível · toque para atualizar
      </button>
    </div>,
    raizPortal()
  );
}
