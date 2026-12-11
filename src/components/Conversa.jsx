import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { raizPortal } from '../lib/portal';
import { useVoltarAndroid } from '../lib/rotas';
import { collection, limitToLast, onSnapshot, orderBy, query } from 'firebase/firestore';
import {
  FaImage,
  FaPaperPlane,
  FaXmark,
  FaTrash,
  FaLock,
  FaComments,
  FaTriangleExclamation,
  FaRegFaceSmile,
  FaReply,
  FaPen,
  FaThumbtack,
  FaRegCopy,
  FaRegStar,
  FaCheck,
  FaMicrophone,
} from 'react-icons/fa6';
import { db } from '../lib/firebase';
import { hoje, diaAnterior } from '../lib/datas';
import { CHAT } from '../lib/missoes';
import { PROPORCOES, useEscolherERecortar } from './RecortarImagem';
import { useAutores } from '../lib/autores';
import { comprimirImagem } from '../lib/imagens';
import { ehVideoOuGif, escolherArquivo } from '../lib/midia';
import { criarFigurinhaDeDataUrl, figurinhaSalva, salvarFigurinha, useMinhasFigurinhas } from '../lib/figurinhas';
import { apagarMidia, duracaoTexto, enviarMidia } from '../lib/midias';
import { AUDIO, gravacaoSuportada, iniciarGravacao } from '../lib/audio';
import { usePresenca } from '../lib/animacoes';
import { useAnexoMidia, PreviaAnexoMidia } from './AnexoMidia';
import { enviarMensagem, apagarMensagem } from '../lib/servicos';
import {
  alternarFavoritas,
  editarMensagem,
  fixarMensagem,
  lerFavoritas,
  previaMensagem,
  reagirMensagem,
  resumoResposta,
} from '../lib/chat';
import { useAuth } from '../context/AuthContext';
import BolhaMensagem from './BolhaMensagem';
import MenuMensagem from './MenuMensagem';
import PainelExpressoes from './PainelExpressoes';
import { EncaminharMensagem, InfoMensagem } from './ModaisMensagem';

const FUSO = 'America/Sao_Paulo';
const formatoData = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'long', timeZone: FUSO });
const chaveDia = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: FUSO });

const CINCO_MINUTOS = 5 * 60 * 1000;

function diaDe(iso) {
  return chaveDia.format(new Date(iso));
}

// "Hoje", "Ontem" ou a data por extenso, para separar a conversa por dia.
function rotuloDia(iso) {
  const dia = diaDe(iso);
  const atual = hoje();
  if (dia === atual) return 'Hoje';
  if (dia === diaAnterior(atual)) return 'Ontem';
  return formatoData.format(new Date(iso));
}

const previa = previaMensagem;

