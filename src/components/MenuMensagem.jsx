import { useEffect, useState } from 'react';
import { TbSticker } from 'react-icons/tb';
import { createPortal } from 'react-dom';
import { useSaidaAnimada } from '../lib/animacoes';
import { raizPortal } from '../lib/portal';
import {
  FaCircleInfo,
  FaReply,
  FaRegCopy,
  FaShare,
  FaThumbtack,
  FaRegStar,
  FaStar,
  FaPen,
  FaRegSquareCheck,
  FaTrash,
  FaPlus,
} from 'react-icons/fa6';
import SeletorEmoji from './SeletorEmoji';
import { REACOES_RAPIDAS } from '../lib/chat';

// Menu de uma mensagem (estilo WhatsApp): reações rápidas no topo e a lista de ações.
// acoes: { info, responder, copiar, encaminhar, fixar, favoritar, editar, selecionar, apagar } → funções (ou null).
export default function MenuMensagem({ mensagem, minha, minhaReacao, favorita, onReagir, acoes, onFechar }) {
  // Fechar anima a saída (desce e some) e só depois avisa a conversa.
  const [saindo, fechar] = useSaidaAnimada(onFechar, 200);
  const [maisEmojis, setMaisEmojis] = useState(false);
  const [confirmandoApagar, setConfirmandoApagar] = useState(false);

  useEffect(() => {
    const aoTeclar = (e) => e.key === 'Escape' && fechar();
    window.addEventListener('keydown', aoTeclar);
    return () => window.removeEventListener('keydown', aoTeclar);
  }, [fechar]);

  const executar = (acao) => () => {
    fechar();
    acao();
  };

  const itens = [
    acoes.info && { Icon: FaCircleInfo, rotulo: 'Dados da mensagem', acao: acoes.info },
    acoes.responder && { Icon: FaReply, rotulo: 'Responder', acao: acoes.responder },
    acoes.copiar && { Icon: FaRegCopy, rotulo: 'Copiar', acao: acoes.copiar },
    acoes.encaminhar && { Icon: FaShare, rotulo: 'Encaminhar', acao: acoes.encaminhar },
    acoes.fixar && { Icon: FaThumbtack, rotulo: mensagem.fixada ? 'Desafixar' : 'Fixar', acao: acoes.fixar },
    acoes.favoritar && { Icon: favorita ? FaStar : FaRegStar, rotulo: favorita ? 'Desfavoritar' : 'Favoritar', acao: acoes.favoritar },
    acoes.salvarFigurinha && { Icon: TbSticker, rotulo: 'Salvar figurinha', acao: acoes.salvarFigurinha },
    acoes.virarFigurinha && { Icon: TbSticker, rotulo: 'Transformar em figurinha', acao: acoes.virarFigurinha },
    acoes.editar && { Icon: FaPen, rotulo: 'Editar', acao: acoes.editar },
  ].filter(Boolean);

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label="Opções da mensagem">
      <button type="button" aria-label="Fechar menu" onClick={() => fechar()} className={`absolute inset-0 cursor-default bg-slate-950/50 ${saindo ? 'saida-fade' : 'animate-fadeIn'}`} />

      <div className={`relative w-full max-w-sm px-3 pb-[max(0.75rem,var(--ion-safe-area-bottom))] ${saindo ? 'saida-menu' : 'animate-subirMenu'}`}>
        {/* Reações rápidas */}
        {!mensagem.apagada && (
          <div className="mb-2 flex items-center justify-between rounded-full border border-border bg-card px-2 py-1.5 shadow-xl">
            {REACOES_RAPIDAS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={executar(() => onReagir(emoji))}
                aria-label={`Reagir com ${emoji}`}
                aria-pressed={minhaReacao === emoji}
                className={`flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-2xl transition active:scale-90 ${
                  minhaReacao === emoji ? 'bg-primary/20' : ''
                }`}
              >
                {emoji}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setMaisEmojis((v) => !v)}
              aria-label="Mais emojis"
              aria-expanded={maisEmojis}
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-foreground/10 text-foreground-muted"
            >
              <FaPlus aria-hidden="true" />
            </button>
          </div>
        )}

        {maisEmojis && <SeletorEmoji className="mb-2" onEscolher={(emoji) => { fechar(); onReagir(emoji); }} />}

        {/* Ações */}
        <ul className="overflow-hidden rounded-2xl border border-border bg-card shadow-xl">
          {itens.map(({ Icon, rotulo, acao }) => (
            <li key={rotulo}>
              <button
                type="button"
                onClick={executar(acao)}
                className="flex w-full cursor-pointer items-center gap-4 px-5 py-3 text-left text-[15px] text-foreground active:bg-foreground/5"
              >
                <Icon aria-hidden="true" className="w-4 text-foreground-muted" /> {rotulo}
              </button>
            </li>
          ))}

          {acoes.selecionar && (
            <li className="border-t border-border">
              <button
                type="button"
                onClick={executar(acoes.selecionar)}
                className="flex w-full cursor-pointer items-center gap-4 px-5 py-3 text-left text-[15px] text-foreground active:bg-foreground/5"
              >
                <FaRegSquareCheck aria-hidden="true" className="w-4 text-foreground-muted" /> Selecionar
              </button>
            </li>
          )}

          {acoes.apagar && minha && (
            <li className="border-t border-border">
              {confirmandoApagar ? (
                <div className="flex items-center gap-2 px-5 py-2.5">
                  <span className="flex-1 text-sm text-foreground">Apagar para todos?</span>
                  <button type="button" onClick={() => setConfirmandoApagar(false)} className="cursor-pointer rounded-full px-3 py-1.5 text-sm font-semibold text-foreground-muted">
                    Cancelar
                  </button>
                  <button type="button" onClick={executar(acoes.apagar)} className="cursor-pointer rounded-full bg-ring-fire px-3 py-1.5 text-sm font-bold text-white">
                    Apagar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmandoApagar(true)}
                  className="flex w-full cursor-pointer items-center gap-4 px-5 py-3 text-left text-[15px] text-danger-text active:bg-danger-text/5"
                >
                  <FaTrash aria-hidden="true" className="w-4" /> Apagar
                </button>
              )}
            </li>
          )}
        </ul>
      </div>
    </div>,
    raizPortal()
  );
}
