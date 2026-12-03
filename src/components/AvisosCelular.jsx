import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useIonToast } from '@ionic/react';
import { chatbubbleOutline } from 'ionicons/icons';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { useAmigos } from '../context/AmigosContext';
import { useNotificacoes } from '../context/NotificacoesContext';
import { TIPOS_NOTIFICACAO, destinoNotificacao } from '../lib/notificacoes';
import { carregarPerfisPublicos } from '../lib/servicos';
import { appEmSegundoPlano, avisarNoCelular, prepararAvisos } from '../lib/avisosCelular';

// Leva notificações e mensagens novas para a barra do celular quando o app está minimizado.
// Com o app aberto: as notificações já aparecem num balão (NotificacoesContext) e as
// mensagens privadas ganham um balão aqui, a não ser que a conversa já esteja aberta.
export default function AvisosCelular() {
  const navigate = useNavigate();
  const { usuario } = useAuth();
  const { amigos, abrirConversa, naoPerturbe, chatAberto, conversaCom, bloqueados } = useAmigos();
  const { itens } = useNotificacoes();
  const [mostrarBalao] = useIonToast();
  const vistos = useRef(null);
  const estado = useRef({});
  estado.current = { naoPerturbe, chatAberto, conversaCom, bloqueados, amigos };

  // Permissão e o que fazer ao tocar no aviso.
  useEffect(() => {
    if (!usuario) return;
    prepararAvisos((extra) => {
      if (extra.conversaCom) abrirConversa(extra.conversaCom);
      else if (extra.rota) navigate(extra.rota);
    });
  }, [usuario, navigate, abrirConversa]);

  // Notificações novas (curtidas, comentários, menções...).
  useEffect(() => {
    if (!usuario) {
      vistos.current = null;
      return;
    }
    if (vistos.current) {
      const novas = itens.filter((n) => !n.lida && !vistos.current.has(n.id));
      if (novas.length && appEmSegundoPlano() && !estado.current.naoPerturbe) {
        carregarPerfisPublicos(novas.map((n) => n.deUid))
          .then((perfis) =>
            novas.slice(0, 3).forEach((n) =>
              avisarNoCelular({
                titulo: 'Protetores da Terra',
                texto: `${perfis[n.deUid]?.nome || 'Alguém'} ${TIPOS_NOTIFICACAO[n.tipo] || ''}${n.texto ? `: ${n.texto}` : ''}`,
                extra: { rota: destinoNotificacao(n) },
              })
            )
          )
          .catch(() => {});
      }
    }
    vistos.current = new Set(itens.map((n) => n.id));
  }, [itens, usuario]);

  // Mensagens privadas: escuta a última mensagem de cada conversa com amigos.
  const chave = amigos.map((a) => `${a.par}:${a.uid}`).sort().join(',');
  useEffect(() => {
    if (!usuario || !chave) return undefined;
    const paradas = chave.split(',').map((item) => {
      const [par, outroUid] = item.split(':');
      let primeira = true;
      const consulta = query(collection(db, 'conversas', par, 'mensagens'), orderBy('criadoEm', 'desc'), limit(1));
      return onSnapshot(
        consulta,
        (snap) => {
          const nova = snap.docChanges().find((c) => c.type === 'added')?.doc.data();
          if (primeira) {
            primeira = false;
            return;
          }
          if (!nova || nova.autorUid === usuario.uid || nova.apagada) return;
          const { naoPerturbe: quieto, chatAberto: aberto, conversaCom: com, bloqueados: bloq } = estado.current;
          if (quieto || bloq.includes(outroUid)) return;
          const texto = nova.texto || (nova.imagem ? '📷 Foto' : nova.post ? 'Compartilhou uma publicação' : 'Nova mensagem');
          if (appEmSegundoPlano()) {
            avisarNoCelular({ titulo: nova.autorNome || 'Nova mensagem', texto, extra: { conversaCom: outroUid } });
          } else if (!(aberto && com === outroUid)) {
            mostrarBalao({
              message: `${nova.autorNome || 'Amigo'}: ${texto}`.slice(0, 120),
              duration: 3000,
              position: 'top',
              icon: chatbubbleOutline,
              cssClass: 'balao-notificacao',
              buttons: [{ text: 'Abrir', handler: () => abrirConversa(outroUid) }],
            });
          }
        },
        () => {}
      );
    });
    return () => paradas.forEach((parar) => parar());
  }, [usuario, chave, mostrarBalao, abrirConversa]);

  return null;
}
