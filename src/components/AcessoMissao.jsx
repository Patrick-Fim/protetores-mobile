import { FaLockOpen, FaRing, FaUserShield } from 'react-icons/fa6';
import { ACESSOS, acessoDe } from '../lib/missoes';

const ICONES = { aberta: FaLockOpen, anel: FaRing, aprovacao: FaUserShield };

// Selo pequeno com o tipo de acesso (só aparece em missões fechadas).
export function SeloAcesso({ missao, className = '' }) {
  const acesso = acessoDe(missao);
  if (acesso === 'aberta') return null;
  const Icon = ICONES[acesso];
  const { label } = ACESSOS.find((a) => a.id === acesso);
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full bg-foreground/10 px-2.5 py-1 text-xs font-bold text-foreground ${className}`}>
      <Icon aria-hidden="true" /> {label}
    </span>
  );
}

// Escolha de quem pode entrar (formulário de criar e de editar missão).
export function SeletorAcesso({ valor, onChange, nome = 'acesso' }) {
  const atual = acessoDe({ acesso: valor });
  return (
    <fieldset>
      <legend className="text-sm font-bold text-foreground">Quem pode entrar</legend>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {ACESSOS.map((a) => {
          const marcado = atual === a.id;
          const Icon = ICONES[a.id];
          return (
            <label
              key={a.id}
              className={`flex cursor-pointer flex-col items-center gap-1 rounded-xl border-2 px-1 py-2 text-center transition focus-within:ring-2 focus-within:ring-primary ${
                marcado ? 'border-primary bg-primary/10' : 'border-border hover:border-primary/40'
              }`}
            >
              <input type="radio" name={nome} value={a.id} checked={marcado} onChange={() => onChange(a.id)} className="sr-only" />
              <Icon aria-hidden="true" className="text-lg text-primary-text" />
              <span className="text-[11px] font-bold text-foreground">{a.label}</span>
            </label>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-foreground-muted">{ACESSOS.find((a) => a.id === atual).descricao}</p>
    </fieldset>
  );
}
