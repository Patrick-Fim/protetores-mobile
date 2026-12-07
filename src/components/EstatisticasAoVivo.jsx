import { useEffect, useRef, useState } from 'react';
import { FaBullhorn, FaCircleCheck, FaLocationDot, FaUsers } from 'react-icons/fa6';
import AsciiGlobe from './AsciiGlobe';
import { RINGS } from '../lib/rings';
import { estatisticas } from '../lib/servicos';

// Uma única busca compartilhada pelos componentes da página (renovada a cada 15 s).
let buscaEmAndamento = null;
function buscarEstatisticas() {
  if (!buscaEmAndamento) {
    buscaEmAndamento = estatisticas()
      .finally(() => setTimeout(() => { buscaEmAndamento = null; }, 15000));
  }
  return buscaEmAndamento;
}

function useEstatisticas() {
  const [dados, setDados] = useState(null);
  useEffect(() => {
    let ativo = true;
    buscarEstatisticas()
      .then((resultado) => ativo && setDados(resultado))
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, []);
  return dados;
}

const formatar = (numero) => new Intl.NumberFormat('pt-BR').format(numero);

// Selo do topo: número real de usuários cadastrados.
export function SeloProtetores() {
  const dados = useEstatisticas();
  const total = dados?.protetores;

  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-accent/30 bg-accent/10 px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-accent-text">
      <span className="relative flex h-2 w-2" aria-hidden="true">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-60" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-accent" />
      </span>
      {total === undefined
        ? 'Protetores Ativos'
        : `${formatar(total)} ${total === 1 ? 'Protetor Ativo' : 'Protetores Ativos'}`}
    </span>
  );
}

// Número que sobe de 0 até o valor quando o painel aparece na tela.
function useContagem(alvo, comecar) {
  const [valor, setValor] = useState(0);
  useEffect(() => {
    if (alvo === undefined || !comecar) return undefined;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setValor(alvo);
      return undefined;
    }
    const duracao = 1400;
    let inicio = 0;
    let id = 0;
    const passo = (tempo) => {
      if (!inicio) inicio = tempo;
      const t = Math.min(1, (tempo - inicio) / duracao);
      setValor(Math.round(alvo * (1 - Math.pow(1 - t, 3))));
      if (t < 1) id = requestAnimationFrame(passo);
    };
    id = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(id);
  }, [alvo, comecar]);
  return valor;
}

function Indicador({ Icon, label, valor, cor, comecar, atraso }) {
  const numero = useContagem(valor, comecar);
  return (
    <div
      className="impacto-entrar relative grid grid-cols-[auto_1fr] items-center gap-x-3 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.06] p-3 backdrop-blur-sm"
      style={{ animationDelay: `${atraso}ms` }}
    >
      <div aria-hidden="true" className="absolute -right-6 -top-6 h-16 w-16 rounded-full blur-2xl" style={{ background: cor, opacity: 0.35 }} />
      <span
        aria-hidden="true"
        className="row-span-2 flex h-10 w-10 items-center justify-center rounded-xl text-base text-white shadow-lg"
        style={{ background: cor }}
      >
        <Icon />
      </span>
      <dd className="col-start-2 row-start-1 font-display text-2xl font-black leading-none tabular-nums text-white">
        {valor === undefined ? (
          <span className="inline-block h-6 w-10 animate-pulse rounded-lg bg-white/15 align-middle" />
        ) : (
          formatar(numero)
        )}
      </dd>
      <dt className="col-start-2 row-start-2 mt-1 truncate text-[10px] font-bold uppercase tracking-wider text-white/60">{label}</dt>
    </div>
  );
}

// Cores fixas dos Anéis, vivas nos dois temas (o painel é sempre escuro).
const CORES_ANEIS = { terra: '#16A34A', fogo: '#EF4444', vento: '#0EA5E9', agua: '#3B82F6', coracao: '#F43F5E' };
const CORES_GLOBO = { terra: '#4ADE80', mar: '#38BDF8' };

