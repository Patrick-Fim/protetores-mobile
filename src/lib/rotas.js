import { useRef } from 'react';
import { useLocation } from 'react-router-dom';

// O Ionic mantém as telas anteriores montadas (escondidas) para voltar rápido, e elas
// continuam recebendo a URL atual. Sem estes cuidados, a tela da missão, escondida,
// leria "/feed" sem ?id= e tentaria abrir "missoes//mensagens" (erro), ou o Login
// escondido redirecionaria o usuário de qualquer lugar.

// true só quando esta tela é a que está aberta.
export function useTelaAtiva(caminho) {
  return useLocation().pathname === caminho;
}

// Lê um parâmetro da URL (?id=...) só enquanto a tela está aberta;
// escondida, mantém o último valor (a tela não recarrega nem quebra).
export function useParametro(caminho, nome) {
  const { pathname, search } = useLocation();
  const valor = useRef('');
  if (pathname === caminho) valor.current = new URLSearchParams(search).get(nome) || '';
  return valor.current;
}
