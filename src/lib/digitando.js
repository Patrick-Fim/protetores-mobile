// Sabe se a pessoa está digitando em algum campo (o teclado está aberto no celular).
// Usado para esconder o balão de conversas, que senão fica em cima do botão de enviar.
import { useEffect, useState } from 'react';

const TIPOS_SEM_TECLADO = new Set(['checkbox', 'radio', 'range', 'button', 'submit', 'reset', 'file', 'color', 'image']);

export function ehCampoDeTexto(el) {
  if (!el || !(el instanceof HTMLElement)) return false;
  if (el.isContentEditable) return true;
  if (el.tagName === 'TEXTAREA') return true;
  if (el.tagName === 'INPUT') return !TIPOS_SEM_TECLADO.has((el.getAttribute('type') || 'text').toLowerCase());
  return false;
}

export function useDigitando() {
  const [digitando, setDigitando] = useState(() => ehCampoDeTexto(document.activeElement));

  useEffect(() => {
    let timer = null;
    const aoFocar = (e) => {
      clearTimeout(timer);
      if (ehCampoDeTexto(e.target)) setDigitando(true);
    };
    // Espera um instante: ao tocar em "enviar" o foco sai e volta para o campo,
    // e o balão não deve piscar nesse meio-tempo.
    const aoDesfocar = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setDigitando(ehCampoDeTexto(document.activeElement)), 250);
    };
    document.addEventListener('focusin', aoFocar);
    document.addEventListener('focusout', aoDesfocar);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('focusin', aoFocar);
      document.removeEventListener('focusout', aoDesfocar);
    };
  }, []);

  return digitando;
}
