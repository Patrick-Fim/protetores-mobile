import { useLayoutEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { animarTrocaDeAba } from '../lib/transicoes';

// Observa a rota e, quando muda de uma aba para outra, dispara a animação da troca.
export default function TransicaoAbas() {
  const { pathname } = useLocation();
  const anterior = useRef(pathname);

  useLayoutEffect(() => {
    animarTrocaDeAba(anterior.current, pathname);
    anterior.current = pathname;
  }, [pathname]);

  return null;
}
