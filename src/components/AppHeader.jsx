import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { IonHeader } from '@ionic/react';
import { FaArrowLeft, FaMoon, FaSun, FaRightToBracket, FaBell } from 'react-icons/fa6';
import Avatar from './Avatar';
import Foguinho from './Foguinho';
import { useAuth } from '../context/AuthContext';
import { useAmigos } from '../context/AmigosContext';
import { useNotificacoes } from '../context/NotificacoesContext';

// Lê e alterna o tema (claro/escuro), guardado no aparelho.
function useTema() {
  const [escuro, setEscuro] = useState(() => document.documentElement.classList.contains('dark'));

  useEffect(() => {
    document.documentElement.classList.toggle('dark', escuro);
  }, [escuro]);

  const alternar = () => {
    const novo = !escuro;
    localStorage.setItem('theme', novo ? 'dark' : 'light');
    setEscuro(novo);
  };

  return [escuro, alternar];
}

// Cabeçalho de app: título da tela, botão de voltar (telas internas) e atalhos à direita.
// voltar: caminho de destino quando não há histórico (ex.: '/missoes'); omita nas telas das abas.
export default function AppHeader({ titulo, voltar, acoes, semPerfil = false }) {
  const navigate = useNavigate();
  const { usuario, perfil, carregando } = useAuth();
  const [escuro, alternarTema] = useTema();
  const { naoPerturbe } = useAmigos();
  const { naoLidas } = useNotificacoes();

  const irParaTras = () => {
    if (window.history.length > 1) navigate(-1);
    else navigate(voltar, { replace: true });
  };

  const botao =
    'flex h-10 w-10 max-[420px]:w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-foreground transition active:scale-95 active:bg-foreground/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary';

  return (
    <IonHeader className="ion-no-border">
      <div className="border-b border-border bg-card/90 pt-[var(--ion-safe-area-top)] backdrop-blur-md">
        <div className="flex h-14 items-center gap-1 px-2">
          {voltar ? (
            <button type="button" onClick={irParaTras} aria-label="Voltar" className={botao}>
              <FaArrowLeft aria-hidden="true" />
            </button>
          ) : (
            <Link to="/" aria-label="Protetores da Terra, início" className="ml-1.5 mr-1 shrink-0">
              <img src="/logo-app.webp" alt="" className="h-9 w-9 rounded-xl object-cover shadow-sm" />
            </Link>
          )}

          <h1 className="min-w-0 flex-1 truncate px-1 font-display text-lg font-black tracking-tight text-foreground">
            {titulo}
          </h1>

          {acoes}

          {usuario && (
            <Link to="/notificacoes" aria-label={naoLidas ? `Notificações, ${naoLidas} novas` : 'Notificações'} className={`relative ${botao}`}>
              <FaBell aria-hidden="true" className={naoLidas ? 'animate-sino' : ''} />
              {naoLidas > 0 && (
                <span className="absolute right-0.5 top-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-black text-white ring-2 ring-card">
                  {naoLidas > 9 ? '9+' : naoLidas}
                </span>
              )}
            </Link>
          )}

          <button
            type="button"
            onClick={alternarTema}
            aria-label={escuro ? 'Mudar para modo claro' : 'Mudar para modo escuro'}
            className={botao}
          >
            {escuro ? <FaSun aria-hidden="true" /> : <FaMoon aria-hidden="true" />}
          </button>

          {!semPerfil && !carregando && usuario && perfil && (
            <Link
              to="/perfil"
              aria-label={`Meu perfil (${perfil.nome})`}
              className="ml-1 mr-1 flex shrink-0 items-center gap-1 rounded-full border border-border bg-background py-0.5 pl-0.5 pr-2 max-[420px]:pr-0.5"
            >
              <Avatar nome={perfil.nome} anel={perfil.anel} fotoId={perfil.avatarId} tamanho="sm" moldura={perfil.molduraEquipada} status={naoPerturbe ? 'ocupado' : 'online'} />
              {/* Em telas estreitas só a foto: sobra espaço para o título não ficar cortado. */}
              <Foguinho dias={perfil.sequenciaAtual} anel={perfil.anel} className="max-[420px]:hidden" />
            </Link>
          )}

          {!semPerfil && !carregando && !usuario && (
            <Link
              to="/login"
              className="mr-1 inline-flex shrink-0 items-center gap-1.5 rounded-full bg-primary-dark px-3.5 py-2 text-sm font-bold text-white dark:text-slate-950"
            >
              <FaRightToBracket aria-hidden="true" /> Entrar
            </Link>
          )}
        </div>
      </div>
    </IonHeader>
  );
}
