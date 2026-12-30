import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';

// A.18.66: a variante `icon` do Button rende h-11 w-11 (44px), mas um
// className com h-6/h-7/h-8/h-9/h-10 sobrescreve a altura e derruba o alvo de
// toque abaixo do minimo ? no chao de fabrica a pessoa opera de luva e erra o
// botao. A correcao trocou esses className pelo par `max-md:h-11 max-md:w-11`,
// que sobe o alvo no celular/tablet e mantem o compacto no desktop.
//
// Este teste e a trava de regressao: se alguem voltar a escrever um
// `size="icon"` com h-/w- pequeno, ele falha apontando arquivo e linha.

const root = path.resolve(__dirname, '../..');

// h-* so derruba o alvo quando o par w-* tambem e pequeno: um botao com
// `w-full` (ex.: sair na barra lateral) ja e largo e nao conta.
const ENCOLHE_O_ALVO = /(?=.*\bh-(6|7|8|9|10)\b)(?=.*\bw-(6|7|8|9|10)\b)/;

describe('alvo de toque dos botoes-icone (A.18.66)', () => {
  it('nenhum size="icon" encolhe o botao abaixo de 44px', () => {
    const saida = execFileSync(
      'grep',
      ['-rnE', 'size="icon"[^>]*className="[^"]*"', 'src', '--include=*.tsx'],
      { cwd: root, encoding: 'utf-8' },
    );

    const infratores = saida
      .split('\n')
      .filter(Boolean)
      .filter((linha) => {
        const classe = linha.match(/className="([^"]*)"/);
        return classe ? ENCOLHE_O_ALVO.test(classe[1]) : false;
      })
      .map((linha) => linha.replace(root + path.sep, '').split(':').slice(0, 2).join(':'));

    expect(infratores).toEqual([]);
  });

  it('a variante icon continua em 44px', () => {
    const fonte = readFileSync(path.join(root, 'src/components/ui/button.tsx'), 'utf-8');
    expect(fonte).toMatch(/icon:\s*"h-11 w-11"/);
  });
});
