import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Etapa 073 (achado UI-15). O painel `AIWorkforceAdvisor` trazia quatro
 * "recomendacoes de IA" escritas no codigo, uma delas com nome proprio: "O
 * operador Ricardo Silva demonstra alta aptidao em Laser. Sugerimos
 * certificacao em Gravacao UV...". Era maquete de apresentacao exibida em tela
 * de uso (`OperatorProductivityPage`), e podia virar conversa de desempenho
 * com um funcionario baseada em nada.
 *
 * Este teste e a tranca: nenhum arquivo de `src/` pode voltar a trazer um
 * diagnostico inventado com nome de pessoa ou numero de desempenho fixo.
 */
const PROIBIDOS = [
  'Ricardo Silva',
  'Gargalo em CNC - Turno B',
  'A análise preditiva sugere que a alocação de 3 operadores extras',
  'Expresso Veloz',
];

function arquivosDeFonte(dir: string, acc: string[] = []): string[] {
  for (const nome of readdirSync(dir)) {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) {
      arquivosDeFonte(caminho, acc);
    } else if (/\.(ts|tsx)$/.test(nome) && !/\.(test|spec)\.(ts|tsx)$/.test(nome)) {
      acc.push(caminho);
    }
  }
  return acc;
}

describe('diagnóstico inventado com nome de operador (etapa 073)', () => {
  // Arquivos de teste ficam fora da varredura: um teste que trava a frase
  // precisa cita-la para poder verificar a ausencia.
  const arquivos = arquivosDeFonte('src');

  it('varre arquivos de fonte de verdade', () => {
    expect(arquivos.length).toBeGreaterThan(500);
  });

  for (const proibido of PROIBIDOS) {
    it(`nenhum arquivo de src/ contém "${proibido}"`, () => {
      const culpados = arquivos.filter((f) => readFileSync(f, 'utf8').includes(proibido));
      expect(culpados).toEqual([]);
    });
  }
});
