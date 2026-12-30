import { describe, it, expect } from 'vitest';
import { flowStepLabel } from './flow-step-label';

const steps = [{ title: 'Identificação' }, { title: 'Agendamento' }, { title: 'Revisão' }];

describe('flowStepLabel (A.18.140)', () => {
  it('monta o rotulo com a posicao e o nome da etapa', () => {
    expect(flowStepLabel(steps, 1)).toBe('Nova OS · Etapa 2/3 — Agendamento');
  });

  it('usa o nome do fluxo informado', () => {
    expect(flowStepLabel(steps, 0, 'Nova gravação')).toBe('Nova gravação · Etapa 1/3 — Identificação');
  });

  it('devolve null para etapa inexistente', () => {
    expect(flowStepLabel(steps, 9)).toBeNull();
  });
});
