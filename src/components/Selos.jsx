import { FaCircleCheck } from 'react-icons/fa6';
import { ligaDe } from '../lib/ligas';

// Selo azul de Protetor verificado.
export function SeloVerificado({ className = '' }) {
  return (
    <FaCircleCheck
      role="img"
      aria-label="Protetor verificado"
      title="Protetor verificado: concluiu missões, é ativo e está há um tempo na comunidade"
      className={`inline shrink-0 text-sky-500 ${className}`}
    />
  );
}

// Selo da liga do mês (Bronze, Prata, Ouro, Diamante).
export function SeloLiga({ xpMes = 0, compacto = false, className = '' }) {
  const liga = ligaDe(xpMes);
  const Icon = liga.Icon;
  return (
    <span
      title={`Liga ${liga.nome} (${xpMes} XP neste mês)`}
      className={`inline-flex shrink-0 items-center gap-1 rounded-full font-bold ${liga.cor} ${compacto ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-xs'} ${className}`}
    >
      <Icon aria-hidden="true" />
      {compacto ? <span className="sr-only">Liga {liga.nome}</span> : `Liga ${liga.nome}`}
    </span>
  );
}
