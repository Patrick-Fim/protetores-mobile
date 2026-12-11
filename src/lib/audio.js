// Mensagens de áudio do chat (gravadas no próprio aparelho).
//
// O áudio é gravado em Opus (WebM no Android e no Chrome; MP4 no iPhone) a 32 kbps:
// 1 minuto ocupa uns 240 KB, então cabe num ou dois pedaços da coleção "midias"
// (o mesmo armazenamento dos vídeos, ver midias.js), com tipo 'audio'.
// No app (Android), o microfone pede a permissão do sistema na primeira gravação.

export const AUDIO = {
  duracaoMaxima: 180, // segundos (3 minutos)
  duracaoMinima: 1, // menos que isso foi toque sem querer
  bitsPorSegundo: 32000,
};

const FORMATOS = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/webm'];

export const gravacaoSuportada = () =>
  typeof window !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia) && typeof window.MediaRecorder !== 'undefined';

function formatoDeGravacao() {
  return FORMATOS.find((f) => MediaRecorder.isTypeSupported?.(f)) || '';
}

function mensagemDeErro(erro) {
  const nome = erro?.name || '';
  if (nome === 'NotAllowedError' || nome === 'SecurityError') {
    return 'Sem acesso ao microfone. Para liberar: Configurações do celular > Apps > Protetores da Terra > Permissões > Microfone (no navegador, toque no cadeado ao lado do endereço).';
  }
  if (nome === 'NotFoundError' || nome === 'OverconstrainedError') return 'Nenhum microfone encontrado neste aparelho.';
  if (nome === 'NotReadableError') return 'O microfone está sendo usado por outro app. Feche o outro app e tente de novo.';
  return 'Não foi possível usar o microfone.';
}

// Começa a gravar. Devolve { parar(): Promise<{ blob, mime, duracao }>, cancelar() }.
// Pede a permissão do microfone na primeira vez.
export async function iniciarGravacao() {
  if (!gravacaoSuportada()) throw new Error('Este aparelho não consegue gravar áudio por aqui.');
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  } catch (erro) {
    throw new Error(mensagemDeErro(erro));
  }

  const formato = formatoDeGravacao();
  let gravador;
  try {
    gravador = new MediaRecorder(stream, { ...(formato ? { mimeType: formato } : {}), audioBitsPerSecond: AUDIO.bitsPorSegundo });
  } catch {
    gravador = new MediaRecorder(stream);
  }
  const pedacos = [];
  gravador.ondataavailable = (e) => e.data?.size && pedacos.push(e.data);
  const inicio = performance.now();
  gravador.start(1000);

  const desligarMicrofone = () => stream.getTracks().forEach((t) => t.stop());
  let terminou = false;

  return {
    inicio,
    parar() {
      if (terminou) return Promise.reject(new Error('A gravação já terminou.'));
      terminou = true;
      return new Promise((resolver, rejeitar) => {
        gravador.onstop = () => {
          desligarMicrofone();
          const mime = gravador.mimeType || formato || 'audio/webm';
          const blob = new Blob(pedacos, { type: mime });
          const duracao = Math.min(AUDIO.duracaoMaxima, (performance.now() - inicio) / 1000);
          if (!blob.size) rejeitar(new Error('O áudio ficou vazio. Tente gravar de novo.'));
          else resolver({ blob, mime, duracao });
        };
        gravador.onerror = () => {
          desligarMicrofone();
          rejeitar(new Error('A gravação falhou. Tente de novo.'));
        };
        gravador.stop();
      });
    },
    cancelar() {
      if (terminou) return;
      terminou = true;
      gravador.onstop = desligarMicrofone;
      try {
        gravador.stop();
      } catch {
        desligarMicrofone();
      }
    },
  };
}
