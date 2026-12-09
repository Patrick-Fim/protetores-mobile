// Fotos, vídeos e GIFs: câmera e galeria pedem acesso só quando a pessoa quer usar.
// - No celular (Capacitor): menu "Tirar foto" / "Escolher da galeria" (/ "Vídeo ou GIF").
//   A câmera pede permissão na hora (diálogo do Android). A galeria usa o seletor de fotos
//   do Android, que só entrega a foto escolhida (não precisa liberar acesso a tudo).
// - No navegador: o seletor de arquivos de sempre.
import { useCallback } from 'react';
import { Capacitor } from '@capacitor/core';
import { Camera, MediaTypeSelection } from '@capacitor/camera';
import { useIonActionSheet } from '@ionic/react';
import { camera, images, film } from 'ionicons/icons';
import { desbloquearAudio } from './midias';

const AJUDA_PERMISSAO =
  'Sem acesso à câmera. Para liberar: Configurações do celular > Apps > Protetores da Terra > Permissões > Câmera.';

export const ACEITA_IMAGEM = 'image/*';
export const ACEITA_VIDEO_GIF = 'video/*,image/gif';

const cancelou = (erro) => /cancel/i.test(String(erro?.message || erro));

// Vídeo ou GIF animado: não passam pelo recorte (o recorte transforma tudo em foto parada).
export const ehVideoOuGif = (arquivo) => Boolean(arquivo?.type?.startsWith('video/') || arquivo?.type === 'image/gif');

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
// limite > 1: deixa marcar várias fotos e devolve uma lista.
export async function escolherDaGaleria(limite = 1) {
  try {
    const varias = limite > 1;
    const { results } = await Camera.chooseFromGallery({
      mediaType: MediaTypeSelection.Photo,
      ...(varias ? { allowMultipleSelection: true, limit: limite } : { limit: 1 }),
    });
    if (varias) return Promise.all((results || []).slice(0, limite).map((r, i) => paraArquivo(r.webPath, `imagem-${i + 1}.jpg`)));
    return results?.length ? paraArquivo(results[0].webPath, 'imagem.jpg') : null;
  } catch (erro) {
    if (cancelou(erro)) return null;
    throw erro;
  }
}

// Seletor de arquivos do navegador (também funciona dentro do app: o Android abre o seletor dele).
// O <input> precisa estar NA PÁGINA enquanto o seletor está aberto: no iPhone (Safari), um input
// solto é descartado da memória e o "change" nunca chega — a foto escolhida não era anexada
// na primeira vez. Também ouvimos "input" e "cancel" para nunca deixar a promessa pendurada.
// multiplos: devolve uma lista (File[]) em vez de um arquivo só.
export function escolherArquivo(aceita = ACEITA_IMAGEM, { multiplos = false } = {}) {
  return new Promise((resolver) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = aceita;
    input.multiple = multiplos;
    input.setAttribute('aria-hidden', 'true');
    input.tabIndex = -1;
    input.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;pointer-events:none;';
    document.body.appendChild(input);

    let terminou = false;
    const terminar = (arquivos) => {
      if (terminou) return;
      terminou = true;
      const lista = [...(arquivos || [])];
      resolver(multiplos ? lista : lista[0] || null);
      // Remove depois: alguns navegadores ainda leem o input logo após o evento.
      setTimeout(() => input.remove(), 1000);
    };
    const aoEscolher = () => terminar(input.files);
    input.addEventListener('change', aoEscolher);
    input.addEventListener('input', aoEscolher);
    input.addEventListener('cancel', () => terminar(null));
    input.click();
  });
}

// Hook: devolve abrir(), que pergunta câmera ou galeria e entrega um File em onArquivo.
// Com { videoEGif: true } também oferece escolher um vídeo ou GIF (sem recorte).
// Com { maxFotos: n } a galeria deixa marcar até n fotos; uma escolha com vários arquivos vai
// inteira para onVarios(lista), se existir (senão, um por um para onArquivo).
// Erros (ex.: permissão negada) vão para onErro com uma explicação de como liberar.
export function useEscolherFoto(onArquivo, onErro, { videoEGif = false, maxFotos = 1, onVarios } = {}) {
  const [mostrarMenu] = useIonActionSheet();

  return useCallback(() => {
    // Ainda dentro do toque: libera o áudio para a compressão de vídeo manter o som (iPhone).
    if (videoEGif) desbloquearAudio();
    const entregar = async (obter) => {
      try {
        const resultado = await obter();
        // Uma lista (vários vídeos/GIFs) ou um arquivo só.
        const lista = Array.isArray(resultado) ? resultado : resultado ? [resultado] : [];
        if (onVarios && lista.length > 1) onVarios(lista);
        else lista.forEach((arquivo) => onArquivo(arquivo));
      } catch (erro) {
        onErro?.(erro.message || 'Não foi possível abrir o arquivo.');
      }
    };

    if (!Capacitor.isNativePlatform()) {
      return entregar(() =>
        videoEGif || maxFotos > 1
          ? escolherArquivo(videoEGif ? `${ACEITA_IMAGEM},${ACEITA_VIDEO_GIF}` : ACEITA_IMAGEM, { multiplos: true })
          : escolherArquivo(ACEITA_IMAGEM)
      );
    }

    mostrarMenu({
      header: videoEGif ? 'Adicionar foto, vídeo ou GIF' : 'Adicionar foto',
      subHeader: 'A câmera só é usada quando você escolhe tirar uma foto.',
      buttons: [
        { text: 'Tirar foto', icon: camera, handler: () => entregar(tirarFoto) },
        { text: 'Escolher da galeria', icon: images, handler: () => entregar(() => escolherDaGaleria(maxFotos)) },
        // O seletor de arquivos entrega o arquivo original (o da galeria transformaria o GIF em foto).
        ...(videoEGif ? [{ text: 'Vídeo ou GIF', icon: film, handler: () => entregar(() => escolherArquivo(ACEITA_VIDEO_GIF, { multiplos: true })) }] : []),
        { text: 'Cancelar', role: 'cancel' },
      ],
    });
  }, [mostrarMenu, onArquivo, onErro, videoEGif, maxFotos, onVarios]);
}
