import { describe, it, expect } from 'vitest';
import { DURACAO_POR_TIPO, opcoesComDuracao } from './sonner';

// A.18.108: aviso precisa durar o suficiente para ser lido; confirmação não
// pode ficar atrapalhando na tela.
describe('duração dos avisos por tipo (A.18.108)', () => {
  it('erro fica mais tempo na tela que sucesso', () => {
    expect(DURACAO_POR_TIPO.error).toBeGreaterThan(DURACAO_POR_TIPO.success);
    expect(DURACAO_POR_TIPO.error).toBeGreaterThanOrEqual(6000);
  });

  it('aviso de atenção fica mais tempo que confirmação', () => {
    expect(DURACAO_POR_TIPO.warning).toBeGreaterThan(DURACAO_POR_TIPO.success);
  });

  it('duração explícita do chamador vence o padrão do tipo', () => {
    expect(opcoesComDuracao('error', { duration: 1500 })).toEqual({ duration: 1500 });
  });

  it('sem opção explícita usa o tempo do tipo', () => {
    expect(opcoesComDuracao('error')).toEqual({ duration: 8000 });
    expect(opcoesComDuracao('success')).toEqual({ duration: 3000 });
  });
});