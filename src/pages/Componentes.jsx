import { useState } from 'react';
import { Link } from 'react-router-dom';
import { IonContent, IonPage } from '@ionic/react';
import { FaArrowLeft, FaLeaf, FaPlus } from 'react-icons/fa6';
import AppHeader from '../components/AppHeader';
import Button from '../components/Button';
import Avatar from '../components/Avatar';
import Foguinho from '../components/Foguinho';
import MissionCard from '../components/MissionCard';
import PostCard from '../components/PostCard';
import BolhaMensagem from '../components/BolhaMensagem';
import Modal from '../components/Modal';
import Aviso, { useAviso } from '../components/Aviso';
import CelebracaoAnel from '../components/CelebracaoAnel';
import AvisoConquista from '../components/AvisoConquista';
import SeletorImagem from '../components/SeletorImagem';
import SeloPrazo from '../components/SeloPrazo';
import Campo, { classeCampo, a11yCampo } from '../components/Campo';
import { SeloLiga, SeloVerificado } from '../components/Selos';
import { SeletorAcesso, SeloAcesso } from '../components/AcessoMissao';
import { hoje, diaAnterior } from '../lib/datas';
import { CONQUISTAS } from '../lib/gamificacao';
import { RINGS } from '../lib/rings';

// Vitrine dos componentes do app com dados de exemplo (nada aqui grava no banco).

const diasAFrente = (n) => {
  const data = new Date(`${hoje()}T12:00:00Z`);
  data.setUTCDate(data.getUTCDate() + n);
  return data.toISOString().slice(0, 10);
};

const MISSOES = [
  {
    id: 'demo-1',
    title: 'Reflorestamento das margens do rio',
    description: 'Plantio de mudas nativas para recuperar a mata ciliar e proteger o rio contra a erosão.',
    ring: 'terra',
    location: 'Ijuí, RS',
    status: 'Ativa',
    creatorName: 'Ana Silva',
    participants: 4,
    creatorUid: 'demo',
    prazo: diasAFrente(2),
  },
  {
    id: 'demo-2',
    title: 'Foco de queimada no terreno baldio',
    description: 'Fumaça vista à tarde perto da escola. Precisamos avisar a prefeitura e limpar o entulho.',
    ring: 'fogo',
    location: 'Santa Rosa, RS',
    status: 'Análise',
    creatorName: 'Bruno Lima',
    acesso: 'anel',
    creatorUid: 'demo',
  },
  {
    id: 'demo-3',
    title: 'Mutirão de limpeza da praça',
    description: 'Coleta de lixo reciclável e plantio de flores na praça central.',
    ring: 'coracao',
    location: 'Cruz Alta, RS',
    status: 'Concluída',
    creatorName: 'Carla Souza',
    acesso: 'aprovacao',
    creatorUid: 'demo',
    prazo: diaAnterior(hoje()),
  },
];

const POST_DEMO = {
  id: 'demo-post',
  autorUid: '',
  autorNome: 'Ana Silva',
  autorAnel: 'agua',
  autorMoldura: 'moldura-oceano',
  autorVerificado: true,
  texto: 'Hoje recolhemos 12 sacos de lixo na beira do rio! Valeu @Bruno_Lima pela ajuda #MutirãoDoRio 🌊',
  mencoes: [{ uid: 'demo-bruno', handle: 'Bruno_Lima' }],
  curtidas: [],
  totalCurtidas: 8,
  totalComentarios: 3,
  visualizadoPor: ['a', 'b', 'c', 'd', 'e'],
  criadoEm: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
};

function Secao({ numero, titulo, arquivo, descricao, children }) {
  return (
    <section className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-sm md:p-6">
      <div>
        <h2 className="font-display text-xl font-black text-foreground">
          <span className="text-primary-text">{numero}.</span> {titulo}
        </h2>
        {arquivo && <p className="mt-0.5 font-mono text-xs text-foreground-muted [overflow-wrap:anywhere]">{arquivo}</p>}
        {descricao && <p className="mt-1 text-sm text-foreground-muted">{descricao}</p>}
      </div>
      {children}
    </section>
  );
}

