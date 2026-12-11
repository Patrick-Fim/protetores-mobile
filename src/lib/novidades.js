import { collection, getDocs, limit, orderBy, query, Timestamp, where } from 'firebase/firestore';
import { db } from './firebase';
import { version } from '../../package.json';

// Versão deste app (vem do package.json; o APK do Android usa a mesma).
export const VERSAO_APP = version;

// Cada novidade fica no painel do Início por 14 dias depois de publicada.
export const DIAS_NO_PAINEL = 14;
const DIA = 86_400_000;

// Compara versões "1.2.3": negativo se a < b, zero se iguais, positivo se a > b.
export function compararVersoes(a = '0.0.0', b = '0.0.0') {
  const pa = String(a).split('.').map(Number);
  const pb = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d;
  }
  return 0;
}

function novidadeDoBanco(doc, desde) {
  const d = doc.data();
  const data = d.data?.toDate?.();
  if (!data || data.getTime() < desde) return null;
  if (typeof d.versao !== 'string' || typeof d.titulo !== 'string' || !Array.isArray(d.itens)) return null;
  const itens = d.itens
    .filter((i) => i && typeof i.texto === 'string' && i.texto.trim())
    .map((i) => ({ emoji: typeof i.emoji === 'string' ? i.emoji : '', texto: i.texto }));
  return { versao: d.versao, titulo: d.titulo, data, itens };
}

// Novidades dos últimos 14 dias, da mais nova para a mais antiga.
export async function carregarNovidades(agora = Date.now()) {
  const desde = agora - DIAS_NO_PAINEL * DIA;
  const resultado = await getDocs(
    query(collection(db, 'novidades'), where('data', '>=', Timestamp.fromMillis(desde)), orderBy('data', 'desc'), limit(20))
  );
  return resultado.docs.map((doc) => novidadeDoBanco(doc, desde)).filter(Boolean);
}

// Última versão cujas novidades a pessoa já viu neste aparelho (para marcar as novas).
const CHAVE_VISTA = 'protetores:novidades-vista';
export function versaoVista() {
  try {
    return localStorage.getItem(CHAVE_VISTA) || '';
  } catch {
    return '';
  }
}
export function marcarVista(versao) {
  try {
    if (compararVersoes(versao, versaoVista() || '0.0.0') > 0) localStorage.setItem(CHAVE_VISTA, versao);
  } catch {
    // Sem armazenamento local: só não guarda.
  }
}
