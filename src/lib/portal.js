// Onde as janelas por cima de tudo (modais, stories, chat, avisos) são desenhadas.
// Dentro do <ion-app>, e não direto no <body>: assim os menus do próprio Ionic
// (ex.: "Tirar foto / Escolher da galeria") e os avisos aparecem POR CIMA delas.
// Fora do ion-app, eles ficavam escondidos atrás (o botão Foto do story "não funcionava").
export const raizPortal = () => document.querySelector('ion-app') || document.body;
