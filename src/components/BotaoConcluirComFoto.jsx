import { useState } from 'react';
import { FaCamera } from 'react-icons/fa6';
import Button from './Button';
import { PROPORCOES, useEscolherERecortar } from './RecortarImagem';
import { comprimirImagem } from '../lib/imagens';

// Concluir missão pede uma foto de comprovação (o "depois" do lugar).
// Toque -> câmera/galeria -> recorte -> onConcluir(fotoDataUrl).
export default function BotaoConcluirComFoto({ onConcluir, onErro, ocupado = false, rotulo = 'Concluir com foto', size }) {
  const [preparando, setPreparando] = useState(false);

  const escolher = async (arquivo) => {
    try {
      setPreparando(true);
      await onConcluir(await comprimirImagem(arquivo, 'chat'));
    } catch (erro) {
      onErro?.(erro.message);
    } finally {
      setPreparando(false);
    }
  };

  const [abrirFoto, janelaRecorte] = useEscolherERecortar(escolher, (m) => onErro?.(m), {
    proporcoes: [PROPORCOES.paisagem, PROPORCOES.original, PROPORCOES.quadrado],
  });

  return (
    <>
      {janelaRecorte}
      <Button variant="ecological" size={size} disabled={ocupado || preparando} onClick={abrirFoto}>
        <FaCamera aria-hidden="true" />
        {ocupado || preparando ? 'Enviando foto...' : rotulo}
      </Button>
    </>
  );
}
