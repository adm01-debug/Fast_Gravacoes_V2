import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { configurarValidacaoEmPortugues } from './zodPtBr';

describe('configurarValidacaoEmPortugues', () => {
  it('traduz as mensagens de validacao para portugues', () => {
    configurarValidacaoEmPortugues();

    const email = z.string().email().safeParse('nao-e-email');
    expect(email.success).toBe(false);
    const mensagemEmail = email.error!.issues[0].message;
    expect(mensagemEmail).not.toMatch(/invalid/i);
    expect(mensagemEmail).toMatch(/inv[aá]lido/i);

    const curto = z.string().min(3).safeParse('ab');
    expect(curto.success).toBe(false);
    expect(curto.error!.issues[0].message).not.toMatch(/too small/i);
  });
});