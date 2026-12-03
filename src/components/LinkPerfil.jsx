import { Link } from 'react-router-dom';
import { linkPerfil } from '../lib/perfis';

// Envolve nome/avatar de um protetor com o link para o perfil dele.
// Não deixa o toque "vazar" para o cartão por baixo (ex.: abrir o post).
export default function LinkPerfil({ uid, children, className = '', onClick, ...props }) {
  if (!uid) return <span className={className}>{children}</span>;
  return (
    <Link
      to={linkPerfil(uid)}
      onClick={(e) => {
        e.stopPropagation();
        onClick?.(e);
      }}
      className={className}
      {...props}
    >
      {children}
    </Link>
  );
}
