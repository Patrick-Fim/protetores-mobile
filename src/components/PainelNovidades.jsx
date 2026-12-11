import { useEffect, useId, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { FaChevronDown, FaMobileScreenButton, FaWandMagicSparkles } from 'react-icons/fa6';
import { carregarNovidades, compararVersoes, DIAS_NO_PAINEL, marcarVista, VERSAO_APP, versaoVista } from '../lib/novidades';

const formatoDia = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short' });
// Quantas atualizações aparecem antes do botão "ver todas" (para não empurrar o resto do Início).
const VISIVEIS = 3;

function quando(data, agora = new Date()) {
  const ontem = new Date(agora);
  ontem.setDate(agora.getDate() - 1);
  if (data.toDateString() === agora.toDateString()) return 'hoje';
  if (data.toDateString() === ontem.toDateString()) return 'ontem';
  return formatoDia.format(data);
}

// Uma atualização (versão): cabeçalho que abre e fecha a lista do que mudou.
function Versao({ novidade, aberta, nova, onAlternar }) {
  const id = useId();
  const dia = quando(novidade.data);
  return (
    <li className="border-b border-border last:border-b-0">
      <button
        type="button"
        onClick={onAlternar}
        aria-expanded={aberta}
        aria-controls={id}
        className="flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left active:bg-foreground/5"
      >
        <span className="shrink-0 rounded-lg bg-primary/10 px-2 py-1 font-mono text-xs font-black text-primary-text">v{novidade.versao}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold leading-snug text-foreground">{novidade.titulo}</span>
          <span className="block text-xs text-foreground-muted">
            Adicionado {dia === 'hoje' || dia === 'ontem' ? dia : `em ${dia}`}
          </span>
        </span>
        {nova && <span className="shrink-0 rounded-full bg-accent px-2 py-0.5 text-[11px] font-black uppercase text-white dark:text-slate-950">Novo</span>}
        <FaChevronDown
          aria-hidden="true"
          className="shrink-0 text-xs text-foreground-muted"
          style={{ transform: aberta ? 'rotate(180deg)' : 'none', transition: 'transform 0.38s var(--curva-suave)' }}
        />
      </button>
      {/* Abre e fecha deslizando (a altura anima de 0 até o conteúdo). */}
      <div
        id={id}
        className="grid"
        style={{ gridTemplateRows: aberta ? '1fr' : '0fr', transition: 'grid-template-rows 0.42s var(--curva-suave)' }}
      >
        <div className="overflow-hidden" inert={!aberta}>
          <ul className="space-y-2 px-4 pb-4 pt-0.5">
            {novidade.itens.map((item, i) => (
              <li key={i} className="flex gap-2.5 text-sm leading-snug text-foreground">
                <span aria-hidden="true" className="w-5 shrink-0 text-center">{item.emoji || '•'}</span>
                <span>{item.texto}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </li>
  );
}

// Painel "Novidades" do Início: o que mudou em cada versão nos últimos 14 dias
// (salvo no banco, coleção "novidades") e a versão do app que a pessoa está usando.
export default function PainelNovidades({ recarregar = 0 }) {
  const [novidades, setNovidades] = useState(null);
  const [aberta, setAberta] = useState(null);
  const [vistaAntes] = useState(versaoVista);
  const [todas, setTodas] = useState(false);

  useEffect(() => {
    let ativo = true;
    carregarNovidades()
      .then((lista) => {
        if (!ativo) return;
        setNovidades(lista);
        setAberta((atual) => atual ?? lista[0]?.versao ?? null);
      })
      .catch(() => ativo && setNovidades([]));
    return () => {
      ativo = false;
    };
  }, [recarregar]);

  // Depois de mostrar, guarda a versão mais nova como vista (o selo "Novo" some na próxima vez).
  useEffect(() => {
    if (!novidades?.length) return undefined;
    const timer = setTimeout(() => marcarVista(novidades[0].versao), 1500);
    return () => clearTimeout(timer);
  }, [novidades]);

  // Na primeira vez neste aparelho, só a atualização mais recente ganha o selo.
  const ehNova = (n, i) => (vistaAntes ? compararVersoes(n.versao, vistaAntes) > 0 : i === 0);
  const maisNova = novidades?.[0]?.versao;
  const appDesatualizado = Capacitor.isNativePlatform() && maisNova && compararVersoes(maisNova, VERSAO_APP) > 0;

  return (
    <section aria-labelledby="titulo-novidades">
      <div className="mb-3 flex items-center justify-between px-4">
        <h2 id="titulo-novidades" className="flex items-center gap-2 text-lg font-black tracking-tight text-foreground">
          <FaWandMagicSparkles aria-hidden="true" className="text-violet-500" /> Novidades
        </h2>
        <span className="text-xs font-bold text-foreground-muted">Versão {VERSAO_APP}</span>
      </div>

      <div className="mx-4 overflow-hidden rounded-2xl border border-border bg-card">
        {appDesatualizado && (
          <p className="flex items-center gap-2 border-b border-border bg-amber-500/10 px-4 py-2.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
            <FaMobileScreenButton aria-hidden="true" className="shrink-0" />
            Seu app está na versão {VERSAO_APP} e a {maisNova} já saiu. Instale o APK novo para receber tudo.
          </p>
        )}

        {novidades === null ? (
          <div className="space-y-2 p-4" aria-busy="true">
            <div className="h-4 w-2/3 animate-pulse rounded bg-foreground/10" />
            <div className="h-3 w-1/3 animate-pulse rounded bg-foreground/10" />
          </div>
        ) : novidades.length === 0 ? (
          <p className="p-4 text-center text-sm text-foreground-muted">Nenhuma novidade nos últimos {DIAS_NO_PAINEL} dias.</p>
        ) : (
          <ul>
            {(todas ? novidades : novidades.slice(0, VISIVEIS)).map((n, i) => (
              <Versao
                key={n.versao}
                novidade={n}
                aberta={aberta === n.versao}
                nova={ehNova(n, i)}
                onAlternar={() => setAberta((atual) => (atual === n.versao ? null : n.versao))}
              />
            ))}
          </ul>
        )}
        {novidades?.length > VISIVEIS && (
          <button
            type="button"
            onClick={() => setTodas((t) => !t)}
            aria-expanded={todas}
            className="flex w-full cursor-pointer items-center justify-center gap-1.5 border-t border-border px-4 py-2.5 text-sm font-bold text-primary-text active:bg-foreground/5"
          >
            {todas ? 'Mostrar menos' : `Ver todas as atualizações (${novidades.length})`}
            <FaChevronDown aria-hidden="true" className="text-xs" style={{ transform: todas ? 'rotate(180deg)' : 'none', transition: 'transform 0.38s var(--curva-suave)' }} />
          </button>
        )}

        <p className="border-t border-border bg-foreground/[0.03] px-4 py-2 text-[11px] text-foreground-muted">
          Cada novidade fica aqui por {DIAS_NO_PAINEL} dias.
        </p>
      </div>
    </section>
  );
}
