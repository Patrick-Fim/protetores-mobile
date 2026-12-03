import { useEffect, useState } from 'react';
import { FaCheck, FaShare, FaUsers } from 'react-icons/fa6';
import Modal from './Modal';
import Avatar from './Avatar';
import { carregarPerfisPublicos } from '../lib/servicos';
import { encaminharMensagem } from '../lib/chat';
import { getRing } from '../lib/rings';
import { useAuth } from '../context/AuthContext';
import { useAmigos } from '../context/AmigosContext';

const formatoCompleto = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: 'long',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'America/Sao_Paulo',
});
const formatar = (iso) => (iso ? formatoCompleto.format(new Date(iso)) : '—');

// "Dados da mensagem": quando foi enviada/editada/fixada e quem reagiu.
export function InfoMensagem({ mensagem, onFechar }) {
  const [perfis, setPerfis] = useState({});
  const reacoes = Object.entries(mensagem?.reacoes || {});

  useEffect(() => {
    if (!mensagem) return;
    const uids = [...Object.keys(mensagem.reacoes || {}), mensagem.fixadaPor].filter(Boolean);
    if (uids.length) carregarPerfisPublicos(uids).then(setPerfis).catch(() => {});
  }, [mensagem]);

  return (
    <Modal isOpen={Boolean(mensagem)} onClose={onFechar} title="Dados da mensagem">
      {mensagem && (
        <div className="space-y-4">
          <p className="line-clamp-3 rounded-xl bg-foreground/5 px-3 py-2 text-sm text-foreground">
            {mensagem.texto || (mensagem.imagem ? '📷 Foto' : '')}
          </p>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-foreground-muted">Enviada por</dt>
              <dd className="font-semibold text-foreground">{mensagem.autorNome}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-foreground-muted">Enviada em</dt>
              <dd className="text-right font-semibold text-foreground">{formatar(mensagem.criadoEm)}</dd>
            </div>
            {mensagem.editadaEm && (
              <div className="flex justify-between gap-3">
                <dt className="text-foreground-muted">Editada em</dt>
                <dd className="text-right font-semibold text-foreground">{formatar(mensagem.editadaEm)}</dd>
              </div>
            )}
            {mensagem.encaminhada && (
              <div className="flex justify-between gap-3">
                <dt className="text-foreground-muted">Origem</dt>
                <dd className="font-semibold text-foreground">Encaminhada</dd>
              </div>
            )}
            {mensagem.fixada && (
              <div className="flex justify-between gap-3">
                <dt className="text-foreground-muted">Fixada por</dt>
                <dd className="text-right font-semibold text-foreground">
                  {perfis[mensagem.fixadaPor]?.nome || '—'} · {formatar(mensagem.fixadaEm)}
                </dd>
              </div>
            )}
          </dl>

          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-foreground-muted">
              Reações ({reacoes.length})
            </h3>
            {reacoes.length === 0 ? (
              <p className="text-sm text-foreground-muted">Ninguém reagiu ainda.</p>
            ) : (
              <ul className="space-y-2">
                {reacoes.map(([uid, emoji]) => (
                  <li key={uid} className="flex items-center gap-3">
                    <Avatar nome={perfis[uid]?.nome || '?'} anel={perfis[uid]?.anel} fotoId={perfis[uid]?.avatarId} tamanho="sm" />
                    <span className="flex-1 truncate text-sm font-semibold text-foreground">{perfis[uid]?.nome || 'Protetor'}</span>
                    <span className="text-xl">{emoji}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}

// "Encaminhar": escolhe para onde mandar (amigos e o chat do seu time).
export function EncaminharMensagem({ mensagem, caminhoAtual, onFechar, onEncaminhada }) {
  const { perfil } = useAuth();
  const { amigos, parCom } = useAmigos();
  const [enviando, setEnviando] = useState('');
  const [enviados, setEnviados] = useState([]);
  const [erro, setErro] = useState('');
  const atual = caminhoAtual.join('/');

  const ring = getRing(perfil?.anel);
  const destinos = [
    perfil?.anel && {
      id: `time-${perfil.anel}`,
      nome: `Chat do Time ${ring.label}`,
      caminho: ['times', perfil.anel, 'mensagens'],
      icone: (
        <span className={`flex h-8 w-8 items-center justify-center rounded-full text-white dark:text-slate-950 ${ring.bg}`}>
          <FaUsers aria-hidden="true" className="text-xs" />
        </span>
      ),
    },
    ...amigos.map((a) => ({
      id: a.uid,
      nome: a.perfil?.nome || 'Amigo',
      caminho: ['conversas', parCom(a.uid), 'mensagens'],
      icone: <Avatar nome={a.perfil?.nome || '?'} anel={a.perfil?.anel} fotoId={a.perfil?.avatarId} tamanho="sm" />,
    })),
  ].filter((d) => d && d.caminho.join('/') !== atual);

  const enviar = async (destino) => {
    try {
      setErro('');
      setEnviando(destino.id);
      await encaminharMensagem(mensagem, destino.caminho, perfil);
      setEnviados((l) => [...l, destino.id]);
      onEncaminhada?.(destino.nome);
    } catch (falha) {
      setErro(falha.message);
    } finally {
      setEnviando('');
    }
  };

  return (
    <Modal isOpen={Boolean(mensagem)} onClose={onFechar} title="Encaminhar mensagem">
      {mensagem && (
        <div className="space-y-3">
          <p className="line-clamp-2 rounded-xl bg-foreground/5 px-3 py-2 text-sm text-foreground">
            {mensagem.texto || (mensagem.imagem ? '📷 Foto' : '')}
          </p>
          {erro && <p role="alert" className="text-sm font-semibold text-danger-text">{erro}</p>}
          {destinos.length === 0 ? (
            <p className="text-sm text-foreground-muted">Adicione amigos para encaminhar mensagens.</p>
          ) : (
            <ul className="divide-y divide-border">
              {destinos.map((d) => {
                const feito = enviados.includes(d.id);
                return (
                  <li key={d.id} className="flex items-center gap-3 py-2.5">
                    {d.icone}
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">{d.nome}</span>
                    <button
                      type="button"
                      disabled={feito || enviando === d.id}
                      onClick={() => enviar(d)}
                      className={`flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold ${
                        feito ? 'bg-accent/15 text-accent-text' : 'bg-primary-dark text-white dark:text-slate-950'
                      } disabled:cursor-default`}
                    >
                      {feito ? <><FaCheck aria-hidden="true" /> Enviada</> : enviando === d.id ? 'Enviando...' : <><FaShare aria-hidden="true" /> Enviar</>}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </Modal>
  );
}
