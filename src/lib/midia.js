// Fotos: câmera e galeria pedem acesso só quando a pessoa quer usar.
// - No celular (Capacitor): menu "Tirar foto" / "Escolher da galeria".
//   A câmera pede permissão na hora (diálogo do Android). A galeria usa o seletor de fotos
//   do Android, que só entrega a foto escolhida (não precisa liberar acesso a tudo).
// - No navegador: o seletor de arquivos de sempre.
import { useCallback } from 'react';
import { Capacitor } from '@capacitor/core';
import { Camera, MediaTypeSelection } from '@capacitor/camera';
import { useIonActionSheet } from '@ionic/react';
import { camera, images } from 'ionicons/icons';

const AJUDA_PERMISSAO =
  'Sem acesso à câmera. Para liberar: Configurações do celular > Apps > Protetores da Terra > Permissões > Câmera.';

const cancelou = (erro) => /cancel/i.test(String(erro?.message || erro));

async function paraArquivo(caminho, nome) {
  const blob = await (await fetch(caminho)).blob();
  return new File([blob], nome, { type: blob.type || 'image/jpeg' });
}

// Pede permissão da câmera (se ainda não tiver) e tira a foto. null = cancelou.
export async function tirarFoto() {
  let status = await Camera.checkPermissions();
  if (status.camera !== 'granted') status = await Camera.requestPermissions({ permissions: ['camera'] });
  if (status.camera !== 'granted') throw new Error(AJUDA_PERMISSAO);
  try {
    const foto = await Camera.takePhoto({ quality: 85, targetWidth: 1600, targetHeight: 1600, correctOrientation: true });
    return paraArquivo(foto.webPath, 'foto.jpg');
  } catch (erro) {
    if (cancelou(erro)) return null;
    throw erro;
  }
}

// Abre a galeria (seletor de fotos do Android). null = cancelou.
export async function escolherDaGaleria() {
  try {
    const { results } = await Camera.chooseFromGallery({ mediaType: MediaTypeSelection.Photo, limit: 1 });
    return results?.length ? paraArquivo(results[0].webPath, 'imagem.jpg') : null;
  } catch (erro) {
    if (cancelou(erro)) return null;
    throw erro;
  }
}

// Navegador: abre o seletor de arquivos.
function escolherArquivoNoNavegador() {
  return new Promise((resolver) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = () => resolver(input.files?.[0] || null);
    input.click();
  });
}

// Hook: devolve abrir(), que pergunta câmera ou galeria e entrega um File em onArquivo.
// Erros (ex.: permissão negada) vão para onErro com uma explicação de como liberar.
export function useEscolherFoto(onArquivo, onErro) {
  const [mostrarMenu] = useIonActionSheet();

  return useCallback(() => {
    const entregar = async (obter) => {
      try {
        const arquivo = await obter();
        if (arquivo) onArquivo(arquivo);
      } catch (erro) {
        onErro?.(erro.message || 'Não foi possível abrir a imagem.');
      }
    };

    if (!Capacitor.isNativePlatform()) return entregar(escolherArquivoNoNavegador);

    mostrarMenu({
      header: 'Adicionar foto',
      subHeader: 'A câmera só é usada quando você escolhe tirar uma foto.',
      buttons: [
        { text: 'Tirar foto', icon: camera, handler: () => entregar(tirarFoto) },
        { text: 'Escolher da galeria', icon: images, handler: () => entregar(escolherDaGaleria) },
        { text: 'Cancelar', role: 'cancel' },
      ],
    });
  }, [mostrarMenu, onArquivo, onErro]);
}
