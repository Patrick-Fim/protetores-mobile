import { FaFire, FaSeedling, FaLeaf, FaTree, FaDroplet, FaWind, FaHeart } from 'react-icons/fa6';

// Sequência de dias seguidos (o "foguinho"): cada anel tem o seu símbolo e o seu jeito de se mexer.
// Fogo = chama tremulando, Terra = planta que cresce, Água = gota pingando,
// Vento = brisa soprando, Coração = coração batendo.
const ESTILOS = {
  fogo: {
    nome: 'chama',
    titulo: 'Sua chama',
    Icon: FaFire,
    animacao: 'animate-chama',
    cor: 'bg-orange-500/15 text-orange-700 dark:text-orange-300',
    caixa: 'border-orange-500/30 bg-orange-500/10',
    tituloCor: 'text-orange-800 dark:text-orange-300',
    apagado: 'Chama apagada',
    manter: 'Volte amanhã para manter a chama acesa!',
    comecar: 'Acesse todos os dias para acender sua chama.',
  },
  terra: {
    nome: 'plantinha',
    titulo: 'Sua plantinha',
    // A planta cresce: broto, depois folha, depois árvore.
    Icon: FaSeedling,
    iconePorDias: (dias) => (dias >= 7 ? FaTree : dias >= 3 ? FaLeaf : FaSeedling),
    animacao: 'animate-balancar',
    cor: 'bg-green-600/15 text-green-700 dark:text-green-300',
    caixa: 'border-green-600/30 bg-green-600/10',
    tituloCor: 'text-green-800 dark:text-green-300',
    apagado: 'Plantinha murcha',
    manter: 'Volte amanhã para regar sua plantinha! Com 3 dias ela vira folha, com 7 vira árvore.',
    comecar: 'Acesse todos os dias para plantar e fazer sua plantinha crescer.',
  },
  agua: {
    nome: 'gota',
    titulo: 'Sua gota',
    Icon: FaDroplet,
    animacao: 'animate-pingar',
    cor: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
    caixa: 'border-sky-500/30 bg-sky-500/10',
    tituloCor: 'text-sky-800 dark:text-sky-300',
    apagado: 'Gota seca',
    manter: 'Volte amanhã para manter a água correndo!',
    comecar: 'Acesse todos os dias para fazer sua gota pingar.',
  },
  vento: {
    nome: 'brisa',
    titulo: 'Sua brisa',
    Icon: FaWind,
    animacao: 'animate-soprar',
    cor: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300',
    caixa: 'border-cyan-500/30 bg-cyan-500/10',
    tituloCor: 'text-cyan-800 dark:text-cyan-300',
    apagado: 'Vento parado',
    manter: 'Volte amanhã para manter a brisa soprando!',
    comecar: 'Acesse todos os dias para fazer o vento soprar.',
  },
  coracao: {
    nome: 'coração',
    titulo: 'Seu coração',
    Icon: FaHeart,
    animacao: 'animate-pulsar',
    cor: 'bg-pink-500/15 text-pink-700 dark:text-pink-300',
    caixa: 'border-pink-500/30 bg-pink-500/10',
    tituloCor: 'text-pink-800 dark:text-pink-300',
    apagado: 'Coração em pausa',
    manter: 'Volte amanhã para manter o coração batendo!',
    comecar: 'Acesse todos os dias para fazer seu coração bater.',
  },
};

// Estilo da sequência para o anel (Terra é o padrão), com o ícone certo para os dias.
export function estiloSequencia(anel, dias = 0) {
  const estilo = ESTILOS[anel] || ESTILOS.terra;
  return { ...estilo, Icon: estilo.iconePorDias ? estilo.iconePorDias(dias) : estilo.Icon };
}
