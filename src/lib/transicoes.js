import { createAnimation } from '@ionic/react';

// Transição ao entrar numa tela (missão, post, time...): a nova tela desliza um pouco da
// direita enquanto aparece, e a anterior recua de leve e some mais rápido (assim as duas
// não ficam embaralhadas). Ao voltar, o movimento é o inverso. Curva longa e suave no fim.
const DURACAO = 460;
const DURACAO_SAIDA = 260;
const CURVA = 'cubic-bezier(0.22, 1, 0.36, 1)';
const CURVA_SAIDA = 'cubic-bezier(0.4, 0, 0.9, 0.6)';

export function animacaoNavegacao(_base, { enteringEl, leavingEl, direction }) {
  const voltar = direction === 'back';
  const reduzir = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const frente = 'translateX(36px) scale(0.985)';
  const atras = 'translateX(-20px) scale(0.985)';

  const entrando = createAnimation()
    .addElement(enteringEl)
    .beforeRemoveClass('ion-page-invisible')
    .fromTo('opacity', '0', '1')
    .fromTo('transform', reduzir ? 'none' : voltar ? atras : frente, 'none');

  const geral = createAnimation()
    .duration(reduzir ? 120 : DURACAO)
    .easing(CURVA)
    .addAnimation(entrando);

  if (leavingEl) {
    geral.addAnimation(
      createAnimation()
        .addElement(leavingEl)
        .duration(reduzir ? 120 : DURACAO_SAIDA)
        .easing(CURVA_SAIDA)
        .fromTo('opacity', '1', '0')
        .fromTo('transform', 'none', reduzir ? 'none' : voltar ? frente : atras)
    );
  }
  return geral;
}

// Ordem das abas, para saber se a troca vai para a direita ou para a esquerda.
export const ORDEM_ABAS = ['inicio', 'missoes', 'feed', 'ranking', 'perfil'];

const ROTA_ABA = { '/': 'inicio', '/missoes': 'missoes', '/feed': 'feed', '/ranking': 'ranking', '/perfil': 'perfil' };
export const abaDaRota = (caminho) => ROTA_ABA[caminho] || null;

// Troca entre duas abas: marca no <html> a direção; o CSS (globals.css) anima a tela que aparece.
// (Entrar e voltar de telas internas já é animado pelo animacaoNavegacao.)
let limpar;
export function animarTrocaDeAba(caminhoAnterior, caminhoNovo) {
  const de = abaDaRota(caminhoAnterior);
  const para = abaDaRota(caminhoNovo);
  if (!de || !para || de === para) return;
  const html = document.documentElement;
  html.dataset.aba = ORDEM_ABAS.indexOf(para) > ORDEM_ABAS.indexOf(de) ? 'direita' : 'esquerda';
  clearTimeout(limpar);
  limpar = setTimeout(() => delete html.dataset.aba, 450);
}
