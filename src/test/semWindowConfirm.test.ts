import { describe, it, expect } from 'vitest';
import { execFileSync } from 'child_process';
import path from 'path';

// A.18.41: `window.confirm` bloqueia a thread do navegador, ignora o tema da
// app (o dialogo e do sistema operacional), nao recebe rotulo nem variante
// destrutiva e no celular vira um pop-up sem contexto. O sistema tem
// `useConfirmation` (src/contexts/ConfirmationContext.tsx) desde entao, e
// este teste e a trava: qualquer `window.confirm(` de volta em src/ falha.
//
// Comentarios que citam a pratica antiga sao permitidos; so a chamada conta.

const root = path.resolve(__dirname, '../..');

describe('dialogos de confirmacao (A.18.41)', () => {
  it('nenhum componente usa window.confirm', () => {
    let saida = '';
    try {
      saida = execFileSync(
        'grep',
        ['-rnE', 'window\\.confirm\\s*\\(', 'src', '--include=*.ts', '--include=*.tsx'],
        { cwd: root, encoding: 'utf-8' },
      );
    } catch {
      saida = '';
    }

    const infratores = saida
      .split('\n')
      .filter(Boolean)
      .filter((linha) => !/^\s*\/\//.test(linha.split(':').slice(2).join(':')))
      .filter((linha) => !/\/\/.*window\.confirm/.test(linha))
      .map((linha) => linha.replace(root + path.sep, '').split(':').slice(0, 2).join(':'));

    expect(infratores).toEqual([]);
  });
});
