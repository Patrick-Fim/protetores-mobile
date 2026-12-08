import { useCallback, useEffect, useRef, useState } from 'react';
import { FaXmark } from 'react-icons/fa6';
import { apagarMidia, descartarPrevia, enviarMidia, prepararMidia } from '../lib/midias';

export const MAX_MIDIAS = 4;

let proximaChave = 1;

// Vídeos/GIFs anexados numa caixa de texto (nova publicação, chat), antes de enviar. Até 4.
// anexar(arquivo) prepara (e comprime o vídeo, se preciso) — um de cada vez, na ordem escolhida.
// enviar() sobe todos e devolve a lista de referências para guardar na publicação/mensagem.
export function useAnexoMidia(onErro) {
  const [itens, setItens] = useState([]); // [{ chave, midia?: resultado de prepararMidia, progresso?: { valor, rotulo } }]
  const lista = useRef([]);
  const fila = useRef(Promise.resolve());

  const atualizar = (fn) => {
    lista.current = fn(lista.current);
    setItens(lista.current);
  };
  const mudarItem = (chave, dados) => atualizar((l) => l.map((i) => (i.chave === chave ? { ...i, ...dados } : i)));

  useEffect(() => () => lista.current.forEach((i) => descartarPrevia(i.midia)), []);

  const anexar = useCallback(
    (arquivo) => {
      if (lista.current.length >= MAX_MIDIAS) {
        onErro?.(`Dá para enviar até ${MAX_MIDIAS} vídeos/GIFs por vez.`);
        return;
      }
      const chave = proximaChave++;
      const rotulo = arquivo.type === 'image/gif' ? 'Preparando o GIF...' : 'Preparando o vídeo...';
      atualizar((l) => [...l, { chave, progresso: { valor: 0, rotulo: 'Na fila...' } }]);

      // Um de cada vez: a compressão de vídeo usa o mesmo player escondido.
      fila.current = fila.current.then(async () => {
        if (!lista.current.some((i) => i.chave === chave)) return; // removido enquanto esperava
        mudarItem(chave, { progresso: { valor: 0, rotulo } });
        try {
          const pronta = await prepararMidia(arquivo, (valor, novoRotulo) => {
            const atual = lista.current.find((i) => i.chave === chave);
            if (atual) mudarItem(chave, { progresso: { valor, rotulo: novoRotulo || atual.progresso?.rotulo || rotulo } });
          });
          if (!lista.current.some((i) => i.chave === chave)) return descartarPrevia(pronta);
          mudarItem(chave, { midia: pronta, progresso: null });
        } catch (erro) {
          atualizar((l) => l.filter((i) => i.chave !== chave));
          onErro?.(erro.message || 'Não foi possível usar este arquivo.');
        }
      });
    },
    [onErro]
  );

  const remover = useCallback((chave) => {
    atualizar((l) => {
      l.filter((i) => i.chave === chave).forEach((i) => descartarPrevia(i.midia));
      return l.filter((i) => i.chave !== chave);
    });
  }, []);

  const limpar = useCallback(() => {
    atualizar((l) => {
      l.forEach((i) => descartarPrevia(i.midia));
      return [];
    });
  }, []);

  // Sobe todos os arquivos (em ordem). Devolve [{ id, tipo, ... }]; se algum falhar, apaga os já enviados.
  const enviar = useCallback(async () => {
    const prontos = lista.current.filter((i) => i.midia);
    const enviados = [];
    try {
      for (const [n, item] of prontos.entries()) {
        const rotulo = prontos.length > 1 ? `Enviando ${n + 1} de ${prontos.length}...` : 'Enviando...';
        mudarItem(item.chave, { progresso: { valor: 0, rotulo } });
        enviados.push(await enviarMidia(item.midia, (valor) => mudarItem(item.chave, { progresso: { valor, rotulo } })));
        mudarItem(item.chave, { progresso: null });
      }
      return enviados;
    } catch (erro) {
      enviados.forEach((m) => apagarMidia(m.id));
      prontos.forEach((i) => mudarItem(i.chave, { progresso: null }));
      throw erro;
    }
  }, []);

  const preparando = itens.some((i) => i.progresso);
  return {
    itens,
    midias: itens.filter((i) => i.midia).map((i) => i.midia),
    temMidia: itens.some((i) => i.midia),
    ocupado: preparando,
    cheio: itens.length >= MAX_MIDIAS,
    progressoTexto: itens.find((i) => i.progresso)?.progresso,
    anexar,
    remover,
    limpar,
    enviar,
  };
}

function MiniaturaAnexo({ item, onRemover, compacto }) {
  const { midia, progresso } = item;
  const pct = Math.round((progresso?.valor || 0) * 100);
  const tamanho = compacto ? 'h-20 w-20' : 'h-28 w-28';
  return (
    <div className={`relative shrink-0 overflow-hidden rounded-xl border border-border bg-black ${tamanho}`}>
      {midia ? (
        midia.tipo === 'gif' ? (
          <img src={midia.previa} alt="GIF escolhido" className="h-full w-full object-cover" />
        ) : (
          <video src={midia.previa} poster={midia.capa || undefined} muted playsInline className="h-full w-full object-cover" />
        )
      ) : (
        <div className="h-full w-full animate-pulse bg-foreground/10" />
      )}

      {progresso ? (
        <div className="absolute inset-x-0 bottom-0 bg-black/70 px-1.5 py-1">
          <div
            className="h-1 overflow-hidden rounded-full bg-white/25"
            role="progressbar"
            aria-label={progresso.rotulo}
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="h-full rounded-full bg-white transition-[width]" style={{ width: `${Math.max(4, pct)}%` }} />
          </div>
        </div>
      ) : (
        midia && (
          <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1 py-px text-[9px] font-black text-white">
            {midia.tipo === 'gif' ? 'GIF' : 'VÍDEO'}
          </span>
        )
      )}

      <button
        type="button"
        onClick={() => onRemover(item.chave)}
        aria-label={midia?.tipo === 'gif' ? 'Remover GIF' : 'Remover vídeo'}
        className="absolute right-1 top-1 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-black/60 text-xs text-white"
      >
        <FaXmark aria-hidden="true" />
      </button>
    </div>
  );
}

// Fileira com os anexos (role para o lado quando há vários), progresso e botão de remover em cada um.
export function PreviaAnexoMidia({ anexo, compacto = false }) {
  if (!anexo.itens.length) return null;
  const p = anexo.progressoTexto;
  return (
    <div className={compacto ? '' : 'mt-2'}>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {anexo.itens.map((item) => (
          <MiniaturaAnexo key={item.chave} item={item} onRemover={anexo.remover} compacto={compacto} />
        ))}
      </div>
      <p className="mt-1 text-xs text-foreground-muted">
        {p
          ? `${p.rotulo} ${p.valor > 0 ? `${Math.round(p.valor * 100)}%` : ''}`
          : `${anexo.itens.length} de ${MAX_MIDIAS} · escreva uma legenda se quiser e envie.`}
      </p>
    </div>
  );
}
