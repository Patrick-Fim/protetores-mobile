// Loja de recompensas: troca XP por enfeites do perfil.
// Gastar não diminui o XP do ranking: o saldo da loja é xp - xpGasto.
import { doc, runTransaction } from 'firebase/firestore';
import { db } from './firebase';
import { auth } from './firebaseAuth';
import { perfilProprio } from './perfis';

export const CATEGORIAS_LOJA = [
  { id: 'moldura', rotulo: 'Molduras', campo: 'molduraEquipada', descricao: 'Um contorno colorido em volta da sua foto.' },
  { id: 'corNome', rotulo: 'Cor do nome', campo: 'corNomeEquipada', descricao: 'Seu nome colorido no perfil e no feed.' },
  { id: 'banner', rotulo: 'Banners', campo: 'bannerEquipado', descricao: 'Fundo do topo do perfil (quando não há foto de banner).' },
];

// As classes ficam escritas por inteiro para o Tailwind encontrar.
export const ITENS_LOJA = [
  // Molduras
  { id: 'moldura-folhas', categoria: 'moldura', nome: 'Folhagem', preco: 50, classe: 'bg-linear-to-tr from-green-400 via-lime-300 to-emerald-600' },
  { id: 'moldura-oceano', categoria: 'moldura', nome: 'Oceano', preco: 80, classe: 'bg-linear-to-tr from-sky-400 via-cyan-300 to-blue-700' },
  { id: 'moldura-fogo', categoria: 'moldura', nome: 'Labareda', preco: 120, classe: 'bg-linear-to-tr from-yellow-300 via-orange-500 to-red-600' },
  { id: 'moldura-aurora', categoria: 'moldura', nome: 'Aurora', preco: 200, classe: 'bg-linear-to-tr from-fuchsia-400 via-violet-400 to-cyan-300' },
  { id: 'moldura-arcoiris', categoria: 'moldura', nome: 'Arco-íris', preco: 350, classe: 'bg-[conic-gradient(#ef4444,#f59e0b,#eab308,#22c55e,#0ea5e9,#8b5cf6,#ef4444)]' },
  { id: 'moldura-ouro', categoria: 'moldura', nome: 'Ouro do Planeta', preco: 600, nivel: 4, classe: 'bg-linear-to-tr from-yellow-200 via-amber-400 to-yellow-700 shadow-[0_0_12px_rgba(245,158,11,0.6)]' },
  // Cores do nome
  { id: 'nome-verde', categoria: 'corNome', nome: 'Verde mata', preco: 40, classe: 'text-green-600 dark:text-green-400' },
  { id: 'nome-azul', categoria: 'corNome', nome: 'Azul rio', preco: 40, classe: 'text-sky-600 dark:text-sky-400' },
  { id: 'nome-roxo', categoria: 'corNome', nome: 'Roxo ipê', preco: 70, classe: 'text-purple-600 dark:text-purple-400' },
  { id: 'nome-dourado', categoria: 'corNome', nome: 'Dourado sol', preco: 150, classe: 'text-amber-600 dark:text-amber-400' },
  { id: 'nome-gradiente', categoria: 'corNome', nome: 'Pôr do sol', preco: 300, nivel: 3, classe: 'bg-linear-to-r from-pink-500 via-amber-500 to-sky-500 bg-clip-text text-transparent' },
  // Banners
  { id: 'banner-floresta', categoria: 'banner', nome: 'Floresta', preco: 60, classe: 'bg-linear-to-br from-emerald-400 via-green-600 to-teal-900' },
  { id: 'banner-mar', categoria: 'banner', nome: 'Mar aberto', preco: 60, classe: 'bg-linear-to-br from-cyan-300 via-sky-500 to-indigo-800' },
  { id: 'banner-entardecer', categoria: 'banner', nome: 'Entardecer', preco: 100, classe: 'bg-linear-to-br from-amber-300 via-orange-500 to-rose-700' },
  { id: 'banner-aurora', categoria: 'banner', nome: 'Aurora boreal', preco: 250, classe: 'bg-linear-to-br from-teal-300 via-violet-500 to-slate-900' },
];

const porId = new Map(ITENS_LOJA.map((i) => [i.id, i]));
export const itemLoja = (id) => (id ? porId.get(id) || null : null);
export const classeItem = (id) => itemLoja(id)?.classe || '';

export const saldoLoja = (perfil) => Math.max(0, (perfil?.xp || 0) - (perfil?.xpGasto || 0));

// Compra um item (desconta do saldo) e já equipa. Devolve o perfil atualizado.
export async function comprarItem(item, nivelAtual) {
  const usuario = auth.currentUser;
  if (!usuario) throw new Error('Faça login para usar a loja.');
  const ref = doc(db, 'usuarios', usuario.uid);
  const categoria = CATEGORIAS_LOJA.find((c) => c.id === item.categoria);

  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const dados = snap.data() || {};
    const itens = dados.itens || [];
    if (itens.includes(item.id)) throw new Error('Você já tem este item.');
    if (item.nivel && nivelAtual < item.nivel) throw new Error(`Disponível a partir do nível ${item.nivel}.`);
    if (saldoLoja(dados) < item.preco) throw new Error('Saldo insuficiente. Participe de missões para ganhar mais XP!');

    const mudancas = {
      itens: [...itens, item.id],
      xpGasto: (dados.xpGasto || 0) + item.preco,
      [categoria.campo]: item.id,
    };
    tx.update(ref, mudancas);
    return perfilProprio(usuario.uid, { ...dados, ...mudancas });
  });
}

// Equipa (ou tira, com id null) um item que a pessoa já tem.
export async function equiparItem(categoriaId, itemId) {
  const usuario = auth.currentUser;
  if (!usuario) throw new Error('Faça login para usar a loja.');
  const categoria = CATEGORIAS_LOJA.find((c) => c.id === categoriaId);
  const ref = doc(db, 'usuarios', usuario.uid);
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const dados = snap.data() || {};
    if (itemId && !(dados.itens || []).includes(itemId)) throw new Error('Compre o item antes de usar.');
    tx.update(ref, { [categoria.campo]: itemId || null });
    return perfilProprio(usuario.uid, { ...dados, [categoria.campo]: itemId || null });
  });
}
