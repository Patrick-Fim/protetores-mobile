import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useIonToast } from '@ionic/react';
import { notificationsOutline } from 'ionicons/icons';
import { useAuth } from './AuthContext';
import { useAmigos } from './AmigosContext';
import { ouvirNotificacoes, TIPOS_NOTIFICACAO } from '../lib/notificacoes';
import { carregarPerfisPublicos } from '../lib/servicos';

const NotificacoesContext = createContext({ itens: [], naoLidas: 0 });

// Caixa de notificações em tempo real. Avisos novos aparecem num balão rápido
// (a não ser no modo "não perturbe", que deixa tudo em silêncio).
export function NotificacoesProvider({ children }) {
  const { usuario } = useAuth();
  const { naoPerturbe } = useAmigos();
  const [itens, setItens] = useState([]);
  const [mostrarBalao] = useIonToast();
  const vistos = useRef(null);
  const silencio = useRef(naoPerturbe);
  silencio.current = naoPerturbe;

  useEffect(() => {
    vistos.current = null;
    if (!usuario) {
      setItens([]);
      return undefined;
    }
    return ouvirNotificacoes(
      usuario.uid,
      (lista) => {
        setItens(lista);
        // Na primeira leitura só guarda o que já existia; depois, avisa o que chegou.
        if (vistos.current) {
          const novas = lista.filter((n) => !n.lida && !vistos.current.has(n.id));
          if (novas.length && !silencio.current) {
            const n = novas[0];
            carregarPerfisPublicos([n.deUid])
              .then((perfis) => {
                const nome = perfis[n.deUid]?.nome || 'Alguém';
                mostrarBalao({
                  message: `${nome} ${TIPOS_NOTIFICACAO[n.tipo] || ''}`,
                  duration: 2500,
                  position: 'top',
                  icon: notificationsOutline,
                  cssClass: 'balao-notificacao',
                });
              })
              .catch(() => {});
          }
        }
        vistos.current = new Set(lista.map((n) => n.id));
      },
      () => setItens([])
    );
  }, [usuario, mostrarBalao]);

  const naoLidas = itens.filter((n) => !n.lida).length;

  return <NotificacoesContext.Provider value={{ itens, naoLidas }}>{children}</NotificacoesContext.Provider>;
}

export const useNotificacoes = () => useContext(NotificacoesContext);
