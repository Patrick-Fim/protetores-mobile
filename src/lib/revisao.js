// Revisão de ortografia e gramática em português (API pública do LanguageTool).
// POST https://api.languagetool.org/v2/check — devolve os trechos com problema e sugestões.
const URL_API = 'https://api.languagetool.org/v2/check';

// Erros que só incomodam em textos de rede social (ex.: espaço duplo, início em minúscula).
const IGNORAR = new Set(['WHITESPACE_RULE', 'UPPERCASE_SENTENCE_START', 'PUNCTUATION_PARAGRAPH_END']);

// Revisa o texto e devolve [{ inicio, tamanho, trecho, mensagem, tipo, sugestoes: [] }].
// tipo: 'ortografia' (palavra escrita errado) ou 'gramatica' (acento, concordância, pontuação...).
export async function revisarTexto(texto, { signal } = {}) {
  const corpo = new URLSearchParams({ text: texto, language: 'pt-BR' });

  let resposta;
  try {
    resposta = await fetch(URL_API, { method: 'POST', body: corpo, signal });
  } catch (erro) {
    if (erro.name === 'AbortError') throw erro;
    throw new Error('Sem conexão com o revisor.');
  }
  if (resposta.status === 429) throw new Error('Revisor ocupado. Tente de novo em instantes.');
  if (!resposta.ok) throw new Error('O revisor não respondeu.');

  const dados = await resposta.json();
  return (dados.matches || [])
    .filter((m) => !IGNORAR.has(m.rule?.id))
    .map((m) => ({
      inicio: m.offset,
      tamanho: m.length,
      trecho: texto.slice(m.offset, m.offset + m.length),
      mensagem: m.shortMessage || m.message,
      tipo: m.rule?.issueType === 'misspelling' ? 'ortografia' : 'gramatica',
      sugestoes: (m.replacements || []).slice(0, 3).map((r) => r.value),
    }));
}

// Troca o trecho [inicio, inicio + tamanho) pela sugestão escolhida.
export function aplicarSugestao(texto, problema, sugestao) {
  return texto.slice(0, problema.inicio) + sugestao + texto.slice(problema.inicio + problema.tamanho);
}
