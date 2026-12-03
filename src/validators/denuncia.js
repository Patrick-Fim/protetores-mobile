// Validação do formulário de denúncia (separada da tela e da comunicação com a API).
// Cada regra devolve a mensagem de erro do campo, ou '' quando o valor é válido.
import { erroPrazo } from '../lib/missoes';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const REGRAS = {
  // Obrigatório, mínimo de 3 caracteres e nome + sobrenome.
  reporterName: (v) => {
    if (!v) return 'Informe seu nome completo.';
    if (v.length < 3) return 'O nome deve ter no mínimo 3 caracteres.';
    if (!v.includes(' ')) return 'Por favor, informe seu nome e sobrenome.';
    return '';
  },
  // Obrigatório e no formato de e-mail.
  reporterEmail: (v) => {
    if (!v) return 'Informe seu e-mail de contato.';
    if (!EMAIL.test(v)) return 'Insira um e-mail válido (ex: nome@dominio.com).';
    return '';
  },
  // Obrigatório, entre 5 e 120 caracteres.
  title: (v) => {
    if (!v) return 'Digite um título para a denúncia.';
    if (v.length < 5) return 'O título deve ter no mínimo 5 caracteres.';
    if (v.length > 120) return 'O título deve ter no máximo 120 caracteres.';
    return '';
  },
  // Obrigatório, entre 3 e 100 caracteres.
  location: (v) => {
    if (!v) return 'Informe a Cidade e UF do ocorrido.';
    if (v.length < 3) return 'Informe Cidade e Estado válidos (ex: Ijuí, RS).';
    if (v.length > 100) return 'O local deve ter no máximo 100 caracteres.';
    return '';
  },
  // Obrigatório, entre 15 e 2000 caracteres.
  description: (v) => {
    if (!v) return 'Descreva os detalhes da denúncia.';
    if (v.length < 15) return 'A descrição deve ter pelo menos 15 caracteres.';
    if (v.length > 2000) return 'A descrição deve ter no máximo 2000 caracteres.';
    return '';
  },
  // Opcional; se preenchido: data válida, não no passado e até 2 anos à frente.
  prazo: (v) => erroPrazo(v),
};

// Valida um campo do formulário.
export function validarCampoDenuncia(nome, valor) {
  const regra = REGRAS[nome];
  return regra ? regra(String(valor ?? '').trim()) : '';
}

// Valida o formulário inteiro: devolve { campo: mensagem } só com os campos inválidos.
export function validarDenuncia(formulario) {
  const erros = {};
  for (const nome of Object.keys(REGRAS)) {
    const erro = validarCampoDenuncia(nome, formulario[nome]);
    if (erro) erros[nome] = erro;
  }
  return erros;
}
