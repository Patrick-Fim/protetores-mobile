import { Link } from 'react-router-dom';
import { normalizarTag } from '../lib/feed';

// Texto da publicação com as #hashtags viradas em links para o feed daquela tag.
export default function TextoComTags({ texto }) {
  const partes = String(texto || '').split(/(#[\p{L}\p{N}_]{2,30})/gu);
  return partes.map((parte, i) =>
    i % 2 === 1 ? (
      <Link
        key={i}
        to={`/feed?tag=${encodeURIComponent(normalizarTag(parte))}`}
        onClick={(e) => e.stopPropagation()}
        className="font-semibold text-primary-text no-underline hover:underline"
      >
        {parte}
      </Link>
    ) : (
      parte
    )
  );
}
