// Regras de missão compartilhadas entre a API e as telas.
import { hoje } from './datas';
import { FORMATOS_IMAGEM, TAMANHO_MAX_ARQUIVO } from './imagens';

export const ANEIS_IDS = ['terra', 'fogo', 'vento', 'agua', 'coracao'];

// Membros de uma missão: quem a criou e quem entrou nela.
export function ehMembro(missao, uid) {
  if (!missao || !uid) return false;
  return missao.creatorUid === uid || (missao.participantIds || []).includes(uid);
}

// A missão está encerrada quando o líder a concluiu.
export const missaoConcluida = (missao) => missao?.status === 'Concluída';

// Aceita novos protetores: não foi encerrada pelo líder nem passou do prazo.
export const aceitaProtetores = (missao) => !missaoConcluida(missao) && !infoPrazo(missao?.prazo)?.encerrada;

// Total de protetores na missão: quem entrou nela + o criador (quando houver).
export function totalProtetores(missao) {
  if (!missao) return 0;
  const participantes = Math.max(missao.participants || 0, (missao.participantIds || []).length);
  return participantes + (missao.creatorUid ? 1 : 0);
}

// ---------- Quem pode entrar ----------
// aberta: qualquer protetor; anel: só quem é do anel da missão; aprovacao: pede e o líder aprova.
export const ACESSOS = [
  { id: 'aberta', label: 'Aberta', descricao: 'Qualquer protetor pode entrar.' },
  { id: 'anel', label: 'Só do anel', descricao: 'Só entra quem é do mesmo anel da missão.' },
  { id: 'aprovacao', label: 'Com aprovação', descricao: 'O protetor pede para entrar e o líder aprova.' },
];

export const acessoDe = (missao) => (missao?.acesso === 'anel' || missao?.acesso === 'aprovacao' ? missao.acesso : 'aberta');

// Situação de quem ainda não está na missão:
// livre (pode entrar) | outroAnel (missão só do anel) | pedir | aguardando (já pediu) | aprovado
export function situacaoEntrada(missao, uid, anelUsuario) {
  const acesso = acessoDe(missao);
  if (acesso === 'anel') return anelUsuario === missao.ring ? 'livre' : 'outroAnel';
  if (acesso === 'aprovacao') {
    if ((missao.aprovados || []).includes(uid)) return 'aprovado';
    return (missao.pedidos || []).includes(uid) ? 'aguardando' : 'pedir';
  }
  return 'livre';
}

// Limites do chat da missão.
export const CHAT = {
  limiteTexto: 1000,
  limiteImagem: FORMATOS_IMAGEM.chat.limite,
  limiteArquivo: TAMANHO_MAX_ARQUIVO,
};

// ---------- Prazo (data limite, no formato AAAA-MM-DD) ----------

const FORMATO_PRAZO = /^\d{4}-\d{2}-\d{2}$/;
const formatoData = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });

// Valida se a string AAAA-MM-DD representa uma data real do calendário (evita 2026-02-31).
function dataDoPrazo(prazo) {
  if (!prazo || !FORMATO_PRAZO.test(prazo)) return null;
  const data = new Date(`${prazo}T12:00:00Z`);
  if (Number.isNaN(data.getTime()) || data.toISOString().slice(0, 10) !== prazo) return null;
  return data;
}

const diasAte = (prazo) =>
  Math.round((new Date(`${prazo}T12:00:00Z`) - new Date(`${hoje()}T12:00:00Z`)) / 86400000);

// Texto e situação do prazo de uma missão (null quando não há prazo).
export function infoPrazo(prazo) {
  const dataValida = dataDoPrazo(prazo);
  if (!dataValida) return null;
  const dias = diasAte(prazo);
  const data = formatoData.format(dataValida);
  if (dias < 0) return { encerrada: true, urgente: false, data, texto: 'Prazo encerrado' };
  if (dias === 0) return { encerrada: false, urgente: true, data, texto: 'Termina hoje' };
  return { encerrada: false, urgente: dias <= 3, data, texto: `Faltam ${dias} ${dias === 1 ? 'dia' : 'dias'}` };
}

// Mensagem de erro do prazo, ou '' se estiver válido. Um prazo já salvo pode ser mantido.
export function erroPrazo(prazo, prazoAtual = null) {
  if (!prazo) return '';
  if (!dataDoPrazo(prazo)) return 'Informe uma data válida.';
  if (prazo === prazoAtual) return '';
  const dias = diasAte(prazo);
  if (dias < 0) return 'O prazo não pode estar no passado.';
  if (dias > 730) return 'O prazo deve ser de no máximo 2 anos.';
  return '';
}

// Validação dos campos editáveis de uma missão (usada no formulário e na API).
export function validarCamposMissao({ title, description, ring, location, prazo }, prazoAtual = null) {
  const erros = {};
  const titulo = String(title || '').trim();
  const descricao = String(description || '').trim();
  const local = String(location || '').trim();

  if (titulo.length < 5) erros.title = 'O título deve ter no mínimo 5 caracteres.';
  else if (titulo.length > 120) erros.title = 'O título deve ter no máximo 120 caracteres.';

  if (descricao.length < 15) erros.description = 'A descrição deve ter pelo menos 15 caracteres.';
  else if (descricao.length > 2000) erros.description = 'A descrição deve ter no máximo 2000 caracteres.';

  if (local.length < 3) erros.location = 'Informe Cidade e Estado válidos (ex: Ijuí, RS).';
  else if (local.length > 100) erros.location = 'O local deve ter no máximo 100 caracteres.';

  if (!ANEIS_IDS.includes(ring)) erros.ring = 'Escolha um anel elemental.';
  const prazoInvalido = erroPrazo(prazo, prazoAtual);
  if (prazoInvalido) erros.prazo = prazoInvalido;
  return erros;
}