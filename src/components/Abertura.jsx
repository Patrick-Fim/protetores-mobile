import { useEffect, useState } from 'react';

const DURACAO = 1900; // tempo da logo na tela antes de abrir o app
const SAIDA = 450; // tempo do "zoom" de saída

// Animação de abertura: a logo surge girando com um brilho, o nome aparece
// e a tela dá um zoom para dentro do app. Tocar pula a animação.
// Mesmo visual do index.html (#abertura-estatica), para a troca não piscar.
export default function Abertura() {
  const [fase, setFase] = useState(() => (sessionStorage.getItem('abertura-vista') ? 'fim' : 'entrando'));

  useEffect(() => {
    document.getElementById('abertura-estatica')?.remove();
    if (fase === 'fim') return;
    sessionStorage.setItem('abertura-vista', '1');
    const t1 = setTimeout(() => setFase('saindo'), DURACAO);
    return () => clearTimeout(t1);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (fase !== 'saindo') return;
    const t2 = setTimeout(() => setFase('fim'), SAIDA);
    return () => clearTimeout(t2);
  }, [fase]);

  if (fase === 'fim') return null;

  return (
    <div
      onClick={() => setFase('saindo')}
      aria-hidden="true"
      className={`abertura fixed inset-0 z-[250] flex flex-col items-center justify-center ${fase === 'saindo' ? 'abertura-saindo' : ''}`}
    >
      <div className="abertura-logo relative">
        <span className="abertura-brilho absolute inset-0 rounded-full" />
        <img src="/logo-app.webp" alt="" className="relative h-36 w-36 rounded-[2rem] shadow-2xl" draggable={false} />
      </div>
      <p className="abertura-titulo mt-6 font-display text-2xl font-bold text-white">Protetores da Terra</p>
      <p className="abertura-sub mt-1 text-sm font-semibold tracking-wide text-white/60">Movimento Ambiental</p>
    </div>
  );
}
