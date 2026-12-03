import { Link } from 'react-router-dom';
import { normalizarTag } from '../lib/feed';
import LinkPerfil from './LinkPerfil';

// Texto com as #hashtags viradas em links para o feed daquela tag
// e as @menções (as que estão em "mencoes") viradas em links para o perfil.
export default function TextoComTags({ texto, mencoes = [] }) {
  const porHandle = new Map((mencoes || []).map((m) => [String(m.handle).toLowerCase(), m.uid]));
  const partes = String(texto || '').split(/(#[\p{L}\p{N}_]{2,30}|@[\p{L}\p{N}_]{2,40})/gu);
  return partes.map((parte, i) => {
    if (i % 2 === 0) return parte;
    if (parte.startsWith('@')) {
      const uid = porHandle.get(parte.slice(1).toLowerCase());
      if (!uid) return parte;
      return (
        <LinkPerfil key={i} uid={uid} className="font-semibold text-primary-text no-underline hover:underline">
          {parte}
        </LinkPerfil>
      );
    }
    return (
      <Link
        key={i}
        to={`/feed?tag=${encodeURIComponent(normalizarTag(parte))}`}
        onClick={(e) => e.stopPropagation()}
        className="font-semibold text-primary-text no-underline hover:underline"
      >
        {parte}
      </Link>
    );
  });
}
