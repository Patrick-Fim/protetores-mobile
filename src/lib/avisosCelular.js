// Avisos na barra de notificações do celular (notificação local do Android).
// Aparecem quando chega algo novo e o app está minimizado. Com o app fechado de vez
// é preciso push pelo servidor (Cloud Functions), que exige o plano Blaze do Firebase.
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { LocalNotifications } from '@capacitor/local-notifications';

const nativo = Capacitor.isNativePlatform();
let emPrimeiroPlano = true;
let proximoId = 1;
let preparado = false;

export const appEmSegundoPlano = () => !emPrimeiroPlano || document.hidden;

// Pede permissão (Android 13+) e acompanha se o app está aberto ou minimizado.
// aoTocar(extra) é chamado quando a pessoa toca no aviso.
export async function prepararAvisos(aoTocar) {
  if (!nativo || preparado) return;
  preparado = true;
  App.addListener('appStateChange', ({ isActive }) => {
    emPrimeiroPlano = isActive;
  });
  LocalNotifications.addListener('localNotificationActionPerformed', (acao) => {
    aoTocar?.(acao.notification?.extra || {});
  });
  try {
    const { display } = await LocalNotifications.checkPermissions();
    if (display !== 'granted') await LocalNotifications.requestPermissions();
  } catch {
    // Sem permissão: os avisos continuam só dentro do app.
  }
}

export async function avisarNoCelular({ titulo, texto, extra = {} }) {
  if (!nativo) return;
  try {
    await LocalNotifications.schedule({
      notifications: [
        {
          id: proximoId++,
          title: titulo,
          body: String(texto || '').slice(0, 200),
          extra,
        },
      ],
    });
  } catch {
    // Sem permissão ou plugin indisponível: tudo bem.
  }
}
