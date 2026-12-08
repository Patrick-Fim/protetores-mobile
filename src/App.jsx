import {
  IonApp,
  IonIcon,
  IonLabel,
  IonRouterOutlet,
  IonTabBar,
  IonTabButton,
  IonTabs,
  setupIonicReact,
} from '@ionic/react';
import { IonReactRouter } from '@ionic/react-router';
import { chatbubbles, compass, leaf, person, trophy } from 'ionicons/icons';
import { Navigate, Route } from 'react-router-dom';

import { AuthProvider } from './context/AuthContext';
import { AmigosProvider } from './context/AmigosContext';
import { NotificacoesProvider } from './context/NotificacoesContext';
import Notificacoes from './pages/Notificacoes';
import Moderacao from './pages/Moderacao';
import Loja from './pages/Loja';
import AvisoOffline from './components/AvisoOffline';
import AvisoAtualizacao from './components/AvisoAtualizacao';
import NotificadorConquistas from './components/NotificadorConquistas';
import ChatFlutuante from './components/ChatFlutuante';
import AvisosCelular from './components/AvisosCelular';
import Estilo from './pages/Estilo';
import Componentes from './pages/Componentes';
import ProtecaoErro from './components/ProtecaoErro';
import Abertura from './components/Abertura';
import TransicaoAbas from './components/TransicaoAbas';
import { animacaoNavegacao } from './lib/transicoes';

import Home from './pages/Home';
import Missoes from './pages/Missoes';
import Missao from './pages/Missao';
import Denuncia from './pages/Denuncia';
import Ranking from './pages/Ranking';
import Time from './pages/Time';
import Amigos from './pages/Amigos';
import Perfil from './pages/Perfil';
import Login from './pages/Login';
import Feed from './pages/Feed';
import Post from './pages/Post';
import Protetor from './pages/Protetor';

import './styles/globals.css';

// Transição própria ao entrar/voltar de telas (src/lib/transicoes.js).
// mode 'md': o iPhone fica com o mesmo visual do Android (sem isso o Ionic troca abas, fontes e espaçamentos no iOS).
setupIonicReact({ mode: 'md', navAnimation: animacaoNavegacao });

const App = () => (
  <IonApp>
    <ProtecaoErro>
      <AuthProvider>
        <AmigosProvider>
        <NotificacoesProvider>
          <IonReactRouter>
            <IonTabs>
              <IonRouterOutlet>
                <Route path="/" element={<Home />} />
                <Route path="/missoes" element={<Missoes />} />
                <Route path="/missao" element={<Missao />} />
                <Route path="/denuncia" element={<Denuncia />} />
                <Route path="/ranking" element={<Ranking />} />
                <Route path="/time" element={<Time />} />
                <Route path="/amigos" element={<Amigos />} />
                <Route path="/perfil" element={<Perfil />} />
                <Route path="/login" element={<Login />} />
                <Route path="/feed" element={<Feed />} />
                <Route path="/post" element={<Post />} />
                <Route path="/protetor" element={<Protetor />} />
                <Route path="/notificacoes" element={<Notificacoes />} />
                <Route path="/moderacao" element={<Moderacao />} />
                <Route path="/loja" element={<Loja />} />
                <Route path="/estilo" element={<Estilo />} />
                <Route path="/componentes" element={<Componentes />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </IonRouterOutlet>

              <IonTabBar slot="bottom">
                <IonTabButton tab="inicio" href="/">
                  <IonIcon aria-hidden="true" icon={compass} />
                  <IonLabel>Início</IonLabel>
                </IonTabButton>
                <IonTabButton tab="missoes" href="/missoes">
                  <IonIcon aria-hidden="true" icon={leaf} />
                  <IonLabel>Missões</IonLabel>
                </IonTabButton>
                <IonTabButton tab="feed" href="/feed">
                  <IonIcon aria-hidden="true" icon={chatbubbles} />
                  <IonLabel>Feed</IonLabel>
                </IonTabButton>
                <IonTabButton tab="ranking" href="/ranking">
                  <IonIcon aria-hidden="true" icon={trophy} />
                  <IonLabel>Ranking</IonLabel>
                </IonTabButton>
                <IonTabButton tab="perfil" href="/perfil">
                  <IonIcon aria-hidden="true" icon={person} />
                  <IonLabel>Perfil</IonLabel>
                </IonTabButton>
              </IonTabBar>
            </IonTabs>

            <TransicaoAbas />
            <NotificadorConquistas />
            <ChatFlutuante />
            <AvisosCelular />
            <AvisoOffline />
            <AvisoAtualizacao />
          </IonReactRouter>
        </NotificacoesProvider>
        </AmigosProvider>
      </AuthProvider>
      <Abertura />
    </ProtecaoErro>
  </IonApp>
);

export default App;
