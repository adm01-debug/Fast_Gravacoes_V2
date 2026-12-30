import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * A.4.83 — a aba preditiva passava `machines[0]?.id` para os tres cartoes, entao
 * a saude prevista, o monitoramento e as leituras de sensor de qualquer outra
 * maquina eram inacessiveis. O teste trava a escolha explicita da maquina.
 */
describe('TPM — aba preditiva com maquina escolhida (A.4.83)', () => {
  const fonte = readFileSync(join(process.cwd(), 'src/pages/TPMDashboard.tsx'), 'utf8');

  it('nao fixa mais a primeira maquina nos cartoes preditivos', () => {
    expect(fonte).not.toMatch(/machineId=\{machines\[0\]\?\.id\}/);
  });

  it('usa a maquina selecionada nos tres cartoes', () => {
    expect(fonte).toMatch(/<PredictiveHealthCard machineId=\{maquinaPreditivaId\}/);
    expect(fonte).toMatch(/<MonitoramentoAtivoCard machineId=\{maquinaPreditivaId\}/);
    expect(fonte).toMatch(/<VirtualSensorPanel machineId=\{maquinaPreditivaId\}/);
  });

  it('tem seletor de maquina na aba preditiva', () => {
    expect(fonte).toContain('id="tpm-maquina-preditiva"');
    expect(fonte).toMatch(/setMaquinaPreditivaId/);
  });
});