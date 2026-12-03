import { estiloSequencia } from '../lib/sequencia';

// Selo da sequência: quantos dias seguidos o protetor acessou a plataforma.
// O símbolo muda com o anel: chama (Fogo), planta que cresce (Terra), gota (Água),
// brisa (Vento) e coração (Coração), cada um com a sua animação.
export default function Foguinho({ dias = 0, anel, grande = false, className = '' }) {
  const aceso = dias > 0;
  const estilo = estiloSequencia(anel, dias);
  const Icon = estilo.Icon;
  const rotulo = aceso
    ? `${estilo.titulo}: ${dias} ${dias === 1 ? 'dia seguido' : 'dias seguidos'} na plataforma`
    : estilo.apagado;

  return (
    <span
      title={rotulo}
      className={`inline-flex items-center gap-1.5 rounded-full font-bold ${
        aceso ? estilo.cor : 'bg-foreground/5 text-foreground-muted'
      } ${grande ? 'px-4 py-2 text-lg' : 'px-2.5 py-1 text-xs'} ${className}`}
    >
      <Icon aria-hidden="true" className={aceso ? estilo.animacao : 'opacity-60'} />
      <span aria-hidden="true">{dias}</span>
      <span className="sr-only">{rotulo}</span>
    </span>
  );
}
