// Ligas mensais (pelo XP ganho no mês) e selo de Protetor verificado.
import { FaShieldHalved, FaMedal, FaCrown, FaGem } from 'react-icons/fa6';
import { chaveMes, diasDesde, hoje } from './datas';

export const LIGAS = [
  { id: 'bronze', nome: 'Bronze', min: 0, Icon: FaShieldHalved, cor: 'bg-orange-700/15 text-orange-800 dark:text-orange-300', gradiente: 'from-orange-300 to-orange-700' },
  { id: 'prata', nome: 'Prata', min: 100, Icon: FaMedal, cor: 'bg-slate-400/20 text-slate-700 dark:text-slate-200', gradiente: 'from-slate-200 to-slate-500' },
  { id: 'ouro', nome: 'Ouro', min: 250, Icon: FaCrown, cor: 'bg-amber-400/20 text-amber-700 dark:text-amber-300', gradiente: 'from-amber-200 to-amber-500' },
  { id: 'diamante', nome: 'Diamante', min: 500, Icon: FaGem, cor: 'bg-cyan-400/20 text-cyan-700 dark:text-cyan-300', gradiente: 'from-cyan-200 to-indigo-500' },
];

// XP ganho no mês atual (perfil completo ou público).
export const xpDoMes = (perfil) => perfil?.xpMes ?? perfil?.xpPorPeriodo?.[chaveMes()] ?? 0;

export function ligaDe(xpMes = 0) {
  let indice = 0;
  while (indice + 1 < LIGAS.length && xpMes >= LIGAS[indice + 1].min) indice++;
  const atual = LIGAS[indice];
  const proxima = LIGAS[indice + 1] || null;
  return {
    ...atual,
    proxima,
    faltam: proxima ? proxima.min - xpMes : 0,
    progresso: proxima ? (xpMes - atual.min) / (proxima.min - atual.min) : 1,
  };
}

// Dias até a temporada (mês) acabar e as ligas recomeçarem.
export function diasParaVirarMes(dia = hoje()) {
  const [a, m, d] = dia.split('-').map(Number);
  const ultimo = new Date(a, m, 0).getDate();
  return ultimo - d + 1;
}

// Selo de verificado: protetor ativo e confiável.
export const CRITERIO_VERIFICADO = { concluidas: 3, xp: 250, dias: 14 };

export function ehVerificado(perfil) {
  if (!perfil) return false;
  const concluidas = Array.isArray(perfil.concluidas) ? perfil.concluidas.length : perfil.concluidas || 0;
  return (
    concluidas >= CRITERIO_VERIFICADO.concluidas &&
    (perfil.xp || 0) >= CRITERIO_VERIFICADO.xp &&
    diasDesde(perfil.criadoEm) >= CRITERIO_VERIFICADO.dias
  );
}
