import { describe, expect, it } from 'vitest';
import { validarCampoDenuncia, validarDenuncia } from './denuncia';

const valido = {
  reporterName: 'Maria Silva',
  reporterEmail: 'maria@email.com',
  title: 'Lixo no rio',
  location: 'Ijuí, RS',
  description: 'Muito lixo acumulado na margem do rio.',
  prazo: '',
};

describe('validação do formulário de denúncia', () => {
  it('aceita um formulário válido', () => {
    expect(validarDenuncia(valido)).toEqual({});
  });

  it('acusa os campos obrigatórios vazios', () => {
    const erros = validarDenuncia({});
    expect(Object.keys(erros).sort()).toEqual(['description', 'location', 'reporterEmail', 'reporterName', 'title']);
  });

  it('exige e-mail no formato correto', () => {
    expect(validarCampoDenuncia('reporterEmail', 'maria@')).toMatch(/e-mail válido/);
  });

  it('exige nome e sobrenome', () => {
    expect(validarCampoDenuncia('reporterName', 'Maria')).toMatch(/sobrenome/);
  });

  it('limita o tamanho do título e da descrição', () => {
    expect(validarCampoDenuncia('title', 'Oi')).toMatch(/mínimo 5/);
    expect(validarCampoDenuncia('description', 'curta')).toMatch(/15 caracteres/);
  });

  it('não aceita prazo no passado nem data inválida', () => {
    expect(validarCampoDenuncia('prazo', '2000-01-01')).toMatch(/passado/);
    expect(validarCampoDenuncia('prazo', '2026-02-31')).toMatch(/data válida/);
  });
});
