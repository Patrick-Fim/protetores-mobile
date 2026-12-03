// Menções: "@Nome_Sobrenome" no texto vira link para o perfil e avisa a pessoa.
// A publicação/comentário guarda mencoes: [{ uid, handle }] para saber quem é cada @.

export const REGEX_MENCAO = /@([\p{L}\p{N}_]{2,40})/gu;

// "Ana Clara Souza" -> "Ana_Clara_Souza"
export const handleDe = (nome) =>
  String(nome || 'Protetor')
    .trim()
    .replace(/\s+/g, '_')
    .replace(/[^\p{L}\p{N}_]/gu, '')
    .slice(0, 40) || 'Protetor';

export const semAcento = (t) =>
  String(t || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

// Quem foi mencionado: só os @ que continuam no texto e que foram escolhidos na lista.
// conhecidos: Map(handle em minúsculas -> { uid, handle })
export function extrairMencoes(texto, conhecidos) {
  const achadas = new Map();
  for (const m of String(texto || '').matchAll(REGEX_MENCAO)) {
    const pessoa = conhecidos.get(m[1].toLowerCase());
    if (pessoa && !achadas.has(pessoa.uid)) achadas.set(pessoa.uid, { uid: pessoa.uid, handle: pessoa.handle });
  }
  return [...achadas.values()].slice(0, 10);
}
