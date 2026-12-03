import { FaLock } from 'react-icons/fa6';
import { CONQUISTAS } from '../lib/gamificacao';

// Conquistas de um protetor (calculadas do perfil): desbloqueadas em dourado, as outras com cadeado.
export function listarConquistas(perfil) {
  return CONQUISTAS.map((c) => ({ ...c, desbloqueada: c.teste(perfil) }));
}

export default function GradeConquistas({ perfil, className = 'mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5' }) {
  return (
    <ul className={className}>
      {listarConquistas(perfil).map(({ id, titulo, descricao, Icon, desbloqueada }) => (
        <li
          key={id}
          title={descricao}
          className={`flex flex-col items-center rounded-2xl border p-4 text-center transition ${
            desbloqueada ? 'border-amber-500/40 bg-amber-500/10' : 'border-border bg-background opacity-60'
          }`}
        >
          <span
            className={`flex h-12 w-12 items-center justify-center rounded-full text-xl ${
              desbloqueada ? 'bg-linear-to-br from-amber-300 to-amber-500 text-amber-950 shadow-md' : 'bg-foreground/10 text-foreground-muted'
            }`}
          >
            {desbloqueada ? <Icon aria-hidden="true" /> : <FaLock aria-hidden="true" />}
          </span>
          <p className="mt-3 text-xs font-bold text-foreground">{titulo}</p>
          <p className="mt-1 text-[11px] leading-snug text-foreground-muted">{descricao}</p>
          <span className="sr-only">{desbloqueada ? 'Desbloqueada' : 'Bloqueada'}</span>
        </li>
      ))}
    </ul>
  );
}