// Os cinco Anéis girando em volta do globo, sempre de pé.
function OrbitaAneis() {
  return (
    <div aria-hidden="true" className="absolute inset-0 animate-orbit-impacto">
      {RINGS.map((ring, i) => {
        const angulo = (i / RINGS.length) * 2 * Math.PI - Math.PI / 2;
        const Icon = ring.Icon;
        return (
          <span
            key={ring.id}
            className="absolute -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${50 + 46 * Math.cos(angulo)}%`, top: `${50 + 46 * Math.sin(angulo)}%` }}
          >
            <span
              className="animate-orbit-impacto-contra flex h-9 w-9 items-center justify-center rounded-xl text-sm text-white shadow-lg ring-2 ring-white/20"
              style={{ background: CORES_ANEIS[ring.id] }}
            >
              <Icon />
            </span>
          </span>
        );
      })}
    </div>
  );
}

// Painel de impacto da tela inicial: globo de caracteres girando, Anéis em órbita
// e os números reais do Firestore subindo em contagem.
export function PainelImpacto() {
  const dados = useEstatisticas();
  const painel = useRef(null);
  const [visivel, setVisivel] = useState(false);

  useEffect(() => {
    const el = painel.current;
    if (!el) return undefined;
    const obs = new IntersectionObserver(([e]) => e.isIntersecting && setVisivel(true), { threshold: 0.3 });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const comecar = visivel && !!dados;
  const taxa = dados?.missoes ? Math.round((dados.concluidas / dados.missoes) * 100) : 0;
  const itens = [
    { Icon: FaUsers, label: 'Protetores', valor: dados?.protetores, cor: '#0096C7' },
    { Icon: FaBullhorn, label: 'Missões', valor: dados?.missoes, cor: '#F97316' },
    { Icon: FaCircleCheck, label: 'Concluídas', valor: dados?.concluidas, cor: '#00AB39' },
    { Icon: FaLocationDot, label: 'Cidades', valor: dados?.cidades, cor: '#E11D48' },
  ];

  return (
    <section
      ref={painel}
      aria-label="Números de impacto"
      className="relative isolate mx-4 overflow-hidden rounded-3xl bg-linear-to-br from-[#03045E] via-[#023E8A] to-[#14532D] p-4 text-white shadow-xl"
    >
      {/* Brilhos de fundo */}
      <div aria-hidden="true" className="absolute -left-16 -top-16 -z-10 h-48 w-48 rounded-full bg-[#00B4D8]/30 blur-3xl" />
      <div aria-hidden="true" className="absolute -bottom-20 -right-10 -z-10 h-56 w-56 rounded-full bg-[#00AB39]/25 blur-3xl" />
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 opacity-[0.07]"
        style={{ backgroundImage: 'radial-gradient(white 1px, transparent 1px)', backgroundSize: '14px 14px' }}
      />

      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-[#90E0EF]">
            <span className="relative flex h-2 w-2" aria-hidden="true">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#00AB39] opacity-70" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-[#00AB39]" />
            </span>
            Impacto ao vivo
          </p>
          <h2 className="mt-1 font-display text-xl font-black leading-tight">Nosso planeta em números</h2>
        </div>
      </div>

      {/* Globo com os Anéis em órbita */}
      <div className="relative mx-auto my-3 aspect-square w-full max-w-[260px]">
        <div aria-hidden="true" className="absolute inset-[9%] rounded-full border border-dashed border-white/20 animate-orbit" />
        <div aria-hidden="true" className="absolute inset-[24%] rounded-full bg-[#00B4D8]/30 blur-2xl" />
        <div className="absolute inset-[15%]">
          <AsciiGlobe cores={CORES_GLOBO} />
        </div>
        <OrbitaAneis />
      </div>

      <dl className="grid grid-cols-2 gap-2.5" aria-busy={!dados}>
        {itens.map((item, i) => (
          <Indicador key={item.label} {...item} comecar={comecar} atraso={i * 90} />
        ))}
      </dl>

      {/* Quanto das missões já foi concluído */}
      <div className="mt-3 rounded-2xl border border-white/10 bg-white/[0.06] p-3">
        <div className="flex items-center justify-between text-xs font-bold">
          <span className="text-white/70">Taxa de conclusão das missões</span>
          <span className="tabular-nums text-[#7CE38B]">{dados ? `${taxa}%` : '—'}</span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-linear-to-r from-[#00B4D8] to-[#00AB39] transition-[width] duration-[1400ms] ease-out"
            style={{ width: comecar ? `${taxa}%` : '0%' }}
          />
        </div>
      </div>
    </section>
  );
}
