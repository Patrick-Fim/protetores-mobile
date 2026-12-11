import { useCallback, useEffect, useRef, useState } from 'react';

// Animações de abrir e fechar (janelas, menus, painéis). As classes ficam em globals.css
// (seção "Abrir e fechar"); aqui só controlamos QUANDO o elemento sai da tela, para dar
// tempo da animação de saída rodar antes de ele sumir.

export const SAIDA_MS = 220;

export const reduzirMovimento = () =>
  typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

// Para elementos abertos por um estado (aberto = true/false): continua montado durante a
// saída. Devolve [montado, saindo]. Uso:
//   const [montado, saindo] = usePresenca(aberto);
//   {montado && <div className={saindo ? 'saida-escala' : 'animate-scaleUp'}>...}
export function usePresenca(aberto, ms = SAIDA_MS) {
  const [montado, setMontado] = useState(aberto);
  const [saindo, setSaindo] = useState(false);

  useEffect(() => {
    if (aberto) {
      setMontado(true);
      setSaindo(false);
      return undefined;
    }
    setSaindo(true);
    const fim = setTimeout(() => {
      setMontado(false);
      setSaindo(false);
    }, reduzirMovimento() ? 0 : ms);
    return () => clearTimeout(fim);
  }, [aberto, ms]);

  return [aberto || montado, !aberto && montado && saindo];
}

// Para janelas que o componente pai simplesmente tira da tela no onFechar: o fechamento
// (X, fundo, Esc, voltar do Android) primeiro anima a saída e só depois avisa o pai.
// Devolve [saindo, fechar]. "aberto" (opcional) zera o estado quando a janela abre de novo.
export function useSaidaAnimada(onFechar, ms = SAIDA_MS, aberto = true) {
  const [saindo, setSaindo] = useState(false);
  const timer = useRef(null);
  const callback = useRef(onFechar);
  callback.current = onFechar;

  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (aberto) setSaindo(false);
  }, [aberto]);

  const fechar = useCallback(
    (...args) => {
      if (timer.current) return; // já está saindo
      setSaindo(true);
      timer.current = setTimeout(() => {
        timer.current = null;
        callback.current?.(...args);
      }, reduzirMovimento() ? 0 : ms);
    },
    [ms]
  );

  return [saindo, fechar];
}
