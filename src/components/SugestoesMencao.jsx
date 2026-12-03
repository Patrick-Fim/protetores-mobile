import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Avatar from './Avatar';
import { useAuth } from '../context/AuthContext';
import { useAmigos } from '../context/AmigosContext';
import { buscarProtetores } from '../lib/servicos';
import { extrairMencoes, handleDe, semAcento } from '../lib/mencoes';

// Menções num campo de texto: ao digitar "@" aparece a lista de protetores (amigos primeiro).
// Uso: const m = useMencoes(texto, setTexto);  <Campo onChange={m.aoMudar} onSelect={m.aoSelecionar} />  {m.painel}
// Na hora de enviar: m.mencoes() devolve [{ uid, handle }].
export function useMencoes(texto, setTexto) {
  const { usuario } = useAuth();
  const { amigos, bloqueados } = useAmigos();
  const [cursor, setCursor] = useState(0);
  const [resultados, setResultados] = useState([]);
  const conhecidos = useRef(new Map());

  // Palavra começando com @ logo antes do cursor (null = não está mencionando).
  const termo = useMemo(() => {
    const m = texto.slice(0, cursor).match(/(?:^|\s)@([\p{L}\p{N}_]{0,30})$/u);
    return m ? m[1] : null;
  }, [texto, cursor]);

  useEffect(() => {
    if (termo === null || termo.length < 2) {
      setResultados([]);
      return undefined;
    }
    const t = setTimeout(
      () => buscarProtetores(termo.replace(/_/g, ' ')).then(setResultados).catch(() => setResultados([])),
      300
    );
    return () => clearTimeout(t);
  }, [termo]);

  const sugestoes = useMemo(() => {
    if (termo === null) return [];
    const busca = semAcento(termo.replace(/_/g, ' '));
    const vistos = new Set([usuario?.uid, ...bloqueados]);
    const pessoas = [...amigos.filter((a) => a.perfil).map((a) => ({ ...a.perfil, uid: a.uid })), ...resultados];
    return pessoas
      .filter((p) => {
        if (vistos.has(p.uid) || !semAcento(p.nome).includes(busca)) return false;
        vistos.add(p.uid);
        return true;
      })
      .slice(0, 6);
  }, [termo, amigos, resultados, usuario, bloqueados]);

  const aoMudar = useCallback(
    (e) => {
      setTexto(e.target.value);
      setCursor(e.target.selectionStart ?? e.target.value.length);
    },
    [setTexto]
  );
  const aoSelecionar = useCallback((e) => setCursor(e.target.selectionStart ?? 0), []);

  const escolher = (pessoa) => {
    const handle = handleDe(pessoa.nome);
    conhecidos.current.set(handle.toLowerCase(), { uid: pessoa.uid, handle });
    const antes = texto.slice(0, cursor).replace(/@([\p{L}\p{N}_]{0,30})$/u, `@${handle} `);
    setTexto(antes + texto.slice(cursor));
    setCursor(antes.length);
  };

  // Para respostas: já conhece a pessoa respondida (o "@" vem preenchido).
  const registrar = useCallback((lista) => {
    (lista || []).forEach((m) => conhecidos.current.set(m.handle.toLowerCase(), m));
  }, []);

  const painel = sugestoes.length ? (
    <ul aria-label="Mencionar protetor" className="flex gap-2 overflow-x-auto py-2">
      {sugestoes.map((p) => (
        <li key={p.uid} className="shrink-0">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => escolher(p)}
            className="flex cursor-pointer items-center gap-2 rounded-full border border-border bg-card py-1 pl-1 pr-3 text-sm font-semibold text-foreground active:scale-95"
          >
            <Avatar nome={p.nome} anel={p.anel} fotoId={p.avatarId} tamanho="sm" />
            {p.nome}
          </button>
        </li>
      ))}
    </ul>
  ) : null;

  return {
    aoMudar,
    aoSelecionar,
    painel,
    registrar,
    mencoes: () => extrairMencoes(texto, conhecidos.current),
  };
}
