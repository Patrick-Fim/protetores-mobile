import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { raizPortal } from '../lib/portal';
import { FaWifi, FaCloudArrowUp, FaCircleCheck } from 'react-icons/fa6';
import { useAuth } from '../context/AuthContext';
import { criarMissao } from '../lib/servicos';
import { ehErroDeConexao, removerDaFila, useFila, useOnline } from '../lib/offline';

// Faixa no topo quando o aparelho fica sem internet. Quando a conexão volta,
// envia sozinho as denúncias que ficaram guardadas.
export default function AvisoOffline() {
  const online = useOnline();
  const { usuario, perfil, setPerfil } = useAuth();
  const fila = useFila(usuario?.uid);
  const [mensagem, setMensagem] = useState('');
  const enviando = useRef(false);
  const estavaOffline = useRef(!online);

  useEffect(() => {
    if (!online) {
      estavaOffline.current = true;
      setMensagem('');
      return undefined;
    }
    if (estavaOffline.current) {
      estavaOffline.current = false;
      setMensagem('Conexão de volta!');
      const t = setTimeout(() => setMensagem(''), 3000);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [online]);

  // Envia a fila (uma por vez) quando há internet e alguém logado.
  useEffect(() => {
    if (!online || !usuario || !perfil || !fila.length || enviando.current) return;
    enviando.current = true;
    (async () => {
      let enviadas = 0;
      for (const item of fila) {
        try {
          const resposta = await criarMissao(item.formulario, item.capa, perfil);
          if (resposta?.perfil) setPerfil(resposta.perfil);
          removerDaFila(item.id);
          enviadas++;
        } catch (erro) {
          if (ehErroDeConexao(erro)) break;
          // Erro de verdade (ex.: dado inválido): tira da fila para não travar as outras.
          removerDaFila(item.id);
        }
      }
      enviando.current = false;
      if (enviadas) {
        setMensagem(`${enviadas} ${enviadas === 1 ? 'denúncia guardada foi enviada' : 'denúncias guardadas foram enviadas'}!`);
        setTimeout(() => setMensagem(''), 4000);
      }
    })();
  }, [online, usuario, perfil, fila, setPerfil]);

  if (online && !mensagem) return null;

  return createPortal(
    <div
      role="status"
      className={`fixed inset-x-0 top-0 z-[130] flex items-center justify-center gap-2 px-4 pb-1.5 pt-[calc(var(--ion-safe-area-top)+0.375rem)] text-center text-xs font-bold text-white shadow-md animate-fadeIn ${
        online ? 'bg-green-600' : 'bg-slate-700'
      }`}
    >
      {online ? (
        <>
          <FaCircleCheck aria-hidden="true" /> {mensagem}
        </>
      ) : (
        <>
          <FaWifi aria-hidden="true" className="opacity-60" />
          Você está offline. O que já foi aberto continua aqui
          {fila.length > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2 py-0.5">
              <FaCloudArrowUp aria-hidden="true" /> {fila.length} na fila
            </span>
          )}
        </>
      )}
    </div>,
    raizPortal()
  );
}