// Conversa em tempo real, reutilizada no chat da missão, do time e nas conversas privadas.
export default function Conversa({
  caminho,
  podeParticipar = true,
  usuarioUid,
  titulo = 'Conversa',
  subtitulo,
  tituloBloqueado = 'Conversa exclusiva dos participantes',
  textoBloqueado = 'Entre para ver as mensagens e conversar.',
  acaoBloqueado,
  fotosMembros = {},
  compacto = false,
}) {
  const chaveCaminho = caminho.join('/');
  // Chat do time e da missão são em grupo; conversas privadas (conversas/...) são a dois.
  const emGrupo = caminho[0] !== 'conversas';
  const idBase = caminho.join('-');
  const { perfil } = useAuth();
  const [mensagens, setMensagens] = useState([]);
  const autorAtual = useAutores(mensagens.map((m) => m.autorUid));
  const [carregando, setCarregando] = useState(true);
  const [erroConversa, setErroConversa] = useState('');

  const [texto, setTexto] = useState('');
  const [imagem, setImagem] = useState(null);
  const [processandoImagem, setProcessandoImagem] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erroEnvio, setErroEnvio] = useState('');
  const anexo = useAnexoMidia(setErroEnvio);
  const [arrastando, setArrastando] = useState(false);
  const [imagemAberta, setImagemAberta] = useState(null);
  useVoltarAndroid(Boolean(imagemAberta), () => setImagemAberta(null), 190);
  const [imagemMontada, imagemSaindo] = usePresenca(Boolean(imagemAberta), 200);
  const ultimaImagem = useRef(null);
  if (imagemAberta) ultimaImagem.current = imagemAberta;

  // Recursos estilo WhatsApp
  const [menuDe, setMenuDe] = useState(null);
  const [infoDe, setInfoDe] = useState(null);
  const [encaminharDe, setEncaminharDe] = useState(null);
  const [respondendo, setRespondendo] = useState(null);
  const [editando, setEditando] = useState(null);
  const [selecionados, setSelecionados] = useState(null); // null = fora do modo de seleção
  const [favoritas, setFavoritas] = useState(() => lerFavoritas(usuarioUid));
  const [destacada, setDestacada] = useState(null);
  const [emojisAbertos, setEmojisAbertos] = useState(false);
  const [abaPainel, setAbaPainel] = useState('emoji'); // aba aberta no painel: emoji | gif | figurinha
  const [painelMontado, painelSaindo] = usePresenca(emojisAbertos, 180);
  useMinhasFigurinhas(usuarioUid); // mantém a coleção carregada (menu "Salvar figurinha")
  const [aviso, setAviso] = useState('');
  const [novas, setNovas] = useState(() => new Set());
  // Áudio: gravando (controle de iniciarGravacao), segundos gravados e envio em andamento.
  const [gravacao, setGravacao] = useState(null);
  const gravacaoRef = useRef(null);
  const [segundosGravados, setSegundosGravados] = useState(0);
  const [enviandoAudio, setEnviandoAudio] = useState(false);

  const listaRef = useRef(null);
  const textoRef = useRef(null);
  const pertoDoFim = useRef(true);
  const idsConhecidos = useRef(null);

  // Escuta as mensagens em tempo real (últimas 80) direto do Firestore.
  useEffect(() => {
    // Caminho incompleto (ex.: id ainda vazio): não abre a conversa, em vez de quebrar a tela.
    if (!podeParticipar || chaveCaminho.split('/').some((parte) => !parte)) return undefined;
    idsConhecidos.current = null;
    const consulta = query(collection(db, ...chaveCaminho.split('/')), orderBy('criadoEm'), limitToLast(80));
    return onSnapshot(
      consulta,
      (snap) => {
        const lista = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        // Só anima o que chega depois de abrir a conversa (o histórico aparece parado).
        if (idsConhecidos.current) {
          const chegaram = lista.filter((m) => !idsConhecidos.current.has(m.id)).map((m) => m.id);
          if (chegaram.length) setNovas((atual) => new Set([...atual, ...chegaram]));
        }
        idsConhecidos.current = new Set(lista.map((m) => m.id));
        setMensagens(lista);
        setErroConversa('');
        setCarregando(false);
      },
      () => {
        setErroConversa('Não foi possível carregar a conversa. Verifique sua conexão.');
        setCarregando(false);
      }
    );
  }, [chaveCaminho, podeParticipar]);

  useEffect(() => setFavoritas(lerFavoritas(usuarioUid)), [usuarioUid]);

  const rolarParaOFim = () => {
    const lista = listaRef.current;
    if (lista) lista.scrollTop = lista.scrollHeight;
  };

  // Acompanha a conversa: desce ao chegar mensagem nova se a pessoa já estava no fim.
  useEffect(() => {
    const ultima = mensagens[mensagens.length - 1];
    if (pertoDoFim.current || ultima?.autorUid === usuarioUid) rolarParaOFim();
  }, [mensagens, usuarioUid]);

  // Fecha a imagem ampliada com a tecla Esc.
  useEffect(() => {
    if (!imagemAberta) return undefined;
    const aoTeclar = (e) => e.key === 'Escape' && setImagemAberta(null);
    window.addEventListener('keydown', aoTeclar);
    return () => window.removeEventListener('keydown', aoTeclar);
  }, [imagemAberta]);

  const mostrarAviso = useCallback((textoAviso) => {
    setAviso(textoAviso);
    setTimeout(() => setAviso((atual) => (atual === textoAviso ? '' : atual)), 2500);
  }, []);

  const fixada = useMemo(
    () =>
      mensagens
        .filter((m) => m.fixada && !m.apagada)
        .sort((a, b) => (b.fixadaEm || '').localeCompare(a.fixadaEm || ''))[0],
    [mensagens]
  );

  const aoRolar = () => {
    const lista = listaRef.current;
    pertoDoFim.current = lista.scrollHeight - lista.scrollTop - lista.clientHeight < 120;
  };

  const ajustarAltura = (campo) => {
    campo.style.height = 'auto';
    campo.style.height = `${Math.min(campo.scrollHeight, 128)}px`;
  };

  // Rola até uma mensagem e faz ela piscar (resposta citada, mensagem fixada).
  const irPara = (id) => {
    const alvo = document.getElementById(`msg-${id}`);
    if (!alvo) {
      mostrarAviso('Essa mensagem é antiga e não está mais carregada.');
      return;
    }
    alvo.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setDestacada(null);
    requestAnimationFrame(() => setDestacada(id));
    setTimeout(() => setDestacada((d) => (d === id ? null : d)), 1500);
  };

  // Câmera ou galeria (pede permissão só quando usar).
  const [abrirFoto, janelaRecorte] = useEscolherERecortar((arquivo) => anexarArquivo(arquivo), setErroEnvio, {
    proporcoes: [PROPORCOES.original, PROPORCOES.quadrado, PROPORCOES.retrato, PROPORCOES.paisagem],
    onMidia: (arquivo) => anexarArquivo(arquivo),
  });

  const anexarArquivo = async (arquivo) => {
    if (!arquivo) return;
    setErroEnvio('');
    // Vídeo ou GIF: sem recorte nem compressão de foto (ver lib/midias.js).
    if (ehVideoOuGif(arquivo)) {
      setImagem(null);
      anexo.anexar(arquivo);
      textoRef.current?.focus();
      return;
    }
    anexo.limpar(); // foto OU vídeos/GIFs na mesma mensagem
    if (!arquivo.type.startsWith('image/')) {
      setErroEnvio('Envie uma imagem, um vídeo ou um GIF.');
      return;
    }
    if (arquivo.size > CHAT.limiteArquivo) {
      setErroEnvio('A imagem deve ter no máximo 15 MB.');
      return;
    }
    try {
      setProcessandoImagem(true);
      setImagem(await comprimirImagem(arquivo, 'chat'));
      textoRef.current?.focus();
    } catch (err) {
      setErroEnvio(err.message || 'Não foi possível ler esta imagem.');
    } finally {
      setProcessandoImagem(false);
    }
  };

  const limparCampo = () => {
    setTexto('');
    setImagem(null);
    anexo.limpar();
    if (textoRef.current) {
      textoRef.current.style.height = 'auto';
      textoRef.current.focus();
    }
  };

  const enviar = async (e) => {
    e?.preventDefault();
    const conteudo = texto.trim();
    if (enviando) return;

    try {
      setEnviando(true);
      setErroEnvio('');
      if (editando) {
        await editarMensagem(caminho, editando, conteudo);
        setEditando(null);
        limparCampo();
        return;
      }
      if (!conteudo && !imagem && !anexo.temMidia) return;
      const midias = anexo.temMidia ? await anexo.enviar() : [];
      try {
        await enviarMensagem(
          caminho,
          { texto: conteudo, imagem, midias, resposta: respondendo ? resumoResposta(respondendo) : null },
          perfil
        );
      } catch (erroMensagem) {
        midias.forEach((m) => apagarMidia(m.id)); // não deixa arquivo enviado sem mensagem
        throw erroMensagem;
      }
      setRespondendo(null);
      setEmojisAbertos(false);
      pertoDoFim.current = true;
      limparCampo();
    } catch (err) {
      setErroEnvio(err.message);
    } finally {
      setEnviando(false);
    }
  };

  // ---------- Mensagem de áudio ----------
  const comecarAudio = async () => {
    setErroEnvio('');
    setEmojisAbertos(false);
    try {
      const controle = await iniciarGravacao();
      gravacaoRef.current = controle;
      setSegundosGravados(0);
      setGravacao(controle);
    } catch (err) {
      setErroEnvio(err.message);
    }
  };

  const cancelarAudio = () => {
    gravacaoRef.current?.cancelar();
    gravacaoRef.current = null;
    setGravacao(null);
  };

  const enviarAudio = async () => {
    const controle = gravacaoRef.current;
    if (!controle) return;
    gravacaoRef.current = null;
    setGravacao(null);
    let enviado = null;
    try {
      setEnviandoAudio(true);
      setErroEnvio('');
      const { blob, mime, duracao } = await controle.parar();
      if (duracao < AUDIO.duracaoMinima) throw new Error('Áudio curto demais. Toque no microfone, fale e depois toque em enviar.');
      enviado = await enviarMidia({ blob, tipo: 'audio', mime, duracao });
      await enviarMensagem(caminho, { texto: '', midias: [enviado], resposta: respondendo ? resumoResposta(respondendo) : null }, perfil);
      setRespondendo(null);
      pertoDoFim.current = true;
    } catch (err) {
      if (enviado) apagarMidia(enviado.id); // não deixa arquivo enviado sem mensagem
      setErroEnvio(err.message);
    } finally {
      setEnviandoAudio(false);
    }
  };
  const enviarAudioRef = useRef(enviarAudio);
  enviarAudioRef.current = enviarAudio;

  // Relógio da gravação; no limite (3 min) envia sozinho.
  useEffect(() => {
    if (!gravacao) return undefined;
    const relogio = setInterval(() => {
      const s = (performance.now() - gravacao.inicio) / 1000;
      setSegundosGravados(s);
      if (s >= AUDIO.duracaoMaxima) enviarAudioRef.current();
    }, 250);
    return () => clearInterval(relogio);
  }, [gravacao]);
  // Fechou a conversa no meio da gravação: descarta e desliga o microfone.
  useEffect(() => () => gravacaoRef.current?.cancelar(), []);
  // Voltar do Android durante a gravação: cancela o áudio (em vez de fechar a conversa).
  useVoltarAndroid(Boolean(gravacao), cancelarAudio, 196);

  const podeGravar = !editando && !texto.trim() && !imagem && !anexo.itens.length && !processandoImagem && gravacaoSuportada();

  // Figurinha ou GIF do GIPHY: vai na hora, como no WhatsApp (o painel continua aberto).
  const enviarRapido = async (extra) => {
    try {
      setErroEnvio('');
      await enviarMensagem(caminho, { texto: '', ...extra, resposta: respondendo ? resumoResposta(respondendo) : null }, perfil);
      setRespondendo(null);
      pertoDoFim.current = true;
    } catch (err) {
      setErroEnvio(err.message);
    }
  };

  const abrirPainel = (aba) => {
    if (emojisAbertos && abaPainel === aba) return setEmojisAbertos(false);
    setAbaPainel(aba);
    setEmojisAbertos(true);
  };

  // Coloca o emoji onde está o cursor.
  const inserirEmoji = (emoji) => {
    const campo = textoRef.current;
    const inicio = campo?.selectionStart ?? texto.length;
    const fim = campo?.selectionEnd ?? texto.length;
    const novo = texto.slice(0, inicio) + emoji + texto.slice(fim);
    if (novo.length > CHAT.limiteTexto) return;
    setTexto(novo);
    requestAnimationFrame(() => {
      if (!campo) return;
      campo.selectionStart = campo.selectionEnd = inicio + emoji.length;
      ajustarAltura(campo);
    });
  };

  const executarComAviso = async (acao) => {
    try {
      await acao();
    } catch (err) {
      mostrarAviso(err.message || 'Não foi possível concluir a ação.');
    }
  };

  const copiar = async (lista) => {
    const conteudo = lista
      .filter((m) => m.texto && !m.apagada)
      .map((m) => (lista.length > 1 ? `${m.autorNome}: ${m.texto}` : m.texto))
      .join('\n');
    if (!conteudo) return mostrarAviso('Não há texto para copiar.');
    try {
      await navigator.clipboard.writeText(conteudo);
      mostrarAviso(lista.length > 1 ? 'Mensagens copiadas' : 'Mensagem copiada');
    } catch {
      mostrarAviso('Não foi possível copiar.');
    }
  };

  const favoritar = (ids) => {
    const antes = ids.every((id) => favoritas.has(id));
    setFavoritas(new Set(alternarFavoritas(usuarioUid, ids)));
    mostrarAviso(antes ? 'Removida dos favoritos' : 'Adicionada aos favoritos ⭐');
  };

  const acoesDoMenu = (m) => {
    const minha = m.autorUid === usuarioUid;
    if (m.apagada) {
      return { info: () => setInfoDe(m), selecionar: () => setSelecionados(new Set([m.id])) };
    }
    return {
      info: () => setInfoDe(m),
      responder: () => {
        setEditando(null);
        setRespondendo(m);
        textoRef.current?.focus();
      },
      copiar: m.texto ? () => copiar([m]) : null,
      encaminhar: () => setEncaminharDe(m),
      fixar: () =>
        executarComAviso(async () => {
          await fixarMensagem(caminho, m);
          mostrarAviso(m.fixada ? 'Mensagem desafixada' : 'Mensagem fixada 📌');
        }),
      favoritar: () => favoritar([m.id]),
      salvarFigurinha:
        m.figurinha?.imagemId && !figurinhaSalva(m.figurinha.imagemId)
          ? () =>
              executarComAviso(async () => {
                await salvarFigurinha(m.figurinha.imagemId);
                mostrarAviso('Figurinha salva');
              })
          : null,
      virarFigurinha: m.imagem
        ? () =>
            executarComAviso(async () => {
              mostrarAviso('Criando figurinha...');
              await criarFigurinhaDeDataUrl(m.imagem);
              mostrarAviso('Figurinha criada e salva');
            })
        : null,
      editar:
        minha && m.texto
          ? () => {
              setRespondendo(null);
              setEditando(m);
              setTexto(m.texto);
              requestAnimationFrame(() => {
                textoRef.current?.focus();
                if (textoRef.current) ajustarAltura(textoRef.current);
              });
            }
          : null,
      selecionar: () => setSelecionados(new Set([m.id])),
      apagar: minha ? () => executarComAviso(() => apagarMensagem(caminho, m.id)) : null,
    };
  };

  // ---------- Modo de seleção ----------
  const listaSelecionada = selecionados ? mensagens.filter((m) => selecionados.has(m.id)) : [];
  const todasMinhas = listaSelecionada.length > 0 && listaSelecionada.every((m) => m.autorUid === usuarioUid && !m.apagada);

  const alternarSelecao = (id) =>
    setSelecionados((atual) => {
      const novo = new Set(atual);
      if (novo.has(id)) novo.delete(id);
      else novo.add(id);
      return novo.size ? novo : null;
    });

  const apagarSelecionadas = () =>
    executarComAviso(async () => {
      await Promise.all(listaSelecionada.map((m) => apagarMensagem(caminho, m.id)));
      setSelecionados(null);
      mostrarAviso('Mensagens apagadas');
    });

  const aoColar = (e) => {
    const item = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith('image/') || i.type.startsWith('video/'));
    if (item) {
      e.preventDefault();
      anexarArquivo(item.getAsFile());
    }
  };

  const aoSoltar = (e) => {
    e.preventDefault();
    setArrastando(false);
    anexarArquivo(e.dataTransfer.files?.[0]);
  };

  if (!podeParticipar) {
    return (
      <section className="flex min-h-[420px] flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card p-8 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-2xl text-primary-text">
          <FaLock aria-hidden="true" />
        </span>
        <h2 className="mt-4 text-lg font-bold text-foreground">{tituloBloqueado}</h2>
        <p className="mt-2 max-w-sm text-sm text-foreground-muted">{textoBloqueado}</p>
        {acaoBloqueado && <div className="mt-6">{acaoBloqueado}</div>}
      </section>
    );
  }

  const menuMensagem = menuDe && mensagens.find((m) => m.id === menuDe.id);

  return (
    <section
      aria-label={titulo}
      className={`relative flex flex-col overflow-hidden bg-card ${
        compacto ? 'h-full min-h-0' : 'h-[70vh] min-h-[480px] rounded-2xl border border-border shadow-sm'
      }`}
      onDragOver={(e) => {
        e.preventDefault();
        setArrastando(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setArrastando(false);
      }}
      onDrop={aoSoltar}
    >
      {/* Cabeçalho: no modo de seleção vira a barra de ações; no balão (compacto) quem mostra o título é o balão. */}
      {selecionados ? (
        <div className="flex items-center gap-1 border-b border-border bg-primary/10 px-2 py-2">
          <button type="button" onClick={() => setSelecionados(null)} aria-label="Cancelar seleção" className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-foreground">
            <FaXmark aria-hidden="true" />
          </button>
          <span className="flex-1 font-bold text-foreground">
            {selecionados.size} {selecionados.size === 1 ? 'selecionada' : 'selecionadas'}
          </span>
          <button type="button" onClick={() => copiar(listaSelecionada)} aria-label="Copiar selecionadas" className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-foreground">
            <FaRegCopy aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => favoritar(listaSelecionada.map((m) => m.id))}
            aria-label="Favoritar selecionadas"
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-foreground"
          >
            <FaRegStar aria-hidden="true" />
          </button>
          {todasMinhas && (
            <button type="button" onClick={apagarSelecionadas} aria-label="Apagar selecionadas" className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-danger-text">
              <FaTrash aria-hidden="true" />
            </button>
          )}
        </div>
      ) : (
        !compacto && (
          <div className="flex items-center gap-3 border-b border-border px-5 py-4">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary-text">
              <FaComments aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-bold text-foreground">{titulo}</h2>
              <p className="text-xs text-foreground-muted">{subtitulo}</p>
            </div>
          </div>
        )
      )}

      {/* Mensagem fixada */}
      {fixada && !selecionados && (
        <div className="flex items-center gap-2 border-b border-border bg-card px-3 py-2">
          <FaThumbtack aria-hidden="true" className="shrink-0 text-primary-text" />
          <button type="button" onClick={() => irPara(fixada.id)} className="min-w-0 flex-1 cursor-pointer text-left">
            <span className="block text-[11px] font-bold text-primary-text">Mensagem fixada</span>
            <span className="block truncate text-sm text-foreground">{previa(fixada)}</span>
          </button>
          <button
            type="button"
            onClick={() => executarComAviso(() => fixarMensagem(caminho, fixada))}
            aria-label="Desafixar mensagem"
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-foreground-muted"
          >
            <FaXmark aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Mensagens */}
      <div ref={listaRef} onScroll={aoRolar} role="log" aria-live="polite" aria-label="Mensagens" className="flex-1 overflow-y-auto overflow-x-hidden px-3 py-4">
        {carregando && (
          <div className="space-y-3" aria-busy="true">
            <span className="sr-only">Carregando mensagens...</span>
            {[0, 1, 2].map((i) => (
              <div key={i} className={`h-12 w-2/3 animate-pulse rounded-2xl bg-foreground/10 ${i === 1 ? 'ml-auto' : ''}`} />
            ))}
          </div>
        )}

        {erroConversa && (
          <p role="alert" className="flex items-center gap-2 rounded-xl bg-danger-text/10 p-4 text-sm font-semibold text-danger-text">
            <FaTriangleExclamation aria-hidden="true" /> {erroConversa}
          </p>
        )}

        {!carregando && !erroConversa && mensagens.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <FaComments aria-hidden="true" className="text-4xl text-primary/40" />
            <p className="mt-3 font-bold text-foreground">Nenhuma mensagem ainda</p>
            <p className="mt-1 text-sm text-foreground-muted">Dê o primeiro passo e mande um oi! 👋</p>
          </div>
        )}

        <ul>
          {mensagens.map((m, i) => {
            const minha = m.autorUid === usuarioUid;
            const anterior = mensagens[i - 1];
            const novoDia = !anterior || diaDe(anterior.criadoEm) !== diaDe(m.criadoEm);
            // Foto, nome e anel de agora (não os de quando a mensagem foi enviada).
            const atual = autorAtual(m.autorUid, { nome: m.autorNome, anel: m.autorAnel, avatarId: m.autorAvatarId });
            const agrupada =
              !novoDia && anterior.autorUid === m.autorUid && new Date(m.criadoEm) - new Date(anterior.criadoEm) < CINCO_MINUTOS;

            return (
              <li key={m.id}>
                {novoDia && (
                  <div className="my-4 flex items-center gap-3 text-xs font-semibold text-foreground-muted">
                    <span className="h-px flex-1 bg-border" />
                    {rotuloDia(m.criadoEm)}
                    <span className="h-px flex-1 bg-border" />
                  </div>
                )}

                <BolhaMensagem
                  mensagem={{ ...m, autorNome: atual.nome, autorAnel: atual.anel }}
                  fotoId={atual.avatarId || fotosMembros[m.autorUid] || null}
                  minha={minha}
                  emGrupo={emGrupo}
                  agrupada={agrupada}
                  uidAtual={usuarioUid}
                  favorita={favoritas.has(m.id)}
                  nova={novas.has(m.id)}
                  destacada={destacada === m.id}
                  modoSelecao={Boolean(selecionados)}
                  selecionada={Boolean(selecionados?.has(m.id))}
                  onAlternarSelecao={() => alternarSelecao(m.id)}
                  onAbrirMenu={() => setMenuDe(m)}
                  onReagir={(emoji) => executarComAviso(() => reagirMensagem(caminho, m, emoji))}
                  onIrParaResposta={irPara}
                  onAbrirImagem={setImagemAberta}
                  onImagemCarregada={() => pertoDoFim.current && rolarParaOFim()}
                />
              </li>
            );
          })}
        </ul>
      </div>

      {/* Aviso rápido (copiado, fixada, favoritos...) */}
      {aviso && (
        <div role="status" className="pointer-events-none absolute inset-x-0 bottom-24 z-20 flex justify-center">
          <span className="flex items-center gap-2 rounded-full bg-foreground px-4 py-2 text-sm font-semibold text-background shadow-lg animate-fadeIn">
            <FaCheck aria-hidden="true" /> {aviso}
          </span>
        </div>
      )}

      {/* Escrever mensagem */}
      <form onSubmit={enviar} className="relative border-t border-border bg-card p-3">
        {painelMontado && (
          <div className="absolute inset-x-3 bottom-full z-30 mb-2">
            <PainelExpressoes
              key={abaPainel}
              usuarioUid={usuarioUid}
              abaInicial={abaPainel}
              onEmoji={inserirEmoji}
              onGif={(gif) => enviarRapido({ gif })}
              onGifDoCelular={() => escolherArquivo('image/gif').then((arquivo) => arquivo && anexarArquivo(arquivo))}
              onFigurinha={(imagemId) => enviarRapido({ figurinha: { imagemId } })}
              onErro={setErroEnvio}
              onAviso={mostrarAviso}
              onFechar={() => setEmojisAbertos(false)}
              saindo={painelSaindo}
            />
          </div>
        )}

        {erroEnvio && (
          <p role="alert" className="mb-2 flex items-center gap-2 text-xs font-semibold text-danger-text">
            <FaTriangleExclamation aria-hidden="true" /> {erroEnvio}
          </p>
        )}

        {/* Respondendo / editando */}
        {(respondendo || editando) && (
          <div className="mb-2 flex items-center gap-2 rounded-xl border-l-4 border-primary bg-primary/10 px-3 py-2 animate-fadeIn">
            {editando ? <FaPen aria-hidden="true" className="shrink-0 text-primary-text" /> : <FaReply aria-hidden="true" className="shrink-0 text-primary-text" />}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-primary-text">
                {editando ? 'Editando mensagem' : `Respondendo a ${respondendo.autorUid === usuarioUid ? 'você' : respondendo.autorNome}`}
              </p>
              <p className="truncate text-xs text-foreground-muted">{previa(editando || respondendo)}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (editando) limparCampo();
                setEditando(null);
                setRespondendo(null);
              }}
              aria-label={editando ? 'Cancelar edição' : 'Cancelar resposta'}
              className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-foreground-muted"
            >
              <FaXmark aria-hidden="true" />
            </button>
          </div>
        )}

        {!editando && anexo.itens.length > 0 && (
          <div className="mb-3">
            <PreviaAnexoMidia anexo={anexo} compacto />
          </div>
        )}

        {(imagem || processandoImagem) && !editando && (
          <div className="mb-3 flex items-center gap-3">
            {imagem ? (
              <div className="relative">
                <img src={imagem} alt="Pré-visualização da imagem a enviar" className="h-20 w-20 rounded-xl border border-border object-cover" />
                <button
                  type="button"
                  onClick={() => setImagem(null)}
                  aria-label="Remover imagem"
                  className="absolute -right-2 -top-2 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-foreground text-xs text-background shadow"
                >
                  <FaXmark aria-hidden="true" />
                </button>
              </div>
            ) : (
              <div className="h-20 w-20 animate-pulse rounded-xl bg-foreground/10" />
            )}
            <p className="text-xs text-foreground-muted">
              {imagem ? 'Imagem pronta. Escreva uma legenda se quiser e envie.' : 'Preparando a imagem...'}
            </p>
          </div>
        )}

        {gravacao ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={cancelarAudio}
              aria-label="Cancelar áudio"
              className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-lg text-danger-text active:bg-foreground/5"
            >
              <FaTrash aria-hidden="true" />
            </button>
            <div role="status" className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-xl border border-border bg-background px-3">
              <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-red-500" />
              <span className="text-sm font-semibold tabular-nums text-foreground">{duracaoTexto(Math.floor(segundosGravados))}</span>
              <span className="truncate text-xs text-foreground-muted">Gravando áudio (até {AUDIO.duracaoMaxima / 60} min)</span>
            </div>
            <button
              type="button"
              onClick={enviarAudio}
              aria-label="Enviar áudio"
              className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-primary-dark text-white shadow-sm transition active:scale-90 dark:text-slate-950"
            >
              <FaPaperPlane aria-hidden="true" />
            </button>
          </div>
        ) : (
        <div className="flex items-end gap-2">

          <div className="flex min-h-11 flex-1 items-end rounded-xl border border-border bg-background focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/30">
            <button
              type="button"
              onClick={() => abrirPainel(abaPainel)}
              data-abre-painel
              aria-label="Emojis, GIFs e figurinhas"
              aria-expanded={emojisAbertos}
              className={`flex h-11 w-10 shrink-0 cursor-pointer items-center justify-center text-lg transition ${emojisAbertos ? 'text-primary-text' : 'text-foreground-muted'}`}
            >
              <FaRegFaceSmile aria-hidden="true" />
            </button>

            <label htmlFor={`mensagem-${idBase}`} className="sr-only">Mensagem</label>
            <textarea
              id={`mensagem-${idBase}`}
              ref={textoRef}
              rows={1}
              value={texto}
              maxLength={CHAT.limiteTexto}
              placeholder={editando ? 'Edite a mensagem...' : 'Mensagem'}
              lang="pt-BR"
              spellCheck
              autoCorrect="on"
              autoCapitalize="sentences"
              onChange={(e) => {
                setTexto(e.target.value);
                ajustarAltura(e.target);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) enviar(e);
                if (e.key === 'Escape') {
                  setRespondendo(null);
                  if (editando) {
                    setEditando(null);
                    limparCampo();
                  }
                }
              }}
              onPaste={aoColar}
              className="max-h-32 min-h-11 flex-1 resize-none bg-transparent py-2.5 pr-2 text-[15px] text-foreground placeholder:text-foreground-muted/70 focus:outline-none"
            />

            {!editando && (
              <button
                type="button"
                onClick={abrirFoto}
                disabled={processandoImagem || enviando || anexo.cheio}
                aria-label="Anexar imagem, vídeo ou GIF"
                className="flex h-11 w-10 shrink-0 cursor-pointer items-center justify-center text-foreground-muted transition disabled:opacity-50"
              >
                <FaImage aria-hidden="true" />
              </button>
            )}
          </div>

          {podeGravar || enviandoAudio ? (
            // Sem texto nem anexo: o botão vira o microfone (como no WhatsApp).
            <button
              type="button"
              onClick={comecarAudio}
              disabled={enviandoAudio}
              aria-label={enviandoAudio ? 'Enviando áudio' : 'Gravar áudio'}
              className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-primary-dark text-white shadow-sm transition active:scale-90 disabled:opacity-60 dark:text-slate-950"
            >
              {enviandoAudio ? (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
              ) : (
                <FaMicrophone aria-hidden="true" />
              )}
            </button>
          ) : (
            <button
              type="submit"
              disabled={enviando || processandoImagem || anexo.ocupado || (!editando && !texto.trim() && !imagem && !anexo.temMidia)}
              aria-label={editando ? 'Salvar edição' : 'Enviar mensagem'}
              className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-primary-dark text-white shadow-sm transition active:scale-90 disabled:cursor-not-allowed disabled:opacity-50 dark:text-slate-950"
            >
              {editando ? <FaCheck aria-hidden="true" /> : <FaPaperPlane aria-hidden="true" />}
            </button>
          )}
        </div>
        )}

        {texto.length > CHAT.limiteTexto * 0.8 && (
          <p className="mt-1 text-right text-[11px] text-foreground-muted">{texto.length}/{CHAT.limiteTexto}</p>
        )}
      </form>

      {/* Aviso ao arrastar uma imagem sobre o chat */}
      {arrastando && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center border-4 border-dashed border-primary bg-card/90 text-lg font-bold text-primary-text">
          <FaImage aria-hidden="true" className="mr-2" /> Solte a imagem para anexar
        </div>
      )}

      {/* Menu da mensagem */}
      {menuMensagem && (
        <MenuMensagem
          mensagem={menuMensagem}
          minha={menuMensagem.autorUid === usuarioUid}
          minhaReacao={menuMensagem.reacoes?.[usuarioUid]}
          favorita={favoritas.has(menuMensagem.id)}
          onReagir={(emoji) => executarComAviso(() => reagirMensagem(caminho, menuMensagem, emoji))}
          acoes={acoesDoMenu(menuMensagem)}
          onFechar={() => setMenuDe(null)}
        />
      )}

      <InfoMensagem mensagem={infoDe && mensagens.find((m) => m.id === infoDe.id)} onFechar={() => setInfoDe(null)} />
      <EncaminharMensagem
        mensagem={encaminharDe}
        caminhoAtual={caminho}
        onFechar={() => setEncaminharDe(null)}
        onEncaminhada={(destino) => mostrarAviso(`Encaminhada para ${destino}`)}
      />

      {janelaRecorte}

      {/* Imagem ampliada (em portal para ficar acima de qualquer cabeçalho ou barra) */}
      {imagemMontada &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Imagem ampliada"
            onClick={() => setImagemAberta(null)}
            className={`fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/90 p-4 ${imagemSaindo ? 'saida-fade' : 'animate-fadeIn'}`}
          >
            <button
              type="button"
              onClick={() => setImagemAberta(null)}
              aria-label="Fechar imagem"
              className="absolute right-4 top-[max(1rem,var(--ion-safe-area-top))] flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
            >
              <FaXmark aria-hidden="true" />
            </button>
            <img src={ultimaImagem.current} alt="Imagem ampliada da conversa" className={`max-h-full max-w-full rounded-xl shadow-2xl ${imagemSaindo ? 'saida-escala' : 'animate-scaleUp'}`} />
          </div>,
          raizPortal()
        )}
    </section>
  );
}