export default function Componentes() {
  const [modalAberto, setModalAberto] = useState(null);
  const [anelCelebracao, setAnelCelebracao] = useState(null);
  const [conquista, setConquista] = useState(null);
  const [aviso, mostrarAviso, fecharAviso] = useAviso();
  const [campo, setCampo] = useState('');
  const [acesso, setAcesso] = useState('aberta');
  const [avatar, setAvatar] = useState(null);
  const [banner, setBanner] = useState(null);

  return (
    <IonPage>
      <AppHeader titulo="Componentes" voltar="/estilo" />
      <IonContent fullscreen>
        <main id="conteudo" className="mx-auto max-w-5xl space-y-5 px-4 py-5 pb-24">
          <Link to="/estilo" className="inline-flex items-center gap-2 text-sm font-bold text-primary-text hover:underline">
            <FaArrowLeft aria-hidden="true" /> Guia de estilo
          </Link>

          <Secao numero={1} titulo="Botões" arquivo="src/components/Button.jsx" descricao="Variantes e tamanhos.">
            <div className="flex flex-wrap gap-2">
              {['primary', 'ecological', 'outline', 'dark', 'ghost', 'danger'].map((v) => (
                <Button key={v} variant={v}>
                  <FaLeaf aria-hidden="true" /> {v}
                </Button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm">Pequeno (sm)</Button>
              <Button size="md">Médio (md)</Button>
              <Button size="lg">Grande (lg)</Button>
              <Button disabled>Desativado</Button>
            </div>
          </Secao>

          <Secao numero={2} titulo="Avatar, molduras e status" arquivo="src/components/Avatar.jsx" descricao="Tamanhos, bolinha de online/offline/não perturbe e molduras da loja.">
            <div className="flex flex-wrap items-end gap-4">
              <Avatar nome="Ana Silva" anel="agua" tamanho="sm" status="online" />
              <Avatar nome="Bruno Lima" anel="fogo" tamanho="md" status="offline" />
              <Avatar nome="Carla Souza" anel="coracao" tamanho="lg" status="ocupado" />
              <Avatar nome="Davi Rocha" anel="terra" tamanho="lg" moldura="moldura-folhas" />
              <Avatar nome="Eva Prado" anel="vento" tamanho="lg" moldura="moldura-aurora" />
              <Avatar nome="Felipe Maas" anel="fogo" tamanho="lg" moldura="moldura-ouro" />
            </div>
          </Secao>

          <Secao numero={3} titulo="Selos" arquivo="src/components/Selos.jsx · SeloPrazo.jsx · AcessoMissao.jsx · Foguinho.jsx">
            <div className="flex flex-wrap items-center gap-2">
              {RINGS.map((ring) => (
                <span key={ring.id} className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold text-white dark:text-slate-950 ${ring.bg}`}>
                  <ring.Icon aria-hidden="true" /> {ring.label}
                </span>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 text-sm font-bold text-foreground">
                Verificado <SeloVerificado />
              </span>
              <SeloLiga xpMes={30} />
              <SeloLiga xpMes={150} />
              <SeloLiga xpMes={300} />
              <SeloLiga xpMes={600} />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <SeloPrazo prazo={diasAFrente(10)} completo />
              <SeloPrazo prazo={diasAFrente(2)} completo />
              <SeloPrazo prazo={hoje()} completo />
              <SeloPrazo prazo={diaAnterior(hoje())} completo />
              <SeloAcesso missao={{ acesso: 'anel' }} />
              <SeloAcesso missao={{ acesso: 'aprovacao' }} />
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <Foguinho dias={0} anel="fogo" />
              <Foguinho dias={3} anel="terra" />
              <Foguinho dias={12} anel="agua" />
              <Foguinho dias={40} anel="fogo" grande />
            </div>
          </Secao>

          <Secao numero={4} titulo="Cartão de missão" arquivo="src/components/MissionCard.jsx" descricao="Aberta, só do anel e com aprovação; com e sem prazo.">
            <div className="grid gap-4 md:grid-cols-3">
              {MISSOES.map((m) => (
                <MissionCard key={m.id} mission={m} onSelectMission={setModalAberto} estadoUsuario={m.id === 'demo-1' ? 'engajada' : undefined} />
              ))}
            </div>
          </Secao>

          <Secao numero={5} titulo="Publicação do feed" arquivo="src/components/PostCard.jsx" descricao="Com selo de verificado, moldura, @menção e #hashtag. É só exemplo: curtir aqui não grava.">
            <div className="overflow-hidden rounded-xl border border-border bg-background">
              <PostCard post={POST_DEMO} onErro={() => mostrarAviso('erro', 'Publicação de exemplo: não dá para curtir.')} />
            </div>
          </Secao>

          <Secao numero={6} titulo="Bolhas do chat" arquivo="src/components/BolhaMensagem.jsx" descricao="Texto, foto, foto com legenda, mensagem apagada e chat em grupo.">
            <div className="rounded-xl border border-border bg-background p-3">
              <BolhaMensagem emGrupo mensagem={{ autorNome: 'Ana Silva', autorAnel: 'agua', texto: 'Oi, pessoal! Bora marcar o mutirão para sábado?', criadoEm: '2026-11-05T13:02:00.000Z' }} />
              <BolhaMensagem emGrupo agrupada mensagem={{ autorNome: 'Ana Silva', autorAnel: 'agua', imagem: '/ProTer1.png', criadoEm: '2026-11-05T13:03:00.000Z' }} />
              <BolhaMensagem minha emGrupo mensagem={{ autorNome: 'Você', autorAnel: 'terra', imagem: '/ProTer2.png', texto: 'Fechado! Levo as luvas e os sacos de lixo.', criadoEm: '2026-11-05T13:05:00.000Z' }} />
              <BolhaMensagem minha agrupada mensagem={{ autorNome: 'Você', autorAnel: 'terra', apagada: true, criadoEm: '2026-11-05T13:06:00.000Z' }} />
            </div>
          </Secao>

          <Secao numero={7} titulo="Formulários" arquivo="src/components/Campo.jsx · SeletorImagem.jsx · AcessoMissao.jsx" descricao="Escolher foto abre a tela de recorte.">
            <div className="grid gap-5 md:grid-cols-2">
              <Campo id="demo-campo" label="Campo com validação" error={campo && campo.length < 5 ? 'Digite pelo menos 5 caracteres.' : ''} dica="Digite algo para ver a validação.">
                <input
                  id="demo-campo"
                  value={campo}
                  onChange={(e) => setCampo(e.target.value)}
                  className={classeCampo(campo && campo.length < 5)}
                  {...a11yCampo('demo-campo', campo && campo.length < 5)}
                />
              </Campo>
              <SeletorAcesso nome="demo-acesso" valor={acesso} onChange={setAcesso} />
              <SeletorImagem id="demo-avatar" rotulo="Foto de perfil" formato="avatar" valor={avatar} onChange={setAvatar} />
              <SeletorImagem id="demo-banner" rotulo="Banner" formato="banner" valor={banner} onChange={setBanner} />
            </div>
          </Secao>

          <Secao numero={8} titulo="Janelas e avisos" arquivo="src/components/Modal.jsx · Aviso.jsx · AvisoConquista.jsx · CelebracaoAnel.jsx">
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => setModalAberto(MISSOES[0])}>
                <FaPlus aria-hidden="true" /> Abrir janela (Modal)
              </Button>
              <Button variant="ecological" onClick={() => mostrarAviso('sucesso', 'Tudo certo! Aviso de sucesso.')}>
                Aviso de sucesso
              </Button>
              <Button variant="danger" onClick={() => mostrarAviso('erro', 'Algo deu errado. Aviso de erro.')}>
                Aviso de erro
              </Button>
              <Button onClick={() => setConquista((atual) => (atual === null ? 0 : (atual + 1) % CONQUISTAS.length))}>
                Simular conquista
              </Button>
            </div>
            <p className="text-sm text-foreground-muted">Celebração ao criar missão, uma para cada anel:</p>
            <div className="flex flex-wrap gap-2">
              {RINGS.map((ring) => (
                <button
                  key={ring.id}
                  type="button"
                  onClick={() => setAnelCelebracao(ring.id)}
                  className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:brightness-110 dark:text-slate-950 ${ring.bg}`}
                >
                  <ring.Icon aria-hidden="true" /> {ring.label}
                </button>
              ))}
            </div>
          </Secao>
        </main>

        <Modal isOpen={Boolean(modalAberto)} onClose={() => setModalAberto(null)} title={modalAberto ? modalAberto.title : ''}>
          {modalAberto && (
            <div className="space-y-4">
              <p className="text-sm text-foreground-muted">{modalAberto.description}</p>
              <p className="text-sm font-semibold text-foreground">📍 {modalAberto.location}</p>
              <div className="flex justify-end">
                <Button size="sm" onClick={() => setModalAberto(null)}>Fechar</Button>
              </div>
            </div>
          )}
        </Modal>

        {conquista !== null && (
          <AvisoConquista key={`${conquista}-${CONQUISTAS[conquista].id}`} conquista={CONQUISTAS[conquista]} onFechar={() => setConquista(null)} />
        )}
        {anelCelebracao && (
          <CelebracaoAnel key={anelCelebracao} anel={anelCelebracao} titulo="Missão de demonstração" xp={20} onFim={() => setAnelCelebracao(null)} />
        )}
        <Aviso aviso={aviso} onFechar={fecharAviso} />
      </IonContent>
    </IonPage>
  );
}
