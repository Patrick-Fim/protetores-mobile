import { useEffect, useLayoutEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { animarTrocaDeAba } from '../lib/transicoes';

// Observa a rota e, quando muda de uma aba para outra, dispara a animação da troca.
// Também mede a barra de abas (fica mais alta com fonte grande) e guarda em --altura-abas,
// para o balão do chat ficar sempre logo acima dela, sem cobrir "Perfil".
export default function TransicaoAbas() {
  const { pathname } = useLocation();
  const anterior = useRef(pathname);

  useLayoutEffect(() => {
    animarTrocaDeAba(anterior.current, pathname);
    anterior.current = pathname;
  }, [pathname]);

  useEffect(() => {
    let observador;
    const medir = (barra) => document.documentElement.style.setProperty('--altura-abas', `${barra.getBoundingClientRect().height}px`);
    const procurar = setInterval(() => {
      const barra = document.querySelector('ion-tab-bar');
      if (!barra) return;
      clearInterval(procurar);
      medir(barra);
      observador = new ResizeObserver(() => medir(barra));
      observador.observe(barra);
    }, 200);
    return () => {
      clearInterval(procurar);
      observador?.disconnect();
    };
  }, []);

  return null;
}
