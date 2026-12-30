import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';
import { resolverMaquinaPreditiva } from './maquinaPreditiva';

const maquinas = [{ id: 'm1' }, { id: 'm2' }, { id: 'm3' }];

describe('A.4.83 — máquina da aba preditiva', () => {
  it('respeita a máquina escolhida no seletor', () => {
    expect(resolverMaquinaPreditiva(maquinas, 'm2')).toBe('m2');
  });

  it('cai para a primeira quando nada foi escolhido', () => {
    expect(resolverMaquinaPreditiva(maquinas, '')).toBe('m1');
  });

  it('cai para a primeira quando a escolhida saiu da lista', () => {
    expect(resolverMaquinaPreditiva(maquinas, 'apagada')).toBe('m1');
  });

  it('devolve undefined sem máquinas', () => {
    expect(resolverMaquinaPreditiva([], 'm1')).toBeUndefined();
  });

  it('a tela passa a máquina selecionada aos três cartões, não machines[0] fixo', () => {
    const fonte = readFileSync(path.resolve(__dirname, '../../../pages/TPMDashboard.tsx'), 'utf8');
    expect(fonte).not.toMatch(/machineId=\{machines\[0\]\?\.id\}/);
    expect(fonte.match(/machineId=\{maquinaSelecionada\}/g)).toHaveLength(3);
    expect(fonte).toContain('aria-label="Máquina da análise preditiva"');
  });
});
