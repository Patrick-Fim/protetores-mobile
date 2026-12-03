import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { IonContent, IonPage } from '@ionic/react';
import { FaArrowRight, FaBell, FaCamera, FaFire, FaHeart, FaLeaf, FaShareNodes, FaTrophy } from 'react-icons/fa6';
import AppHeader from '../components/AppHeader';
import { RINGS } from '../lib/rings';
import { LIGAS } from '../lib/ligas';
import { NIVEIS } from '../lib/gamificacao';
import { ITENS_LOJA } from '../lib/loja';
import { FUNDOS_STORY } from '../lib/stories';

// Guia de estilo: os tokens de design do app (cores, anéis, tipografia, formas e animações).
// Os valores HEX são lidos do tema na hora, então mudam junto com o modo claro/escuro.

const CORES = [
  { token: '--primary', classe: 'bg-primary', uso: 'Botões e elementos de destaque' },
  { token: '--primary-dark', classe: 'bg-primary-dark', uso: 'Botão principal e hover' },
  { token: '--primary-text', classe: 'bg-primary-text', uso: 'Links e textos azuis' },
  { token: '--accent', classe: 'bg-accent', uso: 'Selos e sucesso' },
  { token: '--accent-text', classe: 'bg-accent-text', uso: 'Botão ecológico e textos verdes' },
  { token: '--danger-text', classe: 'bg-danger-text', uso: 'Erros e ações perigosas' },
  { token: '--foreground', classe: 'bg-foreground', uso: 'Títulos e texto principal' },
  { token: '--foreground-muted', classe: 'bg-foreground-muted', uso: 'Texto secundário' },
  { token: '--background', classe: 'bg-background', uso: 'Fundo das telas' },
  { token: '--card', classe: 'bg-card', uso: 'Cartões, cabeçalho e abas' },
  { token: '--bolha-propria', classe: 'bg-bolha-propria', uso: 'Suas mensagens no chat' },
  { token: '--bolha-outra', classe: 'bg-bolha-outra', uso: 'Mensagens dos outros' },
];

const ANIMACOES = [
  { nome: 'fadeIn', classe: 'animate-fadeIn', uso: 'Entrada de avisos e janelas' },
  { nome: 'scaleUp', classe: 'animate-scaleUp', uso: 'Curtir, balões, menus' },
  { nome: 'float', classe: 'animate-float', uso: 'Elementos flutuando' },
  { nome: 'pulsar', classe: 'animate-pulsar', uso: 'Chamar atenção' },
  { nome: 'sino', classe: 'animate-sino', uso: 'Sino com notificação nova' },
  { nome: 'chama', classe: 'animate-chama', uso: 'Foguinho da sequência' },
];

