import { createAnimation } from '@ionic/react';

// Transição ao entrar numa tela (missão, post, time...): a nova tela vem da direita
// crescendo levemente, como se estivéssemos "entrando" nela; a anterior recua.
// Ao voltar, o movimento é o inverso.
const DURACAO = 340;
const CURVA = 'cubic-bezier(0.32, 0.72, 0, 1)';

export function animacaoNavegacao(_base, { enteringEl, leavingEl, direction }) {
  const voltar = direction === 'back';  const longe = 'translateX(48px) scale(0.94)';
  const atras = 'translateX(-32px) scale(0.98)';

  const entrando = createAnimation()
    .addElement(enteringEl)
    .beforeRemoveClass('ion-page-invisible')
    .fromTo('opacity', '0', '1')
    .fromTo('transform', voltar ? atras : longe, 'translateX(0) scale(1)');

  const geral = createAnimation().duration(DURACAO).easing(CURVA).addAnimation(entrando);

  if (leavingEl) {
    geral.addAnimation(
      createAnimation()
        .addElement(leavingEl)
        .fromTo('opacity', '1', '0')
        .fromTo('transform', 'translateX(0) scale(1)', voltar ? longe : atras)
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
