// Foto, nome, anel e moldura ATUAIS de quem escreveu algo.
// Posts, comentários, mensagens e stories guardam uma cópia do autor de quando foram criados;
// aqui trocamos essa cópia pelo perfil de agora, então mudar a foto muda em tudo.
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { carregarPerfisPublicos, perfilEmCache } from './servicos';
import { perfilPublico } from './perfis';

// const autor = useAutores(listaDeUids);  autor(uid, { nome, anel, avatarId, moldura, corNome })
export function useAutores(uids) {
  const { usuario, perfil } = useAuth();
  const chave = [...new Set((uids || []).filter(Boolean))].sort().join(',');
  const [, setVersao] = useState(0);

  useEffect(() => {
    if (!chave) return undefined;
    let vivo = true;
    carregarPerfisPublicos(chave.split(','))
      .then(() => vivo && setVersao((v) => v + 1))
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [chave]);

  return useCallback(
    (uid, copia = {}) => {
      // O próprio usuário: usa o perfil carregado no app (muda na hora ao editar).
      const atual = uid && uid === usuario?.uid && perfil ? perfilPublico(uid, perfil) : perfilEmCache(uid);
      if (!atual) return copia;
      return {
        ...copia,
        nome: atual.nome || copia.nome,
        anel: atual.anel || copia.anel,
        avatarId: atual.avatarId,
        moldura: atual.moldura,
        corNome: atual.corNome,
      };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [usuario, perfil, chave]
  );
}
