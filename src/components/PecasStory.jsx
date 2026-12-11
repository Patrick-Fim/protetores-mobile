import { forwardRef } from 'react';
import { FaMusic } from 'react-icons/fa6';
import { CORES_TEXTO } from '../lib/stories';

// Peças usadas ao criar e ao ver um story, para os dois ficarem iguais.

// "Palco" do story: sempre 9:16, do maior tamanho que couber na altura dada. Os elementos
// ficam em % do palco e as letras em cqw (largura do palco), então a posição e o tamanho
// são os mesmos em qualquer celular.
export const PalcoStory = forwardRef(function PalcoStory({ altura = '100dvh', larguraMax = '100vw', className = '', children, ...props }, ref) {
  return (
    <div
      ref={ref}
      className={`relative overflow-hidden [container-type:inline-size] ${className}`}
      style={{ width: `min(${larguraMax}, calc(${altura} * 9 / 16))`, aspectRatio: '9 / 16' }}
      {...props}
    >
      {children}
    </div>
  );
});

const corClara = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255) > 150;
};
export const tamanhoTexto = (texto = '') => (texto.length <= 24 ? '8cqw' : texto.length <= 70 ? '6.4cqw' : '5.2cqw');

// Visual do texto conforme o estilo (0 caixa escura, 1 caixa colorida, 2 simples com sombra).
export function estiloDoTexto(estilo, cor) {
  const c = CORES_TEXTO[cor] || CORES_TEXTO[0];
  if (estilo === 1) return { background: c, color: corClara(c) ? '#111827' : '#ffffff', borderRadius: '0.6em', padding: '0.2em 0.5em' };
  if (estilo === 2) return { color: c, textShadow: '0 2px 10px rgb(0 0 0 / 0.55), 0 1px 2px rgb(0 0 0 / 0.6)' };
  return { background: 'rgb(0 0 0 / 0.55)', color: c, borderRadius: '0.6em', padding: '0.2em 0.5em' };
}

// Texto posicionado no palco (pos em %, centro do texto).
export const TextoStory = forwardRef(function TextoStory({ texto, estilo, cor, pos, className = '', ...props }, ref) {
  return (
    <p
      ref={ref}
      className={`absolute w-max max-w-[88%] whitespace-pre-wrap break-words text-center font-display font-black leading-tight ${className}`}
      style={{ left: `${pos.x}%`, top: `${pos.y}%`, transform: 'translate(-50%, -50%)', fontSize: tamanhoTexto(texto), ...estiloDoTexto(estilo, cor) }}
      {...props}
    >
      {texto}
    </p>
  );
});

// Figurinha da música: capa, nome, artista e as barrinhas do som.
export const FigurinhaMusica = forwardRef(function FigurinhaMusica({ musica, pos, tocando = false, className = '', ...props }, ref) {
  return (
    <div
      ref={ref}
      className={`absolute flex w-max max-w-[82%] items-center gap-[2.4cqw] rounded-[3.5cqw] bg-white/95 p-[2cqw] pr-[3.5cqw] text-slate-900 shadow-xl ${className}`}
      style={{ left: `${pos.x}%`, top: `${pos.y}%`, transform: 'translate(-50%, -50%)' }}
      {...props}
    >
      <span className="relative block h-[12cqw] w-[12cqw] shrink-0 overflow-hidden rounded-[2.2cqw] bg-slate-200">
        {musica.capa ? (
          <img src={musica.capa} alt="" referrerPolicy="no-referrer" draggable={false} className="h-full w-full object-cover" />
        ) : (
          <FaMusic aria-hidden="true" className="absolute inset-0 m-auto text-[5cqw] text-slate-500" />
        )}
      </span>
      <span className="min-w-0">
        <span className="flex items-center gap-[1.5cqw]">
          <span aria-hidden="true" className={`barras-som ${tocando ? 'tocando' : ''}`}>
            <i /><i /><i /><i />
          </span>
          <span className="truncate text-[3.9cqw] font-black leading-tight">{musica.titulo}</span>
        </span>
        <span className="block truncate text-[3.3cqw] font-semibold leading-tight text-slate-600">{musica.artista}</span>
      </span>
    </div>
  );
});
