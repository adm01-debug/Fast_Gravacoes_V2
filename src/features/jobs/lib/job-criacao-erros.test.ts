import { describe, expect, it } from 'vitest';
import { mensagemErroAoCriarJob } from './job-criacao-erros';

describe('mensagemErroAoCriarJob (A.2.14)', () => {
  it('traduz numero de OS duplicado em vez de erro generico', () => {
    expect(mensagemErroAoCriarJob({ code: '23505', message: 'duplicate key value violates unique constraint' }))
      .toBe('Número da OS já está em uso');
  });

  it('mantem a mensagem generica para falhas que nao sao de unicidade', () => {
    expect(mensagemErroAoCriarJob({ code: '42501', message: 'permission denied' })).toBe('Erro ao criar job');
    expect(mensagemErroAoCriarJob(new Error('network'))).toBe('Erro ao criar job');
    expect(mensagemErroAoCriarJob(null)).toBe('Erro ao criar job');
  });
});
