import { useState } from 'react';
import Modal from './Modal';
import { MOTIVOS_DENUNCIA, denunciar } from '../lib/moderacao';

// Janela "Denunciar": escolhe o motivo e envia para a moderação.
// alvo: { tipo: 'post' | 'comentario' | 'usuario', id, postId?, autorUid, resumo }
export default function Denunciar({ alvo, onFechar, onEnviada, onErro }) {
  const [motivo, setMotivo] = useState('');
  const [detalhe, setDetalhe] = useState('');
  const [enviando, setEnviando] = useState(false);

  const nomes = { post: 'publicação', comentario: 'comentário', usuario: 'perfil' };

  const enviar = async (e) => {
    e.preventDefault();
    if (!motivo) return;
    try {
      setEnviando(true);
      await denunciar(alvo, motivo, detalhe);
      onEnviada?.();
      onFechar();
    } catch (erro) {
      onErro?.(erro.message);
      onFechar();
    }
  };

  return (
    <Modal isOpen onClose={onFechar} title={`Denunciar ${nomes[alvo.tipo]}`}>
      <form onSubmit={enviar} className="space-y-4 p-5" onClick={(e) => e.stopPropagation()}>
        <p className="text-sm text-foreground-muted">
          Sua denúncia é anônima para quem foi denunciado. Com {3} denúncias o conteúdo fica oculto até a moderação revisar.
        </p>
        <fieldset className="space-y-2">
          <legend className="sr-only">Motivo</legend>
          {MOTIVOS_DENUNCIA.map((m) => (
            <label
              key={m.id}
              className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 text-sm font-semibold ${
                motivo === m.id ? 'border-primary bg-primary/10 text-foreground' : 'border-border text-foreground'
              }`}
            >
              <input type="radio" name="motivo" value={m.id} checked={motivo === m.id} onChange={() => setMotivo(m.id)} className="accent-[var(--primary)]" />
              {m.rotulo}
            </label>
          ))}
        </fieldset>
        <textarea
          value={detalhe}
          onChange={(e) => setDetalhe(e.target.value.slice(0, 300))}
          rows={2}
          placeholder="Quer explicar melhor? (opcional)"
          aria-label="Detalhes da denúncia"
          className="w-full resize-none rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
        />
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onFechar} className="cursor-pointer rounded-full px-4 py-2 text-sm font-bold text-foreground-muted">
            Cancelar
          </button>
          <button
            type="submit"
            disabled={!motivo || enviando}
            className="rounded-full bg-red-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-40"
          >
            {enviando ? 'Enviando...' : 'Denunciar'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
