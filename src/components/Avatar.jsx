import { getRing } from '../lib/rings';
import { STATUS } from '../lib/presenca';
import { classeItem } from '../lib/loja';
import ImagemSalva from './ImagemSalva';

const TAMANHOS = {
  sm: 'h-8 w-8 text-xs',
  md: 'h-11 w-11 text-sm',
  lg: 'h-24 w-24 text-3xl',
  xl: 'h-28 w-28 text-4xl',
};

const BOLINHA = {
  sm: 'h-2.5 w-2.5 ring-2',
  md: 'h-3 w-3 ring-2',
  lg: 'h-5 w-5 ring-4 bottom-1 right-1',
  xl: 'h-6 w-6 ring-4 bottom-1.5 right-1.5',
};

// Avatar do protetor: a foto de perfil (fotoId) ou, sem foto, as iniciais na cor do anel favorito.
// status ('online' | 'offline' | 'ocupado'): bolinha verde, cinza ou vermelha no canto.
// moldura: id de uma moldura da loja (contorno colorido).
export default function Avatar({ nome = '', anel, fotoId, tamanho = 'md', className = '', status, moldura }) {
  const ring = getRing(anel);
  const comBolinha = Boolean(status && STATUS[status]);
  const classeMoldura = classeItem(moldura);
  // Com bolinha ou moldura, as classes de posição (margens, z-index) vão para o invólucro.
  const classeImagem = comBolinha || classeMoldura ? '' : className;

  let imagem;
  if (fotoId) {
    imagem = (
      <ImagemSalva
        id={fotoId}
        alt=""
        aria-hidden="true"
        className={`inline-block shrink-0 rounded-full object-cover ring-2 ring-background ${ring.bg} ${TAMANHOS[tamanho]} ${classeImagem}`}
      />
    );
  } else {
    const iniciais =
      nome
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((parte) => parte[0]?.toUpperCase())
        .join('') || '?';
    imagem = (
      <span
        aria-hidden="true"
        className={`inline-flex shrink-0 items-center justify-center rounded-full font-display font-black text-white ring-2 ring-background dark:text-slate-950 ${ring.bg} ${TAMANHOS[tamanho]} ${classeImagem}`}
      >
        {iniciais}
      </span>
    );
  }

  if (classeMoldura) {
    imagem = (
      <span className={`inline-flex h-fit w-fit shrink-0 rounded-full ${tamanho === 'sm' ? 'p-1' : tamanho === 'md' ? 'p-[5px]' : 'p-[7px]'} ${classeMoldura} ${comBolinha ? '' : className}`}>
        {imagem}
      </span>
    );
  }

  if (!comBolinha) return imagem;

  return (
    <span className={`relative inline-flex h-fit w-fit shrink-0 rounded-full ${className}`}>
      {imagem}
      <span
        title={STATUS[status].rotulo}
        className={`absolute bottom-0 right-0 rounded-full ring-background ${STATUS[status].cor} ${BOLINHA[tamanho]}`}
      >
        <span className="sr-only">{STATUS[status].rotulo}</span>
      </span>
    </span>
  );
}