// Lê o valor atual de uma variável CSS do tema (muda com o modo escuro).
function useTokens(tokens) {
  const [valores, setValores] = useState({});
  useEffect(() => {
    const ler = () => {
      const estilo = getComputedStyle(document.documentElement);
      setValores(Object.fromEntries(tokens.map((t) => [t, estilo.getPropertyValue(t).trim()])));
    };
    ler();
    const observador = new MutationObserver(ler);
    observador.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    observador.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    return () => observador.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return valores;
}

function Secao({ numero, titulo, descricao, children }) {
  return (
    <section className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-sm md:p-6">
      <div>
        <h2 className="font-display text-xl font-black text-foreground">
          <span className="text-primary-text">{numero}.</span> {titulo}
        </h2>
        {descricao && <p className="mt-1 text-sm text-foreground-muted">{descricao}</p>}
      </div>
      {children}
    </section>
  );
}

export default function Estilo() {
  const valores = useTokens([...CORES.map((c) => c.token), '--ring-earth', '--ring-fire', '--ring-wind', '--ring-water', '--ring-heart']);
  const escuro = document.documentElement.classList.contains('dark') || document.body.classList.contains('dark');
  const tokenDoAnel = { terra: '--ring-earth', fogo: '--ring-fire', vento: '--ring-wind', agua: '--ring-water', coracao: '--ring-heart' };

  return (
    <IonPage>
      <AppHeader titulo="Guia de estilo" voltar="/" />
      <IonContent fullscreen>
        <main id="conteudo" className="mx-auto max-w-5xl space-y-5 px-4 py-5 pb-24">
          <header className="rounded-3xl bg-linear-to-br from-primary-dark to-accent-text p-6 text-white dark:text-slate-950">
            <p className="text-xs font-bold uppercase tracking-widest opacity-80">Protetores da Terra</p>
            <h1 className="mt-1 font-display text-3xl font-black">O poder é de vocês!</h1>
            <p className="mt-2 max-w-2xl text-sm opacity-90">
              Cores, anéis, tipografia, formas e animações usadas no app. Troque o tema (botão de sol/lua no topo) para ver os valores do modo{' '}
              {escuro ? 'claro' : 'escuro'}.
            </p>
            <Link to="/componentes" className="mt-4 inline-flex items-center gap-2 rounded-full bg-white/20 px-4 py-2 text-sm font-bold">
              Ver os componentes <FaArrowRight aria-hidden="true" />
            </Link>
          </header>

          <Secao numero={1} titulo="Cores do tema" descricao={`Valores do modo ${escuro ? 'escuro' : 'claro'} (src/styles/theme.css).`}>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {CORES.map((c) => (
                <li key={c.token} className="overflow-hidden rounded-xl border border-border">
                  <span className={`block h-16 ${c.classe}`} aria-hidden="true" />
                  <span className="block p-2.5">
                    <span className="block font-mono text-xs font-bold text-foreground">{c.token}</span>
                    <span className="block font-mono text-xs text-foreground-muted">{valores[c.token] || '...'}</span>
                    <span className="mt-1 block text-xs text-foreground-muted">{c.uso}</span>
                  </span>
                </li>
              ))}
            </ul>
          </Secao>

          <Secao numero={2} titulo="Anéis Elementais" descricao="Cada anel tem cor, ícone e classes prontas (src/lib/rings.js).">
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {RINGS.map((ring) => {
                const Icon = ring.Icon;
                return (
                  <li key={ring.id} className={`rounded-xl border-2 p-3 ${ring.border} ${ring.soft}`}>
                    <span className={`flex h-11 w-11 items-center justify-center rounded-xl text-xl text-white dark:text-slate-950 ${ring.bg}`}>
                      <Icon aria-hidden="true" />
                    </span>
                    <p className={`mt-2 font-display font-black ${ring.text}`}>{ring.label}</p>
                    <p className="font-mono text-xs text-foreground-muted">{valores[tokenDoAnel[ring.id]]}</p>
                    <p className="mt-1 text-xs text-foreground-muted">{ring.desc}</p>
                  </li>
                );
              })}
            </ul>
          </Secao>

          <Secao numero={3} titulo="Tipografia" descricao="Montserrat nos títulos (font-display) e Inter no texto (padrão).">
            <div className="space-y-3">
              <p className="font-display text-4xl font-black text-foreground">Título grande · Montserrat 900</p>
              <p className="font-display text-2xl font-bold text-foreground">Título de seção · Montserrat 700</p>
              <p className="text-base text-foreground">Texto normal · Inter 400 — usado em posts, descrições e mensagens.</p>
              <p className="text-sm text-foreground-muted">Texto secundário · Inter 14px — datas, legendas, dicas.</p>
              <p className="text-xs font-bold uppercase tracking-wider text-foreground-muted">Rótulo · Inter 12px maiúsculo</p>
              <p className="text-sm">
                <a href="#conteudo" className="font-bold text-primary-text hover:underline">Link de texto</a> ·{' '}
                <span className="font-semibold text-primary-text">#hashtag</span> ·{' '}
                <span className="font-semibold text-primary-text">@menção</span>
              </p>
            </div>
          </Secao>

          <Secao numero={4} titulo="Formas, bordas e sombras">
            <div className="flex flex-wrap items-end gap-4">
              {[
                ['rounded-lg', 'Botão pequeno'],
                ['rounded-xl', 'Botão e campo'],
                ['rounded-2xl', 'Cartão'],
                ['rounded-3xl', 'Cabeçalho de página'],
                ['rounded-full', 'Selo e avatar'],
              ].map(([classe, uso]) => (
                <div key={classe} className="text-center">
                  <span className={`block h-16 w-24 border-2 border-primary bg-primary/10 ${classe}`} aria-hidden="true" />
                  <span className="mt-1 block font-mono text-xs text-foreground">{classe}</span>
                  <span className="block text-xs text-foreground-muted">{uso}</span>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-4 pt-2">
              {['shadow-sm', 'shadow-xl', 'shadow-2xl'].map((s) => (
                <span key={s} className={`flex h-16 w-28 items-center justify-center rounded-2xl border border-border bg-card font-mono text-xs text-foreground ${s}`}>
                  {s}
                </span>
              ))}
            </div>
          </Secao>

          <Secao numero={5} titulo="Ícones" descricao="Font Awesome 6 (react-icons/fa6). Sempre com aria-hidden e um texto ou aria-label junto.">
            <div className="flex flex-wrap gap-3 text-2xl text-primary-text">
              {[FaLeaf, FaFire, FaHeart, FaBell, FaCamera, FaShareNodes, FaTrophy].map((Icon, i) => (
                <span key={i} className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10">
                  <Icon aria-hidden="true" />
                </span>
              ))}
            </div>
          </Secao>

          <Secao numero={6} titulo="Níveis e ligas" descricao="Nível pelo XP total; liga pelo XP do mês.">
            <ol className="flex flex-wrap gap-2">
              {NIVEIS.map((n, i) => (
                <li key={n.nome} className="rounded-full bg-primary/10 px-3 py-1.5 text-sm font-bold text-primary-text">
                  {i + 1}. {n.nome} <span className="font-normal opacity-75">· {n.min}+ XP</span>
                </li>
              ))}
            </ol>
            <ul className="flex flex-wrap gap-2">
              {LIGAS.map((l) => (
                <li key={l.id} className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold ${l.cor}`}>
                  <l.Icon aria-hidden="true" /> {l.nome} <span className="font-normal opacity-75">· {l.min}+ XP/mês</span>
                </li>
              ))}
            </ul>
          </Secao>

          <Secao numero={7} titulo="Itens da loja e fundos de story" descricao="Molduras, cores de nome e banners (src/lib/loja.js).">
            <div className="flex flex-wrap gap-4">
              {ITENS_LOJA.filter((i) => i.categoria === 'moldura').map((i) => (
                <div key={i.id} className="text-center">
                  <span className={`block h-14 w-14 rounded-full p-1 ${i.classe}`}>
                    <span className="block h-full w-full rounded-full bg-card" />
                  </span>
                  <span className="mt-1 block text-xs text-foreground-muted">{i.nome}</span>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-3">
              {ITENS_LOJA.filter((i) => i.categoria === 'corNome').map((i) => (
                <span key={i.id} className={`text-lg font-black ${i.classe}`}>{i.nome}</span>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {ITENS_LOJA.filter((i) => i.categoria === 'banner').map((i) => (
                <span key={i.id} className={`flex h-16 items-end rounded-xl p-2 text-xs font-bold text-white ${i.classe}`}>{i.nome}</span>
              ))}
            </div>
            <div className="flex gap-2">
              {FUNDOS_STORY.map((f) => (
                <span key={f} className={`h-20 w-12 rounded-lg bg-linear-to-br ${f}`} aria-hidden="true" />
              ))}
            </div>
          </Secao>

          <Secao numero={8} titulo="Animações" descricao="Classes animate-* de src/styles/globals.css.">
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {ANIMACOES.map((a) => (
                <li key={a.nome} className="flex items-center gap-3 rounded-xl border border-border p-3">
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-white dark:text-slate-950 ${a.classe}`} style={{ animationIterationCount: 'infinite' }}>
                    <FaLeaf aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-mono text-xs font-bold text-foreground">{a.classe}</span>
                    <span className="block text-xs text-foreground-muted">{a.uso}</span>
                  </span>
                </li>
              ))}
            </ul>
          </Secao>
        </main>
      </IonContent>
    </IonPage>
  );
}
